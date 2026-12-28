import express, { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { DatabaseUnavailableError, isDbConfigured, isProdEnv } from '../db/index.ts';
import {
  extractRawSessionToken,
  REFRESH_COOKIE_NAME,
  requireAuth,
  SESSION_COOKIE_NAME,
  type AuthRequest,
} from '../middleware/auth.ts';
import type { FestivalRegion } from '../shared/festivals.ts';
import { ALL_MODEL_TYPES } from '../shared/models.ts';
import { extractRequestMeta, logAuditEvent } from './audit.ts';
import { verifyGoogleAccessToken } from './googleAuth.ts';
import {
  claimFilesForUser,
  deliverFilesForConnection,
  getFileForUser,
  listReceivedFiles,
  listSentFiles,
  MAX_SHARED_FILE_BYTES,
  sendFileToConnection,
} from './fileService.ts';
import {
  addIdentity,
  claimPendingGifts,
  findUserIdByVerifiedIdentity,
  findUserIdByUsername,
  getAccount,
  removeIdentity,
  setUsername,
} from './identityService.ts';
import {
  createPersistentSession,
  authenticateAccount,
  confirmPasswordReset,
  getLoginHistoryForUser,
  listActiveSessionsForUser,
  REFRESH_TTL_MS,
  refreshSessionToken,
  registerAccount,
  requestPasswordReset,
  revokeSessionByIdForUser,
  revokeSessionByToken,
  SESSION_TTL_MS,
} from './authStore.ts';
import { isFcmConfigured } from './fcm.ts';
import { getFestivalState } from './festivals/detector.ts';
import {
  createImportantDate,
  deleteImportantDate,
  listImportantDates,
  updateImportantDate,
} from './importantDatesService.ts';
import {
  getNotificationPreferences,
  listDeviceTokensForUser,
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
  registerDeviceToken,
  revokeDeviceToken,
  updateNotificationPreferences,
} from './notificationService.ts';
import { buildOpenApiSpec } from './openapi.ts';
import {
  setConnectionFavorite,
  deliverTaggedGiftsForConnection,
  getUserById,
  createConnection,
  createGift,
  deleteConnection,
  deleteGift,
  getConnectionById,
  getDashboardData,
  getGiftById,
  getOrCreateUser,
  listCheckinsForConnection,
  listConnections,
  listGifts,
  listOccasions,
  listReceivedGifts,
  logMeaningfulCheckin,
  markGiftOpened,
  sendGiftToRecipient,
  snoozeReminder,
  updateConnection,
  updateGift,
  updateGiftStatus,
  updateUserProfile,
} from './queries.ts';
import { getSchedulerStatus } from './scheduler.ts';
import {
  blockUser,
  getRelationshipPreferences,
  listBlockedUsers,
  listConnectionRequests,
  removeMutualConnection,
  respondToConnectionRequest,
  searchRegisteredUsers,
  sendConnectionRequest,
  unblockUser,
  updateRelationshipPreferences,
} from './socialService.ts';

const apiRouter = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

const resetRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset requests. Please try again shortly.' },
});

function setSessionCookies(
  res: Response,
  session: { token: string; refreshToken?: string },
  isHttps: boolean,
) {
  const secure = isProdEnv || isHttps;
  const baseOpts = {
    httpOnly: true,
    secure,
    sameSite: secure ? ('none' as const) : ('lax' as const),
    partitioned: secure ? true : undefined,
    path: '/',
  };
  res.cookie(SESSION_COOKIE_NAME, session.token, {
    ...baseOpts,
    maxAge: SESSION_TTL_MS,
  });
  if (session.refreshToken) {
    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, {
      ...baseOpts,
      maxAge: REFRESH_TTL_MS,
    });
  }
}

function clearSessionCookies(res: Response, isHttps: boolean) {
  const secure = isProdEnv || isHttps;
  const baseOpts = {
    httpOnly: true,
    secure,
    sameSite: secure ? ('none' as const) : ('lax' as const),
    partitioned: secure ? true : undefined,
    path: '/',
  };
  res.clearCookie(SESSION_COOKIE_NAME, baseOpts);
  res.clearCookie(REFRESH_COOKIE_NAME, baseOpts);
}

function handleError(res: Response, error: unknown) {
  if (error instanceof DatabaseUnavailableError) {
    res.status(503).json({ error: error.message });
    return;
  }
  const statusCode =
    error && typeof error === 'object' && 'statusCode' in error
      ? Number((error as { statusCode?: unknown }).statusCode)
      : NaN;
  if (Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599) {
    const message = error instanceof Error ? error.message : 'Request failed.';
    res.status(statusCode).json({ error: message });
    return;
  }
  console.error('API route error:', error);
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  res.status(500).json({ error: message });
}

function parsePositiveId(raw: string): number | null {
  const id = Number(raw);
  // Postgres integer ids are int32; anything larger can only be an attack or a typo.
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

// ---------- Public Health & OpenAPI ----------

apiRouter.get('/health', (_req, res) => {
  const dbReady = isDbConfigured;
  const statusCode = isProdEnv && !dbReady ? 503 : 200;
  res.status(statusCode).json({
    status: statusCode === 200 ? 'ok' : 'degraded',
    service: 'navpal-api',
    timestamp: new Date().toISOString(),
    database: {
      configured: dbReady,
      mode: dbReady ? 'postgresql' : isProdEnv ? 'missing_required_config' : 'dev_memory_fallback',
    },
    push: {
      fcmConfigured: isFcmConfigured(),
    },
    scheduler: getSchedulerStatus(),
  });
});

apiRouter.get('/openapi.json', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(buildOpenApiSpec());
});

// ---------- Public Location Autocomplete ----------

interface LocationSuggestion {
  label: string;
  city: string;
  state?: string;
  country?: string;
}

const locationCache = new Map<string, { expires: number; items: LocationSuggestion[] }>();
const LOCATION_CACHE_TTL_MS = 10 * 60 * 1000;

function formatLocationParts(parts: Array<string | undefined>): string {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const part of parts) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
  }
  return clean.join(', ');
}

apiRouter.get('/locations/search', async (req, res) => {
  const raw = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (raw.length < 2 || raw.length > 80) {
    res.json({ suggestions: [] });
    return;
  }
  const cacheKey = raw.toLowerCase();
  const cached = locationCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({ suggestions: cached.items });
    return;
  }

  const dedup = new Set<string>();
  const suggestions: LocationSuggestion[] = [];
  const pushUnique = (item: LocationSuggestion) => {
    const key = item.label.toLowerCase();
    if (!item.label || dedup.has(key)) return;
    dedup.add(key);
    suggestions.push(item);
  };

  // Primary: Photon (fast, autocomplete-oriented, no API key required)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(raw)}&limit=7&lang=en`;
    const r = await fetch(photonUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (r.ok) {
      const data = (await r.json()) as {
        features?: Array<{
          properties?: {
            name?: string;
            city?: string;
            state?: string;
            country?: string;
            type?: string;
          };
        }>;
      };
      for (const feat of data.features ?? []) {
        const p = feat.properties;
        if (!p) continue;
        const primary = p.city || p.name;
        if (!primary) continue;
        const label = formatLocationParts([primary, p.state, p.country]);
        pushUnique({ label, city: primary, state: p.state, country: p.country });
        if (suggestions.length >= 6) break;
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  // Fallback: OpenStreetMap Nominatim
  if (suggestions.length === 0) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(raw)}`;
      const r = await fetch(nomUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Kinfetti/1.0 (location-autocomplete)',
        },
      });
      clearTimeout(timer);
      if (r.ok) {
        const rows = (await r.json()) as Array<{
          name?: string;
          address?: {
            city?: string;
            town?: string;
            village?: string;
            municipality?: string;
            county?: string;
            state?: string;
            country?: string;
          };
        }>;
        for (const row of rows) {
          const addr = row.address ?? {};
          const primary =
            addr.city || addr.town || addr.village || addr.municipality || row.name || addr.county;
          if (!primary) continue;
          const label = formatLocationParts([primary, addr.state, addr.country]);
          pushUnique({ label, city: primary, state: addr.state, country: addr.country });
          if (suggestions.length >= 6) break;
        }
      }
    } catch {
      // Gracefully return empty list if external geocoder is unreachable
    }
  }

  if (locationCache.size > 120) {
    const oldestKey = locationCache.keys().next().value;
    if (oldestKey) locationCache.delete(oldestKey);
  }
  locationCache.set(cacheKey, { expires: Date.now() + LOCATION_CACHE_TTL_MS, items: suggestions });

  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({ suggestions });
});

// ---------- Auth Endpoints ----------

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address')
    .max(160)
    .optional()
    .or(z.literal('')),
  location: z.string().trim().max(80).optional().default(''),
  gender: z.string().trim().max(32).optional().default(''),
  age: z
    .union([
      z.coerce.number().int().min(1, 'Enter a valid age').max(120, 'Enter a valid age'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (typeof v === 'number' ? v : null)),
  birthday: z
    .string()
    .trim()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/, 'Birthday must be a valid date')
    .optional()
    .transform((v) => (v ? v : null)),
  bioNote: z.string().trim().max(240).optional().default(''),
});

const loginSchema = z.object({
  name: z.string().trim().min(1, 'Name or email is required').max(160),
  password: z.string().min(1, 'Password is required').max(128),
});

apiRouter.post('/auth/register', authRateLimiter, async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details' });
      return;
    }

    const meta = extractRequestMeta(req);
    const result = await registerAccount(
      {
        name: parsed.data.name,
        email: parsed.data.email || undefined,
        password: parsed.data.password,
        location: parsed.data.location,
        gender: parsed.data.gender,
        age: parsed.data.age,
        birthday: parsed.data.birthday,
        bioNote: parsed.data.bioNote,
      },
      meta,
    );

    if ('error' in result) {
      res.status(409).json({ error: result.error });
      return;
    }

    const profile = await getOrCreateUser({
      uid: result.credential.uid,
      email: result.credential.email,
      displayName: result.credential.displayName,
      location: result.credential.location,
      gender: result.credential.gender,
      age: result.credential.age,
      birthday: result.credential.birthday,
      bioNote: result.credential.bioNote,
    });

    await logAuditEvent({
      actorUserId: profile.id,
      action: 'auth.register',
      entityType: 'user',
      entityId: profile.id,
      ...meta,
    });

    setSessionCookies(res, result.session, req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.status(201).json({
      token: result.session.token,
      profile,
    });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/auth/login', authRateLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sign-in details' });
      return;
    }

    const meta = extractRequestMeta(req);
    const result = await authenticateAccount(
      {
        name: parsed.data.name,
        password: parsed.data.password,
      },
      meta,
    );

    if ('error' in result) {
      res.status(401).json({ error: result.error });
      return;
    }

    const profile = await getOrCreateUser({
      uid: result.credential.uid,
      email: result.credential.email,
      displayName: result.credential.displayName,
      location: result.credential.location,
      gender: result.credential.gender,
      age: result.credential.age,
      birthday: result.credential.birthday,
      bioNote: result.credential.bioNote,
    });

    await logAuditEvent({
      actorUserId: profile.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: profile.id,
      ...meta,
    });

    setSessionCookies(res, result.session, req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.json({
      token: result.session.token,
      profile,
    });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/auth/refresh', authRateLimiter, async (req, res) => {
  try {
    const cookies = (req as { cookies?: Record<string, string | undefined> }).cookies;
    const rawRefresh =
      (typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()) ||
      cookies?.[REFRESH_COOKIE_NAME] ||
      '';

    if (!rawRefresh) {
      res.status(401).json({ error: 'Missing refresh token' });
      return;
    }

    const meta = extractRequestMeta(req);
    const rotated = await refreshSessionToken(rawRefresh, meta);
    if (!rotated) {
      clearSessionCookies(res, req.secure || req.headers['x-forwarded-proto'] === 'https');
      res.status(401).json({ error: 'Invalid or expired refresh token' });
      return;
    }

    setSessionCookies(res, rotated, req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.json({
      token: rotated.token,
      expiresAt: rotated.expiresAt,
    });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/auth/logout', async (req, res) => {
  try {
    const { token } = extractRawSessionToken(req);
    const meta = extractRequestMeta(req);
    if (token) {
      await revokeSessionByToken(token, meta);
    }
    clearSessionCookies(res, req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/auth/password-reset/request', resetRateLimiter, async (req, res) => {
  try {
    const parsed = z
      .object({ identifier: z.string().trim().min(1).max(160) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide your account name or email.' });
      return;
    }

    const result = await requestPasswordReset(parsed.data.identifier);
    if (result.issued) {
      await logAuditEvent({
        actorUserId: result.userId ?? null,
        action: 'auth.password_reset_requested',
        entityType: 'user',
        entityId: result.userId ?? null,
        ...extractRequestMeta(req),
      });
    }

    // Never expose whether the account exists; never leak reset tokens in production responses.
    res.json({
      ok: true,
      message: 'If an account matches that identifier, password reset instructions have been prepared.',
    });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/auth/password-reset/confirm', resetRateLimiter, async (req, res) => {
  try {
    const parsed = z
      .object({
        token: z.string().trim().min(16).max(200),
        newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reset request' });
      return;
    }

    const result = await confirmPasswordReset(parsed.data);
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }

    await logAuditEvent({
      actorUserId: result.userId,
      action: 'auth.password_reset_confirmed',
      entityType: 'user',
      entityId: result.userId,
      ...extractRequestMeta(req),
    });

    res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- Public Festival Detection Endpoints ----------

const VALID_REGIONS = new Set<FestivalRegion>(['all', 'north', 'east', 'west', 'south']);

// Google sign-in (OAuth 2.0): the browser obtains a Google access token via Google Identity Services and
// sends it here. We verify it was issued to our client id, then create/find the user and start a session.
apiRouter.post('/auth/google', authRateLimiter, async (req, res) => {
  try {
    const parsed = z.object({ accessToken: z.string().min(20).max(4096) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing Google credential.' });
      return;
    }
    let identity;
    try {
      identity = await verifyGoogleAccessToken(parsed.data.accessToken);
    } catch (err) {
      console.error('[auth/google] misconfigured:', err instanceof Error ? err.message : err);
      res.status(503).json({ error: 'Google sign-in is not configured on the server.' });
      return;
    }
    if (!identity) {
      res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
      return;
    }
    const meta = extractRequestMeta(req);
    // Resolve which account this Google identity belongs to: linked Google id -> linked verified email -> new/legacy account.
    let existingUserId =
      (await findUserIdByVerifiedIdentity('google', identity.sub)) ??
      (await findUserIdByVerifiedIdentity('email', identity.email));
    let profile;
    if (existingUserId) {
      profile = await getUserById(existingUserId);
    } else {
      profile = await getOrCreateUser({
        uid: `google_${identity.sub}`,
        email: identity.email,
        displayName: identity.name,
      });
    }
    if (!profile) {
      res.status(500).json({ error: 'Could not load your account.' });
      return;
    }
    await addIdentity(profile.id, 'google', identity.sub, true);
    await addIdentity(profile.id, 'email', identity.email, true);
    await claimPendingGifts(profile.id);
    await claimFilesForUser(profile.id, (await getAccount(profile.id)).identities.filter((i) => i.type === 'email' && i.verified).map((i) => i.value));
    const session = await createPersistentSession(
      { id: profile.id, uid: profile.uid, displayName: profile.displayName, email: profile.email },
      meta,
    );
    await logAuditEvent({
      actorUserId: profile.id,
      action: 'auth.google',
      entityType: 'user',
      entityId: profile.id,
      ...meta,
    });
    setSessionCookies(res, session, req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.json({ token: session.token, profile });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/festivals', async (req, res) => {
  try {
    const rawRegion = typeof req.query.region === 'string' ? req.query.region : 'all';
    const region: FestivalRegion = VALID_REGIONS.has(rawRegion as FestivalRegion)
      ? (rawRegion as FestivalRegion)
      : 'all';
    const state = await getFestivalState({ region });
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(state);
  } catch (error) {
    console.error('Festival state error:', error);
    res.status(500).json({ error: 'Unable to load festival calendar right now.' });
  }
});

apiRouter.post('/festivals/refresh', async (req, res) => {
  try {
    const rawRegion = typeof req.body?.region === 'string' ? req.body.region : 'all';
    const region: FestivalRegion = VALID_REGIONS.has(rawRegion as FestivalRegion)
      ? (rawRegion as FestivalRegion)
      : 'all';
    const state = await getFestivalState({ region, forceRefresh: true });
    res.json(state);
  } catch (error) {
    console.error('Festival refresh error:', error);
    res.status(500).json({ error: 'Unable to refresh festival calendar right now.' });
  }
});

// ---------- Protected Routes ----------

apiRouter.use(requireAuth);

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  return await getOrCreateUser({ uid, email, displayName });
}

// Session & Login History Management
apiRouter.get('/auth/sessions', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const sessions = await listActiveSessionsForUser(user.id, req.session?.sessionId);
    res.json({ sessions });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/auth/sessions/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid session ID' });
      return;
    }
    const user = await resolveUser(req);
    const revoked = await revokeSessionByIdForUser(user.id, id);
    if (!revoked) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/auth/login-history', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const limit = Number(req.query.limit) || 25;
    const history = await getLoginHistoryForUser(user.id, limit);
    res.json({ history });
  } catch (error) {
    handleError(res, error);
  }
});

// Profile & Dashboard
const profilePatchSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  bioNote: z.string().trim().max(240).optional(),
  avatarHue: z.string().trim().min(1).max(32).optional(),
  preferredTheme: z.enum(['macchiato', 'latte']).optional(),
  location: z.string().trim().max(80).optional(),
  gender: z.string().trim().max(32).optional(),
  age: z.union([z.coerce.number().int().min(1).max(120), z.null()]).optional(),
  birthday: z
    .string()
    .trim()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/, 'Birthday must be a valid date')
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  email: z.string().trim().email().max(160).optional(),
  profileImageUrl: z.string().trim().url().max(500).nullable().optional(),
  birthdayVisibility: z.enum(['private', 'connections', 'public']).optional(),
  preferredRegion: z.enum(['all', 'north', 'east', 'west', 'south']).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
});

apiRouter.get('/profile', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    res.json({ profile: user });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.patch('/profile', async (req: AuthRequest, res) => {
  try {
    const parsed = profilePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data' });
      return;
    }
    const user = await resolveUser(req);
    const updated = await updateUserProfile(user.id, parsed.data);
    res.json({ profile: updated });
  } catch (error) {
    handleError(res, error);
  }
});

// ---------- Account: username & linked identities ----------

apiRouter.get('/account', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    res.json(await getAccount(user.id));
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.put('/account/username', async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ username: z.string().min(1).max(40) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a username.' });
      return;
    }
    const user = await resolveUser(req);
    const result = await setUsername(user.id, parsed.data.username);
    if ('error' in result) {
      res.status(409).json({ error: result.error });
      return;
    }
    res.json(await getAccount(user.id));
  } catch (error) {
    handleError(res, error);
  }
});

// Unverified contact details (no email/SMS verification in this demo). Verified ones come from Google sign-in.
apiRouter.post('/account/identities', async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({ type: z.enum(['email', 'phone']), value: z.string().trim().min(3).max(160) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email or phone number.' });
      return;
    }
    const user = await resolveUser(req);
    const result = await addIdentity(user.id, parsed.data.type, parsed.data.value, false);
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(await getAccount(user.id));
  } catch (error) {
    handleError(res, error);
  }
});

// Link a Google account to the signed-in account (verifies the email, so pending gifts for it are delivered).
apiRouter.post('/account/link-google', async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ accessToken: z.string().min(20).max(4096) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing Google credential.' });
      return;
    }
    const identity = await verifyGoogleAccessToken(parsed.data.accessToken);
    if (!identity) {
      res.status(401).json({ error: 'Google account could not be verified.' });
      return;
    }
    const user = await resolveUser(req);
    for (const [type, value] of [['google', identity.sub], ['email', identity.email]] as const) {
      const result = await addIdentity(user.id, type, value, true);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
    }
    await claimPendingGifts(user.id);
    await claimFilesForUser(user.id, (await getAccount(user.id)).identities.filter((i) => i.type === 'email' && i.verified).map((i) => i.value));
    res.json(await getAccount(user.id));
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/account/identities/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid identity ID' });
      return;
    }
    const user = await resolveUser(req);
    if (!(await removeIdentity(user.id, id))) {
      res.status(404).json({ error: 'Identity not found' });
      return;
    }
    res.json(await getAccount(user.id));
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/occasions', async (_req: AuthRequest, res) => {
  try {
    const items = await listOccasions();
    res.json({ occasions: items });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const data = await getDashboardData(user.id);
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

// Connections (Manual Contacts + Mutual Registered Users)
const connectionSchema = z.object({
  name: z.string().trim().max(60).optional(),
  // Registered user's username: links the person to their account (name is auto-filled if left blank).
  username: z.string().trim().max(40).nullable().optional(),
  relationship: z.string().trim().min(1).max(32).default('Friend'),
  avatarColor: z.string().trim().min(1).max(32).default('peach'),
  specialDate: z.string().trim().max(12).nullable().optional(),
  specialLabel: z.string().trim().max(40).nullable().optional(),
  checkinCadenceDays: z.coerce.number().int().min(1).max(90).default(7),
  notes: z.string().trim().max(500).default(''),
  email: z.string().trim().max(160).email('Enter a valid email').nullable().optional().or(z.literal('')),
  phone: z.string().trim().max(32).nullable().optional(),
});


async function resolveConnectionUsername(
  ownerId: number,
  username: string | null | undefined,
): Promise<{ userId: number; displayName: string } | { error: string } | null> {
  const key = (username ?? '').trim().replace(/^@/, '');
  if (!key) return null;
  const targetId = await findUserIdByUsername(key);
  if (!targetId) return { error: `No one has the username "${key}" yet. Check the spelling, or add them by name instead.` };
  if (targetId === ownerId) return { error: 'That is your own username.' };
  const target = await getUserById(targetId);
  return { userId: targetId, displayName: target?.displayName ?? key };
}

function isUniqueViolation(error: unknown): boolean {
  // wrapDbError nests the driver error a couple of levels deep, so walk the cause chain.
  let e: unknown = error;
  for (let depth = 0; depth < 5 && e; depth += 1) {
    if ((e as { code?: string }).code === '23505') return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

apiRouter.get('/connections', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listConnections(user.id);
    res.json({ connections: items });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/connections', async (req: AuthRequest, res) => {
  try {
    const parsed = connectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid connection data' });
      return;
    }
    const user = await resolveUser(req);
    const linked = await resolveConnectionUsername(user.id, parsed.data.username);
    if (linked && 'error' in linked) {
      res.status(404).json({ error: linked.error });
      return;
    }
    const name = parsed.data.name || linked?.displayName;
    if (!name) {
      res.status(400).json({ error: 'Enter a name or a username.' });
      return;
    }
    const { username: _u, ...rest } = parsed.data;
    const created = await createConnection(user.id, {
      ...rest,
      name,
      connectedUserId: linked?.userId ?? null,
      specialDate: parsed.data.specialDate || null,
      specialLabel: parsed.data.specialLabel || null,
      email: parsed.data.email || null,
      phone: parsed.data.phone || null,
    });
    if (created && ((created as { email?: string | null }).email || linked)) {
      await deliverTaggedGiftsForConnection(user.id, created.id).catch(() => undefined);
      await deliverFilesForConnection(user.id, created.id).catch(() => undefined);
    }
    res.status(201).json({ connection: created });
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: 'That person is already in your circle.' });
      return;
    }
    handleError(res, error);
  }
});

apiRouter.patch('/connections/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid connection ID' });
      return;
    }
    const parsed = connectionSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid connection data' });
      return;
    }
    const user = await resolveUser(req);
    const linked = await resolveConnectionUsername(user.id, parsed.data.username);
    if (linked && 'error' in linked) {
      res.status(404).json({ error: linked.error });
      return;
    }
    const { username: _u, name: patchName, ...rest } = parsed.data;
    const updated = await updateConnection(user.id, id, {
      ...rest,
      ...(patchName ? { name: patchName } : {}),
      ...(linked ? { connectedUserId: linked.userId } : {}),
    });
    if (!updated) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    if ((updated as { email?: string | null }).email || linked) {
      await deliverTaggedGiftsForConnection(user.id, id).catch(() => undefined);
      await deliverFilesForConnection(user.id, id).catch(() => undefined);
    }
    res.json({ connection: updated });
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: 'That person is already in your circle.' });
      return;
    }
    handleError(res, error);
  }
});

// Dedicated route so toggling a favourite never touches (or resets) the other connection fields.
apiRouter.put('/connections/:id/favorite', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    const parsed = z.object({ isFavorite: z.boolean() }).safeParse(req.body);
    if (!id || !parsed.success) {
      res.status(400).json({ error: 'Invalid request' });
      return;
    }
    const user = await resolveUser(req);
    const updated = await setConnectionFavorite(user.id, id, parsed.data.isFavorite);
    if (!updated) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/connections/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid connection ID' });
      return;
    }
    const user = await resolveUser(req);
    const deleted = await deleteConnection(user.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/connections/:id/history', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid connection ID' });
      return;
    }
    const user = await resolveUser(req);
    const conn = await getConnectionById(user.id, id);
    if (!conn) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    const history = await listCheckinsForConnection(user.id, id);
    res.json({ checkins: history });
  } catch (error) {
    handleError(res, error);
  }
});

// Social User-to-User Connections
apiRouter.get('/users/search', async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const user = await resolveUser(req);
    const users = await searchRegisteredUsers(user.id, q);
    res.json({ users });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/social/requests', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const data = await listConnectionRequests(user.id);
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/social/requests', async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        recipientUserId: z.coerce.number().int().positive(),
        message: z.string().trim().max(240).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request payload' });
      return;
    }
    const user = await resolveUser(req);
    const result = await sendConnectionRequest(user.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ request: result.request });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/social/requests/:id/:action', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    const action = req.params.action;
    if (!id || (action !== 'accept' && action !== 'reject' && action !== 'cancel')) {
      res.status(400).json({ error: 'Invalid request ID or action' });
      return;
    }
    const user = await resolveUser(req);
    const result = await respondToConnectionRequest(user.id, id, action);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    await logAuditEvent({
      actorUserId: user.id,
      action: `social.request_${action}`,
      entityType: 'connection_request',
      entityId: id,
      ...extractRequestMeta(req),
    });
    res.json({ request: result.request });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/social/connections/:connectedUserId', async (req: AuthRequest, res) => {
  try {
    const connectedUserId = parsePositiveId(String(req.params.connectedUserId));
    if (!connectedUserId) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }
    const user = await resolveUser(req);
    const removed = await removeMutualConnection(user.id, connectedUserId);
    if (!removed) {
      res.status(404).json({ error: 'Mutual connection not found' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/social/blocks', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const blocks = await listBlockedUsers(user.id);
    res.json({ blocks });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/social/blocks', async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        userId: z.coerce.number().int().positive(),
        reason: z.string().trim().max(200).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid block request' });
      return;
    }
    const user = await resolveUser(req);
    const result = await blockUser(user.id, parsed.data.userId, parsed.data.reason);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    await logAuditEvent({
      actorUserId: user.id,
      action: 'social.block_user',
      entityType: 'user',
      entityId: parsed.data.userId,
      ...extractRequestMeta(req),
    });
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/social/blocks/:userId', async (req: AuthRequest, res) => {
  try {
    const blockedUserId = parsePositiveId(String(req.params.userId));
    if (!blockedUserId) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }
    const user = await resolveUser(req);
    const ok = await unblockUser(user.id, blockedUserId);
    if (!ok) {
      res.status(404).json({ error: 'Block entry not found' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/social/preferences', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const preferences = await getRelationshipPreferences(user.id);
    res.json({ preferences });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.patch('/social/preferences', async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        allowSearchByEmail: z.boolean().optional(),
        allowSearchByName: z.boolean().optional(),
        defaultCheckinCadenceDays: z.coerce.number().int().min(1).max(90).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid relationship preferences' });
      return;
    }
    const user = await resolveUser(req);
    const preferences = await updateRelationshipPreferences(user.id, parsed.data);
    res.json({ preferences });
  } catch (error) {
    handleError(res, error);
  }
});

// Important Dates CRUD
const importantDateSchema = z.object({
  connectionId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(80),
  eventType: z.enum(['birthday', 'anniversary', 'wedding', 'milestone', 'custom']).default('custom'),
  eventDate: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2}|\d{2}-\d{2})$/, 'Date must be YYYY-MM-DD or MM-DD'),
  isRecurring: z.boolean().default(true),
  reminderDays: z.array(z.number().int().min(0).max(365)).max(12).optional(),
  notes: z.string().trim().max(400).optional(),
  isEnabled: z.boolean().optional(),
});

apiRouter.get('/important-dates', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listImportantDates(user.id);
    res.json({ importantDates: items });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/important-dates', async (req: AuthRequest, res) => {
  try {
    const parsed = importantDateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid important date' });
      return;
    }
    const user = await resolveUser(req);
    const result = await createImportantDate(user.id, parsed.data);
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ importantDate: result.importantDate });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.patch('/important-dates/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid date ID' });
      return;
    }
    const parsed = importantDateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid important date' });
      return;
    }
    const user = await resolveUser(req);
    const result = await updateImportantDate(user.id, id, parsed.data);
    if ('error' in result) {
      res.status(result.error === 'Important date not found.' ? 404 : 400).json({ error: result.error });
      return;
    }
    res.json({ importantDate: result.importantDate });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/important-dates/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid date ID' });
      return;
    }
    const user = await resolveUser(req);
    const deleted = await deleteImportantDate(user.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Important date not found' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

// Check-ins & Snooze
const ALLOWED_FILE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.mp3',
  '.wav',
  '.m4a',
  '.zip',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
]);

const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 100);
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return '';
  return name.slice(idx).toLowerCase();
}

const attachmentSchema = z.object({
  fileName: z.string().trim().min(1, 'File name is required').max(160),
  fileSize: z.number().int().min(1, 'File cannot be empty').max(MAX_ATTACHMENT_BYTES, 'File must be 4 MB or smaller'),
  mimeType: z.string().trim().max(120).optional().default('application/octet-stream'),
});

const checkinSchema = z.object({
  connectionId: z.coerce.number().int().positive(),
  activityType: z.enum(['message', 'call', 'visit', 'occasion', 'gift', 'file']),
  note: z.string().trim().max(400).default(''),
  attachment: attachmentSchema.optional(),
});

// ---------- Custom gifts: files sent to a connection ----------
// Raw bytes in the body (no base64 overhead); metadata in headers. Capped to fit Vercel's 4.5 MB request limit.
apiRouter.post(
  '/files',
  express.raw({ type: 'application/octet-stream', limit: MAX_SHARED_FILE_BYTES }),
  async (req: AuthRequest, res) => {
    try {
      const connectionId = parsePositiveId(String(req.headers['x-connection-id'] ?? ''));
      const rawName = decodeURIComponent(String(req.headers['x-file-name'] ?? ''));
      const note = decodeURIComponent(String(req.headers['x-note'] ?? '')).slice(0, 400);
      const mimeType = String(req.headers['x-file-type'] ?? 'application/octet-stream').slice(0, 120);
      const data = req.body as Buffer;
      if (!connectionId || !Buffer.isBuffer(data) || data.length === 0) {
        res.status(400).json({ error: 'Choose a person and a non-empty file.' });
        return;
      }
      const cleanName = sanitizeFileName(rawName);
      if (!cleanName || !ALLOWED_FILE_EXTENSIONS.has(getFileExtension(cleanName))) {
        res.status(400).json({ error: 'Unsupported file type. Allowed: images, PDF, TXT, MD, CSV, audio, Office docs, or ZIP.' });
        return;
      }
      const user = await resolveUser(req);
      const result = await sendFileToConnection(user.id, { connectionId, fileName: cleanName, mimeType, note, data });
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json(result);
    } catch (error) {
      if ((error as { type?: string })?.type === 'entity.too.large') {
        res.status(413).json({ error: 'File must be 4 MB or smaller.' });
        return;
      }
      handleError(res, error);
    }
  },
);

apiRouter.get('/files/received', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    res.json({ files: await listReceivedFiles(user.id) });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/files/sent', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    res.json({ files: await listSentFiles(user.id) });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/files/:id/download', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid file ID' });
      return;
    }
    const user = await resolveUser(req);
    const file = await getFileForUser(user.id, id);
    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.data);
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/checkins', async (req: AuthRequest, res) => {
  try {
    const parsed = checkinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid check-in data' });
      return;
    }

    let safeAttachment: { fileName: string; fileSize: number; mimeType: string } | undefined;
    if (parsed.data.activityType === 'file') {
      if (!parsed.data.attachment) {
        res.status(400).json({ error: 'Please choose a file to send.' });
        return;
      }
      const cleanName = sanitizeFileName(parsed.data.attachment.fileName);
      const ext = getFileExtension(cleanName);
      if (!cleanName || !ext || !ALLOWED_FILE_EXTENSIONS.has(ext)) {
        res.status(400).json({
          error: 'Unsupported file type. Allowed: images, PDF, TXT, MD, CSV, audio, Office docs, or ZIP.',
        });
        return;
      }
      safeAttachment = {
        fileName: cleanName,
        fileSize: parsed.data.attachment.fileSize,
        mimeType: parsed.data.attachment.mimeType,
      };
    }

    const user = await resolveUser(req);
    const result = await logMeaningfulCheckin({
      userId: user.id,
      connectionId: parsed.data.connectionId,
      activityType: parsed.data.activityType,
      note: parsed.data.note,
      attachment: safeAttachment,
    });
    if (!result) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/reminders/:connectionId/snooze', async (req: AuthRequest, res) => {
  try {
    const connectionId = parsePositiveId(String(req.params.connectionId));
    if (!connectionId) {
      res.status(400).json({ error: 'Invalid connection ID' });
      return;
    }
    const days = Math.min(14, Math.max(1, Number(req.body?.days) || 3));
    const user = await resolveUser(req);
    const updated = await snoozeReminder(user.id, connectionId, days);
    if (!updated) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    res.json({ ok: true, snoozedUntil: updated.reminderSnoozedUntil });
  } catch (error) {
    handleError(res, error);
  }
});

// Gifts & Delivery
const sceneObjectSchema = z.object({
  instanceId: z.string().min(1).max(80),
  modelType: z.enum(ALL_MODEL_TYPES),
  position: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
  rotation: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
  scale: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  shapeStyle: z.enum(['classic', 'rounded', 'tall', 'wide', 'faceted']).optional(),
});

const boundsSchema = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
  depth: z.number().positive(),
  centerX: z.number().finite(),
  centerY: z.number().finite(),
  centerZ: z.number().finite(),
  padding: z.number().nonnegative(),
  baseShape: z.enum(['round', 'rectangle', 'square', 'triangle', 'hexagon']).optional(),
  baseSize: z.number().min(0.6).max(1.8).optional(),
  baseColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  baseTopColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  snowSeed: z.number().int().min(0).max(999999).optional(),
  snowDepth: z.number().min(0).max(1.6).optional(),
  direction: z.enum(['sent', 'received']).optional(),
  senderName: z.string().trim().max(60).optional(),
  customReason: z.string().trim().max(120).optional(),
  season: z.enum(['Holidays', 'Winter', 'Spring', 'Summer', 'Autumn', 'Year-Round']).optional(),
  year: z.number().int().min(2000).max(2100).optional(),
});

const assetMetaSchema = z.object({
  storageProvider: z.string().max(40).optional(),
  bucket: z.string().max(100).optional(),
  objectKey: z.string().max(240).optional(),
  fileName: z.string().max(120).optional(),
  mimeType: z.string().max(100).optional(),
  fileSize: z.number().int().nonnegative().optional(),
});

const giftCreateSchema = z.object({
  connectionId: z.coerce.number().int().positive().nullable().optional(),
  occasionId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1, 'Gift title is required').max(80),
  message: z.string().trim().max(500).default(''),
  wrappingColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#c6a0f6'),
  ribbonColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#f5a97f'),
  paddingLevel: z.enum(['snug', 'cozy', 'generous']).default('cozy'),
  sceneJson: z.array(sceneObjectSchema).max(60),
  boundsJson: boundsSchema.nullable().optional(),
  assetMetaJson: z.array(assetMetaSchema).max(20).nullable().optional(),
  visibility: z.enum(['private', 'recipient', 'shared']).optional(),
  status: z
    .enum(['draft', 'wrapped', 'sent', 'delivered', 'opened', 'archived', 'unwrapped_preview'])
    .default('wrapped'),
});

apiRouter.get('/gifts', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listGifts(user.id);
    res.json({ gifts: items });
  } catch (error) {
    handleError(res, error);
  }
});

// Keep /gifts/received BEFORE /gifts/:id
apiRouter.get('/gifts/received', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listReceivedGifts(user.id);
    res.json({ gifts: items });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/gifts/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gift ID' });
      return;
    }
    const user = await resolveUser(req);
    const gift = await getGiftById(user.id, id);
    if (!gift) {
      res.status(404).json({ error: 'Gift not found' });
      return;
    }
    res.json({ gift });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/gifts', async (req: AuthRequest, res) => {
  try {
    const parsed = giftCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid gift payload' });
      return;
    }
    const user = await resolveUser(req);
    const result = await createGift(user.id, {
      connectionId: parsed.data.connectionId ?? null,
      occasionId: parsed.data.occasionId ?? null,
      title: parsed.data.title,
      message: parsed.data.message,
      wrappingColor: parsed.data.wrappingColor,
      ribbonColor: parsed.data.ribbonColor,
      paddingLevel: parsed.data.paddingLevel,
      sceneJson: parsed.data.sceneJson,
      boundsJson: parsed.data.boundsJson ?? null,
      assetMetaJson: parsed.data.assetMetaJson ?? null,
      visibility: parsed.data.visibility,
      status: parsed.data.status,
    });
    if ('error' in result) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.put('/gifts/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gift ID' });
      return;
    }
    const parsed = giftCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid gift payload' });
      return;
    }
    const user = await resolveUser(req);
    const updated = await updateGift(user.id, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Gift not found' });
      return;
    }
    res.json({ gift: updated });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/gifts/:id/send', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gift ID' });
      return;
    }
    const parsed = z
      .object({
        recipientUserId: z.coerce.number().int().positive().nullable().optional(),
        connectionId: z.coerce.number().int().positive().nullable().optional(),
        recipientEmail: z.string().trim().email().max(160).nullable().optional(),
        recipientUsername: z.string().trim().min(1).max(40).nullable().optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid recipient selection' });
      return;
    }
    const user = await resolveUser(req);
    const result = await sendGiftToRecipient(user.id, id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    await logAuditEvent({
      actorUserId: user.id,
      action: 'gift.send',
      entityType: 'gift',
      entityId: id,
      metadata: {
        recipientUserId: parsed.data.recipientUserId ?? null,
        connectionId: parsed.data.connectionId ?? null,
      },
      ...extractRequestMeta(req),
    });
    res.json({ gift: result.gift });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/gifts/:id/open', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gift ID' });
      return;
    }
    const user = await resolveUser(req);
    const result = await markGiftOpened(user.id, id);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ gift: result.gift });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.patch('/gifts/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gift ID' });
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['draft', 'wrapped', 'sent', 'delivered', 'opened', 'archived']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid gift status' });
      return;
    }
    const user = await resolveUser(req);
    const updated = await updateGiftStatus(user.id, id, parsed.data.status);
    if (!updated) {
      res.status(404).json({ error: 'Gift not found' });
      return;
    }
    res.json({ gift: updated });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/gifts/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gift ID' });
      return;
    }
    const user = await resolveUser(req);
    const deleted = await deleteGift(user.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Gift not found' });
      return;
    }
    await logAuditEvent({
      actorUserId: user.id,
      action: 'gift.delete',
      entityType: 'gift',
      entityId: id,
      ...extractRequestMeta(req),
    });
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

// Notifications & Device Tokens (FCM)
apiRouter.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const unreadOnly = req.query.unreadOnly === 'true';
    const limit = Number(req.query.limit) || 30;
    const data = await listNotificationsForUser(user.id, { unreadOnly, limit });
    res.json(data);
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.patch('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid notification ID' });
      return;
    }
    const user = await resolveUser(req);
    const updated = await markNotificationRead(user.id, id);
    if (!updated) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    res.json({ notification: updated });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const updatedCount = await markAllNotificationsRead(user.id);
    res.json({ ok: true, updatedCount });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/notifications/preferences', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const preferences = await getNotificationPreferences(user.id);
    res.json({ preferences });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.patch('/notifications/preferences', async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        birthdayEnabled: z.boolean().optional(),
        birthdayIntervalsJson: z.array(z.number().int().min(0).max(30)).max(10).optional(),
        festivalEnabled: z.boolean().optional(),
        festivalIntervalsJson: z.array(z.number().int().min(0).max(30)).max(10).optional(),
        giftEnabled: z.boolean().optional(),
        connectionEnabled: z.boolean().optional(),
        importantDateEnabled: z.boolean().optional(),
        checkinEnabled: z.boolean().optional(),
        pushEnabled: z.boolean().optional(),
        inAppEnabled: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid notification preferences' });
      return;
    }
    const user = await resolveUser(req);
    const preferences = await updateNotificationPreferences(user.id, parsed.data);
    res.json({ preferences });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.get('/device-tokens', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const tokens = await listDeviceTokensForUser(user.id);
    res.json({ tokens, fcmConfigured: isFcmConfigured() });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.post('/device-tokens', async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        token: z.string().trim().min(20, 'Invalid FCM device token').max(512),
        platform: z.enum(['web', 'android', 'ios']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid device token' });
      return;
    }
    const user = await resolveUser(req);
    const meta = extractRequestMeta(req);
    const saved = await registerDeviceToken(user.id, {
      token: parsed.data.token,
      platform: parsed.data.platform,
      userAgent: meta.userAgent,
    });
    res.status(201).json({ deviceToken: saved, fcmConfigured: isFcmConfigured() });
  } catch (error) {
    handleError(res, error);
  }
});

apiRouter.delete('/device-tokens', async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ token: z.string().trim().min(1).max(512) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Device token is required' });
      return;
    }
    const user = await resolveUser(req);
    const revoked = await revokeDeviceToken(user.id, parsed.data.token);
    res.json({ ok: revoked });
  } catch (error) {
    handleError(res, error);
  }
});

// Scheduler Status & Safe Manual Triggers

apiRouter.get('/jobs/status', (_req: AuthRequest, res) => {
  res.json({ scheduler: getSchedulerStatus() });
});

// Job triggering is handled by the secret-protected /api/cron/:job endpoint (see cron.ts).

export { apiRouter };
