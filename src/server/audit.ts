import { db, isDbConfigured } from '../db/index.ts';
import { auditLogs, loginHistory } from '../db/schema.ts';

export interface AuditEventInput {
  actorUserId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

export interface LoginHistoryInput {
  userId?: number | null;
  identifier: string;
  authMethod?: string;
  status: 'success' | 'failed' | 'logout';
  ipAddress?: string | null;
  userAgent?: string | null;
  failureReason?: string | null;
}

const devAuditLogs: Array<AuditEventInput & { id: number; createdAt: Date }> = [];
const devLoginHistory: Array<LoginHistoryInput & { id: number; createdAt: Date }> = [];
let nextDevAuditId = 1;
let nextDevLoginId = 1;

function truncate(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  return value.length > max ? value.slice(0, max) : value;
}

/**
 * Extracts client IP and user-agent safely from an Express-like request object.
 */
export function extractRequestMeta(req: {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
}): { ipAddress: string | null; userAgent: string | null } {
  const uaHeader = req.headers?.['user-agent'];
  const userAgent = Array.isArray(uaHeader) ? uaHeader[0] : uaHeader;
  return {
    ipAddress: truncate(req.ip ?? null, 128),
    userAgent: truncate(userAgent ?? null, 400),
  };
}

/**
 * Records a security/domain audit event. Never throws so business actions remain resilient.
 */
export async function logAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    if (!isDbConfigured) {
      devAuditLogs.unshift({
        ...input,
        id: nextDevAuditId++,
        createdAt: new Date(),
      });
      if (devAuditLogs.length > 200) devAuditLogs.length = 200;
      return;
    }

    await db.insert(auditLogs).values({
      actorUserId: input.actorUserId ?? null,
      action: input.action.slice(0, 120),
      entityType: input.entityType.slice(0, 80),
      entityId: input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
      ipAddress: truncate(input.ipAddress, 128),
      userAgent: truncate(input.userAgent, 400),
      metadataJson: input.metadata ?? null,
    });
  } catch (err) {
    console.error('[NavPal audit] Failed to write audit log:', err);
  }
}

/**
 * Records an authentication attempt or logout event. Never throws.
 */
export async function recordLoginHistory(input: LoginHistoryInput): Promise<void> {
  try {
    if (!isDbConfigured) {
      devLoginHistory.unshift({
        ...input,
        id: nextDevLoginId++,
        createdAt: new Date(),
      });
      if (devLoginHistory.length > 200) devLoginHistory.length = 200;
      return;
    }

    await db.insert(loginHistory).values({
      userId: input.userId ?? null,
      identifier: input.identifier.slice(0, 160),
      authMethod: (input.authMethod ?? 'password').slice(0, 40),
      status: input.status,
      ipAddress: truncate(input.ipAddress, 128),
      userAgent: truncate(input.userAgent, 400),
      failureReason: truncate(input.failureReason, 240),
    });
  } catch (err) {
    console.error('[NavPal audit] Failed to write login history:', err);
  }
}

/**
 * Returns dev-only login history records for a user when PostgreSQL is unset in dev.
 */
export function getDevLoginHistory(userId: number, limit = 25) {
  return devLoginHistory
    .filter((entry) => entry.userId === userId)
    .slice(0, limit)
    .map((entry) => ({
      id: entry.id,
      userId: entry.userId ?? null,
      identifier: entry.identifier,
      authMethod: entry.authMethod ?? 'password',
      status: entry.status,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
      failureReason: entry.failureReason ?? null,
      createdAt: entry.createdAt,
    }));
}
