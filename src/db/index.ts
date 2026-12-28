import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const isProdEnv = process.env['NODE_ENV'] === 'production';

// Vercel/Supabase/Neon integrations expose a single connection string; accept it as an alternative to SQL_*.
const connectionUrl =
  process.env['DATABASE_URL'] || process.env['POSTGRES_URL'] || process.env['POSTGRES_URL_NON_POOLING'] || '';

function fromUrl() {
  if (!connectionUrl || process.env['SQL_HOST']) return null;
  try {
    const u = new URL(connectionUrl);
    return {
      host: u.hostname,
      port: u.port ? Number(u.port) : 5432,
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, '') || 'postgres',
    };
  } catch {
    return null;
  }
}
const urlParts = fromUrl();

export const isDbConfigured = Boolean(
  urlParts || (process.env['SQL_HOST'] && process.env['SQL_DB_NAME'] && process.env['SQL_USER']),
);

export class DatabaseUnavailableError extends Error {
  public readonly statusCode = 503;
  constructor(message = 'PostgreSQL database is not configured. Configure SQL_HOST, SQL_DB_NAME, SQL_USER, and SQL_PASSWORD.') {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

/**
 * Fails explicitly in production if PostgreSQL is not configured.
 * Never silently falls back to in-memory data in production.
 */
export function assertDbForWrite(): void {
  if (!isDbConfigured && isProdEnv) {
    throw new DatabaseUnavailableError();
  }
}

export function getPoolConfig() {
  if (!isDbConfigured) return null;
  // Managed Postgres via URL defaults to TLS without CA verification unless SQL_SSL says otherwise.
  const sslMode = process.env['SQL_SSL'] ?? (urlParts ? 'no-verify' : 'false');
  return {
    host: urlParts?.host ?? process.env['SQL_HOST'],
    port: urlParts?.port ?? (process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined),
    user: urlParts?.user ?? process.env['SQL_USER'],
    password: urlParts?.password ?? process.env['SQL_PASSWORD'],
    database: urlParts?.database ?? process.env['SQL_DB_NAME'],
    // Serverless: one connection per instance; put a pooler (e.g. Supabase pooler / PgBouncer) in front.
    max: Number(process.env['SQL_POOL_MAX']) || (process.env['VERCEL'] ? 1 : 10),
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: process.env['VERCEL'] ? 10000 : undefined,
    // 'true' = verify certificate; 'no-verify' = TLS without CA verification (needed for some managed poolers)
    ssl:
      sslMode === 'true'
        ? { rejectUnauthorized: true }
        : sslMode === 'no-verify'
          ? { rejectUnauthorized: false }
          : false,
  };
}

export const createPool = () => {
  const cfg = getPoolConfig();
  if (!cfg) return null;
  if (!global._postgresPool) {
    global._postgresPool = new Pool(cfg);
    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

let db: NodePgDatabase<typeof schema>;
const pool = createPool();

if (pool) {
  db = drizzle(pool, { schema });
} else {
  if (isProdEnv) {
    console.error(
      '[NavPal] FATAL: PostgreSQL environment variables (SQL_HOST, SQL_DB_NAME, SQL_USER) are missing in production. Refusing silent in-memory fallback.',
    );
  } else {
    console.warn(
      '[NavPal] Development mode: PostgreSQL env vars (SQL_HOST, SQL_DB_NAME, SQL_USER) are not set. Configure PostgreSQL for durable persistence.',
    );
  }
  db = new Proxy({} as NodePgDatabase<typeof schema>, {
    get: () => {
      throw new DatabaseUnavailableError();
    },
  });
}

export { db, pool };
