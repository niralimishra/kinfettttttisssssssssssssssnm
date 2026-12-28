import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { DatabaseUnavailableError } from '../db/index.ts';
import { apiRouter } from './routes.ts';
import { cronRouter } from './cron.ts';

function buildCorsOriginValidator(isProd: boolean) {
  const configured = (process.env['ALLOWED_ORIGINS'] ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const allowed = new Set(configured);
  if (!isProd) {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
  }

  return (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow same-origin requests and server-to-server tools without an Origin header
    if (!origin) {
      callback(null, true);
      return;
    }
    const normalized = origin.replace(/\/$/, '');
    if (allowed.has(normalized)) {
      callback(null, true);
      return;
    }
    callback(null, false);
  };
}

export function createApp() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  // Respect reverse proxy headers (HTTPS detection, client IP for rate limiting)
  app.set('trust proxy', 1);

  // Security headers (disable frameguard/COOP so AI Studio's preview iframe and auth popups work cleanly)
  app.use(
    helmet({
      contentSecurityPolicy: isProd ? undefined : false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false,
    }),
  );

  app.use(
    cors({
      origin: buildCorsOriginValidator(isProd),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'X-Connection-Id',
        'X-File-Name',
        'X-File-Type',
        'X-Note',
      ],
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // Baseline API rate limiting (auth endpoints apply stricter per-route limits)
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down briefly.' },
  });
  app.use('/api', apiLimiter);

  // Cron endpoints (secret-protected, no user session) must precede the authenticated router
  app.use('/api', cronRouter);

  // Domain API routes
  app.use('/api', apiRouter);

  // Clean JSON error handler for malformed JSON or DB unavailability
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof DatabaseUnavailableError) {
      res.status(503).json({ error: err.message });
      return;
    }
    if (err && typeof err === 'object' && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'That file or request is too large (files must be 4 MB or smaller).' });
      return;
    }
    if (
      err &&
      typeof err === 'object' &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.parse.failed'
    ) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      console.error('[NavPal server] Unhandled API error:', err);
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    next(err);
  });

  return app;
}
