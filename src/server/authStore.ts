import crypto from 'node:crypto';
import { and, desc, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { assertDbForWrite, db, isDbConfigured } from '../db/index.ts';
import { loginHistory, passwordResetTokens, userSessions, users } from '../db/schema.ts';
import { getDevLoginHistory, recordLoginHistory } from './audit.ts';

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };

function deriveScryptKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const REFRESH_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
export const RESET_TOKEN_TTL_MS = 1000 * 60 * 30; // 30 minutes

export interface StoredCredential {
  id: number;
  uid: string;
  usernameKey: string;
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  location: string;
  gender: string;
  age: number | null;
  birthday: string | null;
  bioNote: string;
  accountStatus: string;
  createdAt: Date;
}

export interface SessionRecord {
  sessionId: number;
  userId: number;
  token: string;
  refreshToken?: string;
  uid: string;
  displayName: string;
  email: string;
  accountStatus: string;
  expiresAt: number;
}

export interface RequestSecurityMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

interface DevSessionEntry {
  id: number;
  userId: number;
  uid: string;
  tokenHash: string;
  refreshTokenHash: string;
  displayName: string;
  email: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date;
  createdAt: Date;
}

interface DevResetEntry {
  id: number;
  userId: number;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

// Development-only in-memory stores used ONLY when NODE_ENV !== 'production' and SQL_* env vars are absent.
const devCredentialsByKey = new Map<string, StoredCredential>();
const devCredentialsByEmail = new Map<string, StoredCredential>();
const devCredentialsById = new Map<number, StoredCredential>();
const devSessionsByHash = new Map<string, DevSessionEntry>();
const devRefreshByHash = new Map<string, DevSessionEntry>();
const devResetByHash = new Map<string, DevResetEntry>();
let nextDevUserId = 1;
let nextDevSessionId = 1;
let nextDevResetId = 1;

export function normalizeUsername(name: string): string {
  return name.trim().toLowerCase();
}

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function hashOpaqueToken(rawToken: string): string {
  const secret = process.env['SESSION_SECRET']?.trim();
  if (secret) {
    return crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
  }
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await deriveScryptKey(password, salt);
  return { hash: derived.toString('hex'), salt };
}

export async function verifyPassword(
  password: string,
  salt: string,
  expectedHashHex: string,
): Promise<boolean> {
  if (!salt || !expectedHashHex) return false;
  const derived = await deriveScryptKey(password, salt);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export async function createPersistentSession(
  user: { id: number; uid: string; displayName: string; email: string; accountStatus?: string },
  meta: RequestSecurityMeta = {},
): Promise<SessionRecord> {
  assertDbForWrite();

  const token = generateOpaqueToken();
  const refreshToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(token);
  const refreshTokenHash = hashOpaqueToken(refreshToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  if (!isDbConfigured) {
    const entry: DevSessionEntry = {
      id: nextDevSessionId++,
      userId: user.id,
      uid: user.uid,
      tokenHash,
      refreshTokenHash,
      displayName: user.displayName,
      email: user.email,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      expiresAt,
      revokedAt: null,
      lastUsedAt: new Date(),
      createdAt: new Date(),
    };
    devSessionsByHash.set(tokenHash, entry);
    devRefreshByHash.set(refreshTokenHash, entry);
    return {
      sessionId: entry.id,
      userId: user.id,
      token,
      refreshToken,
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
      accountStatus: user.accountStatus ?? 'active',
      expiresAt: expiresAt.getTime(),
    };
  }

  const [created] = await db
    .insert(userSessions)
    .values({
      userId: user.id,
      tokenHash,
      refreshTokenHash,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      expiresAt,
      lastUsedAt: new Date(),
    })
    .returning({ id: userSessions.id });

  return {
    sessionId: created.id,
    userId: user.id,
    token,
    refreshToken,
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    accountStatus: user.accountStatus ?? 'active',
    expiresAt: expiresAt.getTime(),
  };
}

export async function registerAccount(
  input: {
    name: string;
    password: string;
    email?: string;
    location?: string;
    gender?: string;
    age?: number | null;
    birthday?: string | null;
    bioNote?: string;
  },
  meta: RequestSecurityMeta = {},
): Promise<{ credential: StoredCredential; session: SessionRecord } | { error: string }> {
  assertDbForWrite();

  const trimmedName = input.name.trim();
  const key = normalizeUsername(trimmedName);
  const normalizedEmail = normalizeEmail(input.email);

  if (!key) {
    return { error: 'Please enter your name.' };
  }

  const { hash, salt } = await hashPassword(input.password);
  const uid = `local_${crypto.randomBytes(12).toString('hex')}`;
  const now = new Date();

  if (!isDbConfigured) {
    if (devCredentialsByKey.has(key)) {
      return { error: 'An account with this name already exists. Please sign in instead.' };
    }
    if (normalizedEmail && devCredentialsByEmail.has(normalizedEmail)) {
      return { error: 'An account with this email already exists. Please sign in instead.' };
    }

    const credential: StoredCredential = {
      id: nextDevUserId++,
      uid,
      usernameKey: key,
      email: normalizedEmail,
      displayName: trimmedName,
      passwordHash: hash,
      passwordSalt: salt,
      location: (input.location ?? '').trim(),
      gender: (input.gender ?? '').trim(),
      age: input.age ?? null,
      birthday: input.birthday ? input.birthday.trim() : null,
      bioNote: (input.bioNote ?? '').trim(),
      accountStatus: 'active',
      createdAt: now,
    };

    devCredentialsByKey.set(key, credential);
    devCredentialsById.set(credential.id, credential);
    if (normalizedEmail) devCredentialsByEmail.set(normalizedEmail, credential);

    const session = await createPersistentSession(credential, meta);
    await recordLoginHistory({
      userId: credential.id,
      identifier: normalizedEmail || key,
      authMethod: 'password_register',
      status: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { credential, session };
  }

  // PostgreSQL duplicate check on usernameKey and optional email
  const duplicateConditions = [eq(users.usernameKey, key)];
  if (normalizedEmail) {
    duplicateConditions.push(eq(users.email, normalizedEmail));
  }
  const existing = await db
    .select({ id: users.id, usernameKey: users.usernameKey, email: users.email })
    .from(users)
    .where(or(...duplicateConditions))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0].usernameKey === key) {
      return { error: 'An account with this name already exists. Please sign in instead.' };
    }
    return { error: 'An account with this email already exists. Please sign in instead.' };
  }

  const [inserted] = await db
    .insert(users)
    .values({
      uid,
      usernameKey: key,
      email: normalizedEmail,
      emailVerified: false,
      displayName: trimmedName,
      passwordHash: hash,
      passwordSalt: salt,
      authProvider: 'local',
      location: (input.location ?? '').trim(),
      gender: (input.gender ?? '').trim(),
      age: input.age ?? null,
      birthday: input.birthday ? input.birthday.trim() : null,
      bioNote: (input.bioNote ?? '').trim(),
      accountStatus: 'active',
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  const credential: StoredCredential = {
    id: inserted.id,
    uid: inserted.uid,
    usernameKey: inserted.usernameKey ?? key,
    email: inserted.email,
    displayName: inserted.displayName,
    passwordHash: inserted.passwordHash ?? hash,
    passwordSalt: inserted.passwordSalt ?? salt,
    location: inserted.location,
    gender: inserted.gender,
    age: inserted.age,
    birthday: inserted.birthday,
    bioNote: inserted.bioNote,
    accountStatus: inserted.accountStatus,
    createdAt: inserted.createdAt,
  };

  const session = await createPersistentSession(credential, meta);
  await recordLoginHistory({
    userId: credential.id,
    identifier: normalizedEmail || key,
    authMethod: 'password_register',
    status: 'success',
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { credential, session };
}

export async function authenticateAccount(
  input: {
    name: string;
    password: string;
  },
  meta: RequestSecurityMeta = {},
): Promise<{ credential: StoredCredential; session: SessionRecord } | { error: string }> {
  assertDbForWrite();

  const identifier = input.name.trim();
  const key = normalizeUsername(identifier);
  const emailKey = normalizeEmail(identifier);

  if (!isDbConfigured) {
    const credential = devCredentialsByKey.get(key) ?? devCredentialsByEmail.get(emailKey);
    if (!credential) {
      await recordLoginHistory({
        identifier: key,
        authMethod: 'password',
        status: 'failed',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        failureReason: 'account_not_found',
      });
      return { error: 'Invalid name or password.' };
    }
    if (credential.accountStatus !== 'active') {
      await recordLoginHistory({
        userId: credential.id,
        identifier: key,
        authMethod: 'password',
        status: 'failed',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        failureReason: 'account_inactive',
      });
      return { error: 'This account is currently inactive.' };
    }
    const ok = await verifyPassword(input.password, credential.passwordSalt, credential.passwordHash);
    if (!ok) {
      await recordLoginHistory({
        userId: credential.id,
        identifier: key,
        authMethod: 'password',
        status: 'failed',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        failureReason: 'invalid_password',
      });
      return { error: 'Invalid name or password.' };
    }
    const session = await createPersistentSession(credential, meta);
    await recordLoginHistory({
      userId: credential.id,
      identifier: key,
      authMethod: 'password',
      status: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { credential, session };
  }

  const rows = await db
    .select()
    .from(users)
    .where(or(eq(users.usernameKey, key), eq(users.email, emailKey)))
    .limit(1);

  const userRow = rows[0];
  if (!userRow || !userRow.passwordHash || !userRow.passwordSalt) {
    await recordLoginHistory({
      identifier: key,
      authMethod: 'password',
      status: 'failed',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      failureReason: 'account_not_found',
    });
    return { error: 'Invalid name or password.' };
  }

  if (userRow.accountStatus !== 'active') {
    await recordLoginHistory({
      userId: userRow.id,
      identifier: key,
      authMethod: 'password',
      status: 'failed',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      failureReason: 'account_inactive',
    });
    return { error: 'This account is currently inactive.' };
  }

  const ok = await verifyPassword(input.password, userRow.passwordSalt, userRow.passwordHash);
  if (!ok) {
    await recordLoginHistory({
      userId: userRow.id,
      identifier: key,
      authMethod: 'password',
      status: 'failed',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      failureReason: 'invalid_password',
    });
    return { error: 'Invalid name or password.' };
  }

  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, userRow.id));

  const credential: StoredCredential = {
    id: userRow.id,
    uid: userRow.uid,
    usernameKey: userRow.usernameKey ?? key,
    email: userRow.email,
    displayName: userRow.displayName,
    passwordHash: userRow.passwordHash,
    passwordSalt: userRow.passwordSalt,
    location: userRow.location,
    gender: userRow.gender,
    age: userRow.age,
    birthday: userRow.birthday,
    bioNote: userRow.bioNote,
    accountStatus: userRow.accountStatus,
    createdAt: userRow.createdAt,
  };

  const session = await createPersistentSession(credential, meta);
  await recordLoginHistory({
    userId: credential.id,
    identifier: key,
    authMethod: 'password',
    status: 'success',
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { credential, session };
}

export async function getSessionByToken(rawToken: string): Promise<SessionRecord | null> {
  if (!rawToken) return null;
  assertDbForWrite();

  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();

  if (!isDbConfigured) {
    const entry = devSessionsByHash.get(tokenHash);
    if (!entry || entry.revokedAt || entry.expiresAt <= now) {
      return null;
    }
    entry.lastUsedAt = now;
    const cred = devCredentialsById.get(entry.userId);
    return {
      sessionId: entry.id,
      userId: entry.userId,
      token: '', // never re-expose stored token
      uid: entry.uid,
      displayName: cred?.displayName ?? entry.displayName,
      email: cred?.email ?? entry.email,
      accountStatus: cred?.accountStatus ?? 'active',
      expiresAt: entry.expiresAt.getTime(),
    };
  }

  const rows = await db
    .select({
      sessionId: userSessions.id,
      userId: userSessions.userId,
      expiresAt: userSessions.expiresAt,
      revokedAt: userSessions.revokedAt,
      uid: users.uid,
      displayName: users.displayName,
      email: users.email,
      accountStatus: users.accountStatus,
    })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(
      and(
        eq(userSessions.tokenHash, tokenHash),
        isNull(userSessions.revokedAt),
        gt(userSessions.expiresAt, now),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  // Touch lastUsedAt without blocking the request path on failure
  db.update(userSessions)
    .set({ lastUsedAt: now })
    .where(eq(userSessions.id, row.sessionId))
    .catch(() => {});

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    token: '',
    uid: row.uid,
    displayName: row.displayName,
    email: row.email,
    accountStatus: row.accountStatus,
    expiresAt: row.expiresAt.getTime(),
  };
}

/**
 * Rotates a refresh token into a fresh session token pair and revokes the old session row.
 */
export async function refreshSessionToken(
  rawRefreshToken: string,
  meta: RequestSecurityMeta = {},
): Promise<SessionRecord | null> {
  if (!rawRefreshToken) return null;
  assertDbForWrite();

  const refreshHash = hashOpaqueToken(rawRefreshToken);
  const now = new Date();

  if (!isDbConfigured) {
    const entry = devRefreshByHash.get(refreshHash);
    if (!entry || entry.revokedAt) return null;
    if (entry.createdAt.getTime() + REFRESH_TTL_MS <= now.getTime()) return null;

    entry.revokedAt = now;
    devRefreshByHash.delete(refreshHash);
    const cred = devCredentialsById.get(entry.userId);
    if (!cred || cred.accountStatus !== 'active') return null;
    return await createPersistentSession(cred, meta);
  }

  const rows = await db
    .select({
      sessionId: userSessions.id,
      userId: userSessions.userId,
      createdAt: userSessions.createdAt,
      uid: users.uid,
      displayName: users.displayName,
      email: users.email,
      accountStatus: users.accountStatus,
    })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(and(eq(userSessions.refreshTokenHash, refreshHash), isNull(userSessions.revokedAt)))
    .limit(1);

  const row = rows[0];
  if (!row || row.accountStatus !== 'active') return null;
  if (row.createdAt.getTime() + REFRESH_TTL_MS <= now.getTime()) return null;

  await db
    .update(userSessions)
    .set({ revokedAt: now })
    .where(eq(userSessions.id, row.sessionId));

  return await createPersistentSession(
    {
      id: row.userId,
      uid: row.uid,
      displayName: row.displayName,
      email: row.email,
      accountStatus: row.accountStatus,
    },
    meta,
  );
}

export async function revokeSessionByToken(
  rawToken: string,
  meta: RequestSecurityMeta = {},
): Promise<boolean> {
  if (!rawToken) return false;
  assertDbForWrite();

  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();

  if (!isDbConfigured) {
    const entry = devSessionsByHash.get(tokenHash);
    if (!entry) return false;
    entry.revokedAt = now;
    await recordLoginHistory({
      userId: entry.userId,
      identifier: entry.uid,
      authMethod: 'session',
      status: 'logout',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return true;
  }

  const [revoked] = await db
    .update(userSessions)
    .set({ revokedAt: now })
    .where(and(eq(userSessions.tokenHash, tokenHash), isNull(userSessions.revokedAt)))
    .returning({ id: userSessions.id, userId: userSessions.userId });

  if (!revoked) return false;

  await recordLoginHistory({
    userId: revoked.userId,
    identifier: 'session',
    authMethod: 'session',
    status: 'logout',
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
  return true;
}

export async function revokeSessionByIdForUser(userId: number, sessionId: number): Promise<boolean> {
  assertDbForWrite();
  const now = new Date();

  if (!isDbConfigured) {
    for (const entry of devSessionsByHash.values()) {
      if (entry.id === sessionId && entry.userId === userId && !entry.revokedAt) {
        entry.revokedAt = now;
        return true;
      }
    }
    return false;
  }

  const [revoked] = await db
    .update(userSessions)
    .set({ revokedAt: now })
    .where(
      and(
        eq(userSessions.id, sessionId),
        eq(userSessions.userId, userId),
        isNull(userSessions.revokedAt),
      ),
    )
    .returning({ id: userSessions.id });

  return Boolean(revoked);
}

export async function listActiveSessionsForUser(userId: number, currentSessionId?: number) {
  assertDbForWrite();
  const now = new Date();

  if (!isDbConfigured) {
    return Array.from(devSessionsByHash.values())
      .filter((s) => s.userId === userId && !s.revokedAt && s.expiresAt > now)
      .sort((a, b) => b.lastUsedAt.getTime() - a.lastUsedAt.getTime())
      .map((s) => ({
        id: s.id,
        ipAddress: s.ipAddress,
        userAgent: s.userAgent,
        lastUsedAt: s.lastUsedAt,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
        isCurrent: s.id === currentSessionId,
      }));
  }

  const rows = await db
    .select({
      id: userSessions.id,
      ipAddress: userSessions.ipAddress,
      userAgent: userSessions.userAgent,
      lastUsedAt: userSessions.lastUsedAt,
      expiresAt: userSessions.expiresAt,
      createdAt: userSessions.createdAt,
    })
    .from(userSessions)
    .where(
      and(
        eq(userSessions.userId, userId),
        isNull(userSessions.revokedAt),
        gt(userSessions.expiresAt, now),
      ),
    )
    .orderBy(desc(userSessions.lastUsedAt));

  return rows.map((row) => ({
    ...row,
    isCurrent: row.id === currentSessionId,
  }));
}

export async function getLoginHistoryForUser(userId: number, limit = 25) {
  assertDbForWrite();
  const safeLimit = Math.min(100, Math.max(1, limit));

  if (!isDbConfigured) {
    return getDevLoginHistory(userId, safeLimit);
  }

  return await db
    .select({
      id: loginHistory.id,
      authMethod: loginHistory.authMethod,
      status: loginHistory.status,
      ipAddress: loginHistory.ipAddress,
      userAgent: loginHistory.userAgent,
      failureReason: loginHistory.failureReason,
      createdAt: loginHistory.createdAt,
    })
    .from(loginHistory)
    .where(eq(loginHistory.userId, userId))
    .orderBy(desc(loginHistory.createdAt))
    .limit(safeLimit);
}

/**
 * Generates a single-use hashed password reset token valid for 30 minutes.
 * Never returns the token to unauthenticated clients in production — caller decides delivery (e.g., email).
 */
export async function requestPasswordReset(identifier: string): Promise<{
  issued: boolean;
  userId?: number;
  resetToken?: string;
  expiresAt?: Date;
}> {
  assertDbForWrite();
  const key = normalizeUsername(identifier);
  const emailKey = normalizeEmail(identifier);
  if (!key) return { issued: false };

  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  if (!isDbConfigured) {
    const cred = devCredentialsByKey.get(key) ?? devCredentialsByEmail.get(emailKey);
    if (!cred) return { issued: false };
    devResetByHash.set(tokenHash, {
      id: nextDevResetId++,
      userId: cred.id,
      tokenHash,
      expiresAt,
      usedAt: null,
      createdAt: new Date(),
    });
    return { issued: true, userId: cred.id, resetToken: rawToken, expiresAt };
  }

  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.usernameKey, key), eq(users.email, emailKey)))
    .limit(1);

  const userRow = rows[0];
  if (!userRow) return { issued: false };

  await db.insert(passwordResetTokens).values({
    userId: userRow.id,
    tokenHash,
    expiresAt,
  });

  return { issued: true, userId: userRow.id, resetToken: rawToken, expiresAt };
}

/**
 * Confirms a password reset token, updates password hash/salt, marks token used, and revokes all active sessions.
 */
export async function confirmPasswordReset(input: {
  token: string;
  newPassword: string;
}): Promise<{ ok: true; userId: number } | { error: string }> {
  assertDbForWrite();
  const tokenHash = hashOpaqueToken(input.token.trim());
  const now = new Date();
  const { hash, salt } = await hashPassword(input.newPassword);

  if (!isDbConfigured) {
    const entry = devResetByHash.get(tokenHash);
    if (!entry || entry.usedAt || entry.expiresAt <= now) {
      return { error: 'Invalid or expired password reset token.' };
    }
    const cred = devCredentialsById.get(entry.userId);
    if (!cred) return { error: 'Invalid or expired password reset token.' };
    entry.usedAt = now;
    cred.passwordHash = hash;
    cred.passwordSalt = salt;
    // Revoke all existing sessions for security
    for (const s of devSessionsByHash.values()) {
      if (s.userId === cred.id) s.revokedAt = now;
    }
    return { ok: true, userId: cred.id };
  }

  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    const record = rows[0];
    if (!record) return null;

    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(eq(passwordResetTokens.id, record.id));

    await tx
      .update(users)
      .set({ passwordHash: hash, passwordSalt: salt, updatedAt: now })
      .where(eq(users.id, record.userId));

    await tx
      .update(userSessions)
      .set({ revokedAt: now })
      .where(and(eq(userSessions.userId, record.userId), isNull(userSessions.revokedAt)));

    return record.userId;
  });

  if (!result) {
    return { error: 'Invalid or expired password reset token.' };
  }
  return { ok: true, userId: result };
}

/**
 * Deletes expired or long-revoked sessions and used reset tokens from PostgreSQL.
 */
export async function cleanupExpiredSessions(): Promise<{ deletedSessions: number; deletedResetTokens: number }> {
  if (!isDbConfigured) {
    const now = new Date();
    let deletedSessions = 0;
    let deletedResetTokens = 0;
    for (const [k, s] of devSessionsByHash.entries()) {
      if (s.expiresAt <= now || s.revokedAt) {
        devSessionsByHash.delete(k);
        deletedSessions++;
      }
    }
    for (const [k, r] of devResetByHash.entries()) {
      if (r.expiresAt <= now || r.usedAt) {
        devResetByHash.delete(k);
        deletedResetTokens++;
      }
    }
    return { deletedSessions, deletedResetTokens };
  }

  const now = new Date();
  const cutoff = new Date(Date.now() - 1000 * 60 * 60 * 24 * 7); // keep revoked history 7 days
  const deletedSessionsRows = await db
    .delete(userSessions)
    .where(or(lte(userSessions.expiresAt, now), lte(userSessions.revokedAt, cutoff)))
    .returning({ id: userSessions.id });

  const deletedResetRows = await db
    .delete(passwordResetTokens)
    .where(or(lte(passwordResetTokens.expiresAt, now), lte(passwordResetTokens.usedAt, cutoff)))
    .returning({ id: passwordResetTokens.id });

  return {
    deletedSessions: deletedSessionsRows.length,
    deletedResetTokens: deletedResetRows.length,
  };
}

export function sanitizeCredential(credential: StoredCredential) {
  return {
    id: credential.id,
    uid: credential.uid,
    email: credential.email,
    displayName: credential.displayName,
    location: credential.location,
    gender: credential.gender,
    age: credential.age,
    birthday: credential.birthday,
    bioNote: credential.bioNote,
    accountStatus: credential.accountStatus,
  };
}
