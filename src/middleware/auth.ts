import type { Request, Response, NextFunction } from 'express';
import { DatabaseUnavailableError } from '../db/index.ts';
import { getSessionByToken, type SessionRecord } from '../server/authStore.ts';

export const SESSION_COOKIE_NAME = 'navpal_session';
export const REFRESH_COOKIE_NAME = 'navpal_refresh';

export interface AuthRequest extends Request {
  user?: {
    uid: string;
    email: string;
    name?: string;
    authMethod: 'session';
  };
  session?: SessionRecord;
  authSource?: 'bearer' | 'cookie';
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getCookieValue(req: Request, cookieName: string): string | null {
  const parsedCookies = (req as Request & { cookies?: Record<string, string | undefined> }).cookies;
  if (parsedCookies && typeof parsedCookies[cookieName] === 'string') {
    return parsedCookies[cookieName] ?? null;
  }
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === cookieName) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

function getAllowedOrigins(): Set<string> {
  const configured = (process.env['ALLOWED_ORIGINS'] ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const set = new Set(configured);
  if (process.env['NODE_ENV'] !== 'production') {
    set.add('http://localhost:3000');
    set.add('http://127.0.0.1:3000');
  }
  return set;
}

function passesCookieCsrfCheck(req: Request): boolean {
  if (!MUTATION_METHODS.has(req.method.toUpperCase())) return true;
  // Require either same-origin/allowed Origin header or explicit custom header for cookie-based mutations.
  const origin = req.headers.origin?.replace(/\/$/, '');
  const host = req.headers.host;
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (host && originHost === host) return true;
    } catch {
      return false;
    }
    return getAllowedOrigins().has(origin);
  }
  return Boolean(req.headers['x-requested-with']);
}

export function extractRawSessionToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookieToken = getCookieValue(req, SESSION_COOKIE_NAME);
  if (cookieToken) return { token: cookieToken, source: 'cookie' };
  return { token: null, source: null };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { token, source } = extractRawSessionToken(req);
    if (!token || !source) {
      res.status(401).json({ error: 'Unauthorized: Missing session token' });
      return;
    }

    if (source === 'cookie' && !passesCookieCsrfCheck(req)) {
      res.status(403).json({ error: 'Forbidden: Invalid request origin' });
      return;
    }

    // 1. Primary path: verify opaque session token against persistent PostgreSQL user_sessions
    const session = await getSessionByToken(token);
    if (session) {
      if (session.accountStatus !== 'active') {
        res.status(403).json({ error: 'Account is inactive or suspended' });
        return;
      }
      req.session = session;
      req.authSource = source;
      req.user = {
        uid: session.uid,
        email: session.email,
        name: session.displayName,
        authMethod: 'session',
      };
      next();
      return;
    }

    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      res.status(503).json({ error: err.message });
      return;
    }
    console.error('[NavPal auth] Verification error:', err);
    res.status(500).json({ error: 'Authentication verification failed' });
  }
};
