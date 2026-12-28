import dotenv from 'dotenv';
import readline from 'node:readline/promises';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

dotenv.config();

// `--soft` (used by the Vercel build): never fail the deploy; skip quietly if no database is configured.
const soft = process.argv.includes('--soft');
// Migrations need a session-capable connection, so prefer the non-pooling URL when the integration provides one.
if (!process.env['DATABASE_URL'] && process.env['POSTGRES_URL_NON_POOLING']) {
  process.env['DATABASE_URL'] = process.env['POSTGRES_URL_NON_POOLING'];
}

// Applies ./drizzle migrations. Uses DATABASE_URL / POSTGRES_URL / SQL_* if set, otherwise asks for the connection string.
if (!process.env['DATABASE_URL'] && !process.env['POSTGRES_URL'] && !process.env['SQL_HOST']) {
  if (soft) {
    console.log('[migrate] No database configured; skipping migrations.');
    process.exit(0);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('Paste your database connection string (starts with postgres://) and press Enter:\n> ')).trim();
  rl.close();
  if (!/^postgres(ql)?:\/\//.test(answer)) {
    console.error('That does not look like a connection string (it should start with postgres:// or postgresql://).');
    process.exit(1);
  }
  process.env['DATABASE_URL'] = answer;
}

const { db, pool, isDbConfigured } = await import('../src/db/index.ts');
if (!isDbConfigured || !pool) {
  console.error('No database configured.');
  process.exit(1);
}
try {
  await migrate(db, { migrationsFolder: './drizzle' });
  console.log('Migrations applied. Your database is ready.');
} catch (err) {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exitCode = soft ? 0 : 1;
} finally {
  await pool.end();
}
