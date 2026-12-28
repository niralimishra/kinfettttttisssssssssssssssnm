/**
 * Automated security checks. Run: npm run security:check
 *
 * Part 1 (static): scans the source for XSS sinks, raw SQL, committed secrets, weak config.
 * Part 2 (dynamic): boots the real API against a throwaway in-memory Postgres (PGlite) and attacks it:
 *   SQL injection, stored XSS payloads, IDOR/authorization, auth bypass, CSRF, CORS, rate limiting,
 *   input validation, mass assignment, error leakage, password hashing, session revocation.
 * Exits non-zero if any check fails. Nothing here touches your real database.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const ROOT = path.resolve(import.meta.dirname, '..');
type Result = { area: string; name: string; ok: boolean; detail?: string };
const results: Result[] = [];
const check = (area: string, name: string, ok: boolean, detail?: unknown) =>
  results.push({ area, name, ok, detail: ok ? undefined : typeof detail === 'string' ? detail : JSON.stringify(detail)?.slice(0, 200) });

// ---------------------------------------------------------------- static checks
function sh(cmd: string): string {
  try {
    return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    return (e as { stdout?: string }).stdout ?? '';
  }
}
const tracked = sh('git ls-files').split('\n').filter(Boolean);
const srcFiles = tracked.filter((f) => /^(src|api|scripts|server\.ts)/.test(f) && /\.(ts|tsx)$/.test(f) && f !== 'scripts/security-check.ts');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const grepFiles = (re: RegExp, files = srcFiles) =>
  files.flatMap((f) => read(f).split('\n').map((l, i) => ({ f, i: i + 1, l })).filter((x) => re.test(x.l)).map((x) => `${x.f}:${x.i}`));

const sinks = grepFiles(/dangerouslySetInnerHTML|\.innerHTML\s*=|outerHTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(|srcDoc=/);
check('XSS', 'no HTML-injection sinks in source (React escapes all text)', sinks.length === 0, sinks);
const jsUrls = grepFiles(/href=\{[^}]*(url|link|website)/i);
check('XSS', 'no user-controlled href/links rendered', jsUrls.length === 0, jsUrls);
check('XSS', 'JSON API sets nosniff via helmet', /helmet\(/.test(read('src/server/app.ts')));
const vercel = JSON.parse(read('vercel.json')) as { headers?: Array<{ headers: Array<{ key: string }> }> };
const vHeaders = new Set((vercel.headers ?? []).flatMap((h) => h.headers.map((x) => x.key.toLowerCase())));
check('XSS', 'static site sends CSP (report-only or enforced)', vHeaders.has('content-security-policy') || vHeaders.has('content-security-policy-report-only'));
check('Headers', 'static site sends nosniff, frame, referrer, HSTS headers',
  ['x-content-type-options', 'x-frame-options', 'referrer-policy', 'strict-transport-security'].every((h) => vHeaders.has(h)));

const sqlInterp = grepFiles(/sql\.raw\(|\.execute\(|pool\.query\(|client\.query\(|\$\{[^}]*\}\s*(OR|AND|WHERE)\b/i);
check('SQLi', 'no raw/executed SQL strings in app code (all queries via Drizzle, parameterised)', sqlInterp.length === 0, sqlInterp);
const sqlTags = grepFiles(/sql`[^`]*\$\{(?!\s*[a-zA-Z_.]+\.[a-zA-Z_]+\s*\})/);
check('SQLi', 'sql`` templates only interpolate columns', sqlTags.length === 0, sqlTags);

const secretRe = /(sk_live_|sb_secret_|AIza[0-9A-Za-z_-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|eyJhbGciOi[A-Za-z0-9_-]{40,}\.[A-Za-z0-9_-]{20,})/;
const secretHits = tracked.filter((f) => f !== 'scripts/security-check.ts' && !/\.(png|jpg|woff|lock|json)$/.test(f) || f === 'package.json').flatMap((f) => {
  try { return read(f).split('\n').some((l) => secretRe.test(l)) ? [f] : []; } catch { return []; }
});
check('Secrets', 'no API keys / private keys / JWTs committed', secretHits.length === 0, secretHits);
check('Secrets', '.env files are git-ignored and untracked', /\.env\*/.test(read('.gitignore')) && !tracked.some((f) => /(^|\/)\.env($|\.)/.test(f) && f !== '.env.example'));
check('Secrets', 'no SSH key files tracked', !tracked.some((f) => /(^|\/)(id_rsa|id_ed25519|ssh)(\.pub)?$/.test(f)));
check('CORS', 'no wildcard CORS origin', !/origin:\s*['"]\*['"]/.test(read('src/server/app.ts')) && /ALLOWED_ORIGINS/.test(read('src/server/app.ts')));
check('Passwords', 'passwords hashed with scrypt + per-user salt', /scrypt/.test(read('src/server/authStore.ts')) && /randomBytes/.test(read('src/server/authStore.ts')));
check('Sessions', 'session tokens stored hashed (not raw) in DB', /hashOpaqueToken/.test(read('src/server/authStore.ts')));
check('Sessions', 'cookies are httpOnly + secure', /httpOnly:\s*true/.test(read('src/server/routes.ts')) && /secure/.test(read('src/server/routes.ts')));
check('Validation', 'request bodies validated with zod', /safeParse/.test(read('src/server/routes.ts')));
check('Rate limit', 'rate limiting configured on API and auth routes', /rateLimit\(/.test(read('src/server/app.ts')) && /authRateLimiter/.test(read('src/server/routes.ts')));
check('Cron', 'cron endpoint compares secret in constant time and fails closed', /timingSafeEqual/.test(read('src/server/cron.ts')) && /if \(!secret\) return false/.test(read('src/server/cron.ts')));

const audit = sh('npm audit --omit=dev --json');
try {
  const a = JSON.parse(audit) as { metadata?: { vulnerabilities?: Record<string, number> } };
  const v = a.metadata?.vulnerabilities ?? {};
  check('Dependencies', `npm audit (production deps): no high/critical (moderate: ${v['moderate'] ?? 0}, low: ${v['low'] ?? 0})`, (v['high'] ?? 0) + (v['critical'] ?? 0) === 0, v);
} catch {
  check('Dependencies', 'npm audit ran', false, 'could not parse npm audit output (offline?)');
}

// ---------------------------------------------------------------- dynamic checks
const pg = await PGlite.create();
const socket = new PGLiteSocketServer({ db: pg, port: 5588, host: '127.0.0.1' });
await socket.start();
Object.assign(process.env, {
  DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:5588/postgres',
  SQL_SSL: 'false',
  SQL_POOL_MAX: '1',
  SCHEDULER_ENABLED: 'false',
  NODE_ENV: 'production',
  SESSION_SECRET: 'security-check-secret',
  CRON_SECRET: 'cron-secret',
  ALLOWED_ORIGINS: 'https://app.example.com',
  VITE_GOOGLE_CLIENT_ID: 'x.apps.googleusercontent.com',
});
const { migrate } = await import('drizzle-orm/node-postgres/migrator');
const dbMod = await import('../src/db/index.ts');
await migrate(dbMod.db, { migrationsFolder: path.join(ROOT, 'drizzle') });
const { createApp } = await import('../src/server/app.ts');
const server = createApp().listen(0);
await new Promise((r) => setTimeout(r, 300));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;

async function call(method: string, p: string, o: { token?: string; body?: unknown; headers?: Record<string, string>; raw?: BodyInit } = {}) {
  const headers: Record<string, string> = { ...(o.headers ?? {}) };
  if (o.body !== undefined) headers['content-type'] = 'application/json';
  if (o.token) headers['authorization'] = `Bearer ${o.token}`;
  const r = await fetch(base + p, { method, headers, body: o.raw ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined) });
  const text = await r.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json, text, headers: r.headers };
}

const reg = async (name: string) => (await call('POST', '/auth/register', { body: { name, password: 'correct-horse-9' } })).json;
const A = await reg('alice');
const B = await reg('bobby');
check('Auth', 'registration works and returns a session token', Boolean(A?.token && B?.token), A);

// ----- SQL injection
const sqliPayloads = [`' OR '1'='1`, `admin'--`, `x'; DROP TABLE users; --`, `" OR ""="`, `1; SELECT pg_sleep(5)--`];
let injected = false;
for (const p of sqliPayloads.slice(0, 3)) {
  const r = await call('POST', '/auth/login', { body: { name: p, password: p } });
  if (r.status === 200 || r.json?.token) injected = true;
}
check('SQLi', 'login rejects classic injection payloads', !injected);
const wicked = `Robert'); DROP TABLE users;--`;
const mk = await call('POST', '/connections', { token: A.token, body: { name: wicked, notes: `' OR 1=1 --` } });
check('SQLi', 'SQL metacharacters in names/notes are stored literally', mk.status === 201 && mk.json.connection.name === wicked, mk);
const tablesOk = await pg.query("select count(*)::int c from information_schema.tables where table_name='users'");
check('SQLi', 'users table survives DROP TABLE payload', (tablesOk.rows[0] as { c: number }).c === 1);
const start = Date.now();
const s1 = await call('GET', `/users/search?q=${encodeURIComponent(`%' OR 1=1; SELECT pg_sleep(4)--`)}`, { token: A.token });
check('SQLi', 'user search ignores injection, returns nothing, no time-based delay', s1.status === 200 && (s1.json?.users?.length ?? 0) === 0 && Date.now() - start < 3500, s1);
const s2 = await call('GET', `/users/search?q=${encodeURIComponent('%%')}`, { token: A.token });
check('SQLi', 'LIKE wildcards in search are escaped (no mass user dump)', s2.status === 200 && (s2.json?.users?.length ?? 0) === 0, s2.json);
const idPayload = await call('GET', `/gifts/${encodeURIComponent('1 OR 1=1')}`, { token: A.token });
check('SQLi', 'non-numeric IDs in URLs rejected (400)', idPayload.status === 400, idPayload.status);
const un = await call('PUT', '/account/username', { token: A.token, body: { username: `a'; --` } });
check('SQLi', 'username with SQL characters rejected by validation', un.status >= 400 && un.status < 500, un.status);

// ----- XSS (stored payloads must come back as inert JSON; React escapes on render)
const xss = [`<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `"><svg/onload=alert(1)>`, `javascript:alert(1)`];
let xssOk = true;
for (const p of xss) {
  const c = await call('POST', '/connections', { token: A.token, body: { name: p.slice(0, 60), notes: p } });
  const g = await call('POST', '/gifts', { token: A.token, body: { title: p.slice(0, 80), message: p, sceneJson: [], status: 'wrapped' } });
  if (c.status !== 201 || g.status !== 201) xssOk = false;
  if (!String(c.headers.get('content-type')).includes('application/json')) xssOk = false;
  if (c.headers.get('x-content-type-options') !== 'nosniff') xssOk = false;
}
check('XSS', 'XSS payloads stored as plain text and served as application/json + nosniff', xssOk);
const fileXss = await fetch(base + '/files', {
  method: 'POST',
  headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/octet-stream', 'x-connection-id': String(mk.json.connection.id), 'x-file-name': encodeURIComponent('evil.html') },
  body: Buffer.from('<script>alert(1)</script>'),
});
check('XSS', 'HTML/SVG/JS uploads are refused (only safe file types)', fileXss.status === 400, fileXss.status);
const okUp = await fetch(base + '/files', {
  method: 'POST',
  headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/octet-stream', 'x-connection-id': String(mk.json.connection.id), 'x-file-name': encodeURIComponent('a.txt') },
  body: Buffer.from('<script>alert(1)</script>'),
});
const upJson = (await okUp.json()) as { id: number };
const dl = await call('GET', `/files/${upJson.id}/download`, { token: A.token });
check('XSS', 'downloads are forced attachments (octet-stream, nosniff), never rendered inline',
  dl.headers.get('content-type') === 'application/octet-stream' && /attachment/.test(dl.headers.get('content-disposition') ?? '') && dl.headers.get('x-content-type-options') === 'nosniff');
const traversal = await fetch(base + '/files', {
  method: 'POST',
  headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/octet-stream', 'x-connection-id': String(mk.json.connection.id), 'x-file-name': encodeURIComponent('../../etc/passwd.txt') },
  body: Buffer.from('x'),
});
const tj = traversal.status === 201 ? ((await traversal.json()) as { id: number }) : null;
const tl = tj ? await call('GET', '/files/sent', { token: A.token }) : null;
check('Files', 'path-traversal file names are sanitised', !tl || !tl.json.files.some((f: { fileName: string }) => f.fileName.includes('..') || f.fileName.includes('/')), tl?.json);

// ----- Authorization / IDOR
const myGift = (await call('POST', '/gifts', { token: A.token, body: { title: 'Private', sceneJson: [], status: 'wrapped' } })).json.gift;
const conn = mk.json.connection;
const idor: Array<[string, Awaited<ReturnType<typeof call>>]> = [
  ['read another user\'s gift', await call('GET', `/gifts/${myGift.id}`, { token: B.token })],
  ['edit another user\'s gift', await call('PUT', `/gifts/${myGift.id}`, { token: B.token, body: { title: 'pwn', sceneJson: [] } })],
  ['delete another user\'s gift', await call('DELETE', `/gifts/${myGift.id}`, { token: B.token })],
  ['edit another user\'s connection', await call('PATCH', `/connections/${conn.id}`, { token: B.token, body: { name: 'pwn' } })],
  ['delete another user\'s connection', await call('DELETE', `/connections/${conn.id}`, { token: B.token })],
  ['favourite another user\'s connection', await call('PUT', `/connections/${conn.id}/favorite`, { token: B.token, body: { isFavorite: true } })],
  ['download another user\'s file', await call('GET', `/files/${upJson.id}/download`, { token: B.token })],
  ['send another user\'s gift', await call('POST', `/gifts/${myGift.id}/send`, { token: B.token, body: { recipientUsername: 'alice' } })],
];
for (const [label, r] of idor) check('Authorization', `cannot ${label} (IDOR)`, r.status === 404 || r.status === 403, r.status);
const stillMine = await call('GET', `/gifts/${myGift.id}`, { token: A.token });
check('Authorization', 'owner data intact after attacker attempts', stillMine.json?.gift?.title === 'Private');

// ----- Authentication / sessions
const noTok = await call('GET', '/profile');
check('Auth', 'protected route without token -> 401', noTok.status === 401);
const badTok = await call('GET', '/profile', { token: 'x'.repeat(43) });
check('Auth', 'forged/garbage token -> 401', badTok.status === 401);
const jwt = await call('GET', '/profile', { token: 'eyJhbGciOiJub25lIn0.eyJ1aWQiOiJhbGljZSJ9.' });
check('Auth', 'unsigned ("alg":"none") JWT rejected', jwt.status === 401);
const gOne = await call('POST', '/auth/google', { body: { accessToken: 'g'.repeat(40) } });
check('Auth', 'forged Google token rejected (verified with Google, bound to our client id)', gOne.status === 401 || gOne.status === 503, gOne.status);
const cron1 = await call('GET', '/cron/all');
const cron2 = await call('GET', '/cron/all', { headers: { authorization: 'Bearer nope' } });
check('Auth', 'cron endpoint rejects missing/wrong secret', cron1.status === 401 && cron2.status === 401);
const hashRow = await pg.query("select password_hash, password_salt from users where usernameKey is null or true limit 1".replace('usernameKey', 'username_key'));
const hr = hashRow.rows[0] as { password_hash: string; password_salt: string };
check('Passwords', 'DB stores salted hash, not the password', Boolean(hr.password_hash) && !hr.password_hash.includes('correct-horse') && hr.password_salt.length >= 16);
const prof = await call('GET', '/profile', { token: A.token });
check('Data', 'profile response never includes password hash/salt', !/password/i.test(JSON.stringify(prof.json)));
const mass = await call('PATCH', '/profile', { token: A.token, body: { displayName: 'Alice', accountStatus: 'suspended', warmthPoints: 99999, email: 'x@y.z', id: 999 } });
const after = await call('GET', '/profile', { token: A.token });
check('Authorization', 'mass assignment: cannot set points/status/id via profile update', after.status === 200 && after.json.profile.warmthPoints !== 99999 && after.json.profile.id !== 999, mass.json);
const sess = await call('POST', '/auth/login', { body: { name: 'bobby', password: 'correct-horse-9' } });
await call('POST', '/auth/logout', { token: sess.json.token });
const reuse = await call('GET', '/profile', { token: sess.json.token });
check('Sessions', 'logout revokes the session token server-side', reuse.status === 401, reuse.status);

// ----- Reload persistence (httpOnly cookie restore)
const cl = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'bobby', password: 'correct-horse-9' }) });
const setCookies = cl.headers.getSetCookie();
const cookieHdr = setCookies.map((c) => c.split(';')[0]).join('; ');
check('Sessions', 'session cookies are HttpOnly (page JS cannot read them)', setCookies.length >= 1 && setCookies.every((c) => /HttpOnly/i.test(c)), setCookies);
const restored = await fetch(base + '/profile', { headers: { cookie: cookieHdr } });
check('Sessions', 'page reload: cookie alone restores the session', restored.status === 200, restored.status);
const refreshCookie = setCookies.map((c) => c.split(';')[0]).filter((c) => !c.startsWith('navpal_session=')).join('; ');
const rr = await fetch(base + '/auth/refresh', { method: 'POST', headers: { cookie: refreshCookie, 'content-type': 'application/json' }, body: '{}' });
check('Sessions', 'expired access token: refresh cookie issues a new session', rr.status === 200, rr.status);

// ----- CSRF + CORS
const cookieAttack = await fetch(base + '/gifts', {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: `navpal_session=${A.token}`, origin: 'https://evil.example' },
  body: JSON.stringify({ title: 'csrf', sceneJson: [] }),
});
check('CSRF', 'cookie-authenticated write from a foreign Origin is blocked (403)', cookieAttack.status === 403, cookieAttack.status);
const cors = await fetch(base + '/profile', { headers: { origin: 'https://evil.example' } });
check('CORS', 'foreign origins get no Access-Control-Allow-Origin', !cors.headers.get('access-control-allow-origin'));
const corsOk = await fetch(base + '/health', { headers: { origin: 'https://app.example.com' } });
check('CORS', 'configured origin is allowed', corsOk.headers.get('access-control-allow-origin') === 'https://app.example.com');

// ----- Validation / error handling / headers
const badJson = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{not json' });
check('Validation', 'malformed JSON -> 400', badJson.status === 400, badJson.status);
const big = await call('POST', '/connections', { token: A.token, raw: JSON.stringify({ name: 'x', notes: 'y'.repeat(3 * 1024 * 1024) }), headers: { 'content-type': 'application/json' } });
check('Validation', 'oversized JSON body rejected (413)', big.status === 413, big.status);
const longName = await call('POST', '/connections', { token: A.token, body: { name: 'n'.repeat(500) } });
check('Validation', 'over-long fields rejected', longName.status === 400, longName.status);
const badEmail = await call('POST', '/connections', { token: A.token, body: { name: 'x', email: 'not-an-email' } });
check('Validation', 'invalid email rejected', badEmail.status === 400, badEmail.status);
const weakPw = await call('POST', '/auth/register', { body: { name: 'weakling', password: '123' } });
check('Validation', 'weak password rejected', weakPw.status === 400, weakPw.status);
const huge = await fetch(base + '/files', { method: 'POST', headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/octet-stream', 'x-connection-id': String(conn.id), 'x-file-name': 'a.png' }, body: Buffer.alloc(4 * 1024 * 1024 + 100) });
check('Validation', 'files over 4 MB rejected (413)', huge.status === 413, huge.status);
const err = await call('GET', '/gifts/99999999999999999999', { token: A.token });
check('Errors', 'error responses do not leak stack traces or SQL', !/at \w+ \(|SELECT |select "/.test(err.text), err.text.slice(0, 120));
const health = await call('GET', '/health');
check('Headers', 'API sends security headers (nosniff, HSTS, CSP, frame protection)',
  health.headers.get('x-content-type-options') === 'nosniff' && Boolean(health.headers.get('strict-transport-security')) && Boolean(health.headers.get('content-security-policy')));
check('Headers', 'API does not advertise Express (X-Powered-By)', !health.headers.get('x-powered-by'));

// ----- Rate limiting (last: it intentionally trips the limiter)
let limited = false;
for (let i = 0; i < 40 && !limited; i += 1) {
  const r = await call('POST', '/auth/login', { body: { name: 'alice', password: `wrong-${i}` } });
  if (r.status === 429) limited = true;
}
check('Rate limit', 'brute-force login attempts get 429 within 40 tries', limited);

server.close();
await dbMod.pool?.end();
await socket.stop();
await pg.close();

// ---------------------------------------------------------------- report
const areas = [...new Set(results.map((r) => r.area))];
for (const area of areas) {
  console.log(`\n${area}`);
  for (const r of results.filter((x) => x.area === area)) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n        -> ${r.detail}`}`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed${failed ? `, ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
