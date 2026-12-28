import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  authenticateAccount,
  confirmPasswordReset,
  getLoginHistoryForUser,
  getSessionByToken,
  hashOpaqueToken,
  hashPassword,
  listActiveSessionsForUser,
  refreshSessionToken,
  registerAccount,
  requestPasswordReset,
  revokeSessionByToken,
  sanitizeCredential,
  verifyPassword,
} from '../src/server/authStore.ts';
import {
  computeDaysUntilOccurrence,
  isLeapYear,
} from '../src/server/importantDatesService.ts';
import {
  createNotification,
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from '../src/server/notificationService.ts';
import { buildOpenApiSpec } from '../src/server/openapi.ts';
import {
  buildBirthdayIdempotencyKey,
  buildFestivalIdempotencyKey,
  buildImportantDateIdempotencyKey,
} from '../src/server/reminders.ts';

async function runTests() {
  let passed = 0;
  async function test(name: string, fn: () => void | Promise<void>) {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  }

  await test('scrypt password hashing verifies valid password and rejects wrong password', async () => {
    const { hash, salt } = await hashPassword('NavPalSecret!2026');
    assert.ok(hash.length === 128);
    assert.ok(salt.length === 32);
    assert.equal(await verifyPassword('NavPalSecret!2026', salt, hash), true);
    assert.equal(await verifyPassword('WrongPassword', salt, hash), false);
    assert.equal(await verifyPassword('NavPalSecret!2026', '', hash), false);
  });

  await test('session token hashing is deterministic and never equals plaintext', () => {
    const raw = 'opaque_test_token_12345';
    const h1 = hashOpaqueToken(raw);
    const h2 = hashOpaqueToken(raw);
    assert.equal(h1, h2);
    assert.notEqual(h1, raw);
    assert.equal(h1.length, 64);
  });

  await test('register, duplicate guard, login, refresh rotation, logout, and login history', async () => {
    const uniqueSuffix = Date.now().toString(36);
    const name = `TestUser_${uniqueSuffix}`;
    const email = `test_${uniqueSuffix}@navpal.example`;

    const reg = await registerAccount(
      { name, email, password: 'StrongPassword99!', birthday: '1996-02-29' },
      { ipAddress: '127.0.0.1', userAgent: 'navpal-test-runner' },
    );
    assert.ok(!('error' in reg), 'Registration should succeed');

    // Sanitized credential never exposes passwordHash or passwordSalt
    const safe = sanitizeCredential(reg.credential) as Record<string, unknown>;
    assert.equal('passwordHash' in safe, false);
    assert.equal('passwordSalt' in safe, false);

    // Duplicate name rejected
    const dupName = await registerAccount({ name, password: 'AnotherPassword1!' });
    assert.ok('error' in dupName);

    // Duplicate email rejected
    const dupEmail = await registerAccount({
      name: `${name}_other`,
      email: email.toUpperCase(),
      password: 'AnotherPassword1!',
    });
    assert.ok('error' in dupEmail);

    // Invalid password rejected
    const badLogin = await authenticateAccount({ name, password: 'Incorrect!' });
    assert.ok('error' in badLogin);

    // Valid login by email succeeds
    const goodLogin = await authenticateAccount({ name: email, password: 'StrongPassword99!' });
    assert.ok(!('error' in goodLogin));

    // Session lookup does not leak stored plaintext token
    const session = await getSessionByToken(goodLogin.session.token);
    assert.ok(session);
    assert.equal(session.token, '');
    assert.equal(session.uid, reg.credential.uid);

    // Active sessions list contains both sessions without tokenHash
    const activeSessions = await listActiveSessionsForUser(reg.credential.id, session.sessionId);
    assert.ok(activeSessions.length >= 2);
    assert.equal('tokenHash' in (activeSessions[0] as Record<string, unknown>), false);

    // Refresh token rotates and revokes old session
    assert.ok(goodLogin.session.refreshToken);
    const rotated = await refreshSessionToken(goodLogin.session.refreshToken);
    assert.ok(rotated);
    assert.notEqual(rotated.token, goodLogin.session.token);
    assert.equal(await getSessionByToken(goodLogin.session.token), null);
    assert.ok(await getSessionByToken(rotated.token));

    // Logout revokes session
    const revoked = await revokeSessionByToken(rotated.token);
    assert.equal(revoked, true);
    assert.equal(await getSessionByToken(rotated.token), null);

    // Login history recorded register, failed login, login, and logout
    const history = await getLoginHistoryForUser(reg.credential.id, 10);
    assert.ok(history.length >= 4);
    assert.ok(history.some((h) => h.status === 'failed'));
    assert.ok(history.some((h) => h.status === 'logout'));
  });

  await test('password reset issues single-use token, updates password, and revokes sessions', async () => {
    const suffix = (Date.now() + 7).toString(36);
    const name = `ResetUser_${suffix}`;
    const reg = await registerAccount({ name, password: 'OldPassword123!' });
    assert.ok(!('error' in reg));

    const resetReq = await requestPasswordReset(name);
    assert.equal(resetReq.issued, true);
    assert.ok(resetReq.resetToken);

    const confirmed = await confirmPasswordReset({
      token: resetReq.resetToken,
      newPassword: 'NewPassword456!',
    });
    assert.ok(!('error' in confirmed));

    // Prior session invalidated
    assert.equal(await getSessionByToken(reg.session.token), null);

    // Reusing token fails
    const reused = await confirmPasswordReset({
      token: resetReq.resetToken,
      newPassword: 'ThirdPassword789!',
    });
    assert.ok('error' in reused);

    // Old password fails, new password works
    assert.ok('error' in (await authenticateAccount({ name, password: 'OldPassword123!' })));
    assert.ok(!('error' in (await authenticateAccount({ name, password: 'NewPassword456!' }))));
  });

  await test('birthday countdown handles leap years (Feb 29) correctly', () => {
    assert.equal(isLeapYear(2024), true);
    assert.equal(isLeapYear(2026), false);
    assert.equal(isLeapYear(2028), true);
    assert.equal(isLeapYear(1900), false);
    assert.equal(isLeapYear(2000), true);

    // Non-leap year maps Feb 29 -> Feb 28
    const nonLeap = computeDaysUntilOccurrence('1996-02-29', {
      isRecurring: true,
      todayIst: '2026-02-25',
    });
    assert.deepEqual(nonLeap, {
      nextDate: '2026-02-28',
      daysUntil: 3,
      occurrenceYear: 2026,
    });

    // Leap year preserves Feb 29
    const leap = computeDaysUntilOccurrence('1996-02-29', {
      isRecurring: true,
      todayIst: '2028-02-22',
    });
    assert.deepEqual(leap, {
      nextDate: '2028-02-29',
      daysUntil: 7,
      occurrenceYear: 2028,
    });

    // Past birthday wraps to next year
    const wrapped = computeDaysUntilOccurrence('1995-01-10', {
      isRecurring: true,
      todayIst: '2026-12-30',
    });
    assert.deepEqual(wrapped, {
      nextDate: '2027-01-10',
      daysUntil: 11,
      occurrenceYear: 2027,
    });

    // Exact day birthday is 0 days
    const todayBday = computeDaysUntilOccurrence('1995-12-26', {
      isRecurring: true,
      todayIst: '2026-12-26',
    });
    assert.equal(todayBday?.daysUntil, 0);
  });

  await test('notification idempotency and preference controls prevent duplicates', async () => {
    const userId = 9001;
    const key = buildBirthdayIdempotencyKey(2026, 42, userId, 7);
    assert.equal(key, 'bday:2026:42:9001:7d');

    assert.equal(
      buildFestivalIdempotencyKey('diwali-2026', '2026-11-08', userId, 3),
      'fest:diwali-2026:2026-11-08:9001:3d',
    );
    assert.equal(
      buildImportantDateIdempotencyKey(2026, 12, userId, 1),
      'impdate:2026:12:9001:1d',
    );

    const first = await createNotification({
      recipientUserId: userId,
      type: 'festival',
      title: 'Diwali in 7 days',
      message: 'Start preparing a thoughtful gift!',
      idempotencyKey: `test-fest-${Date.now()}`,
      attemptPush: false,
    });
    assert.equal(first.skipped, false);

    // Duplicate key rejected
    const duplicate = await createNotification({
      recipientUserId: userId,
      type: 'festival',
      title: 'Diwali in 7 days',
      message: 'Duplicate check',
      idempotencyKey: first.notification.idempotencyKey,
      attemptPush: false,
    });
    assert.equal(duplicate.skipped, true);
    assert.equal(duplicate.reason, 'duplicate');

    // Read state tracking
    const list1 = await listNotificationsForUser(userId);
    assert.ok(list1.unreadCount >= 1);
    await markNotificationRead(userId, first.notification.id);
    const list2 = await listNotificationsForUser(userId);
    assert.equal(list2.unreadCount, list1.unreadCount - 1);
    await markAllNotificationsRead(userId);

    // Disabled notification type skips creation
    await updateNotificationPreferences(userId, { birthdayEnabled: false });
    const skipped = await createNotification({
      recipientUserId: userId,
      type: 'birthday',
      title: 'Birthday test',
      message: 'Should be skipped',
      idempotencyKey: `test-bday-skip-${Date.now()}`,
      attemptPush: false,
    });
    assert.equal(skipped.skipped, true);
    assert.equal(skipped.reason, 'preference_disabled');
  });

  await test('production mode without SQL_* fails closed with HTTP 503 DatabaseUnavailableError', () => {
    const out = execFileSync(
      'npx',
      [
        'tsx',
        '-e',
        "import { assertDbForWrite, DatabaseUnavailableError } from './src/db/index.ts'; try { assertDbForWrite(); process.exit(1); } catch (e) { if (e instanceof DatabaseUnavailableError && e.statusCode === 503) { console.log('FAIL_CLOSED_503'); process.exit(0); } process.exit(2); }",
      ],
      {
        env: {
          ...process.env,
          NODE_ENV: 'production',
          SQL_HOST: '',
          SQL_DB_NAME: '',
          SQL_USER: '',
          SQL_PASSWORD: '',
        },
        encoding: 'utf8',
      },
    );
    assert.ok(out.includes('FAIL_CLOSED_503'));
  });

  await test('OpenAPI 3.0.3 spec documents all required backend routes', () => {
    const spec = buildOpenApiSpec();
    assert.equal(spec.openapi, '3.0.3');
    const paths = Object.keys(spec.paths);
    for (const required of [
      '/health',
      '/auth/register',
      '/auth/login',
      '/auth/refresh',
      '/auth/logout',
      '/auth/sessions',
      '/auth/login-history',
      '/auth/password-reset/request',
      '/auth/password-reset/confirm',
      '/social/requests',
      '/social/blocks',
      '/important-dates',
      '/gifts/received',
      '/gifts/{id}/send',
      '/gifts/{id}/open',
      '/notifications',
      '/device-tokens',
      '/jobs/status',
      '/jobs/trigger',
    ]) {
      assert.ok(paths.includes(required), `Missing OpenAPI path: ${required}`);
    }
  });

  console.log(`\nAll ${passed} backend tests passed.`);
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
