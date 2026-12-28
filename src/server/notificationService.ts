import { and, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { assertDbForWrite, db, isDbConfigured } from '../db/index.ts';
import { deviceTokens, notificationPreferences, notifications } from '../db/schema.ts';
import { sendFcmMulticast } from './fcm.ts';

export type NotificationType =
  | 'birthday'
  | 'festival'
  | 'gift_received'
  | 'gift_opened'
  | 'connection_request'
  | 'connection_accepted'
  | 'important_date'
  | 'checkin';

export interface NotificationPreferenceData {
  birthdayEnabled: boolean;
  birthdayIntervalsJson: number[];
  festivalEnabled: boolean;
  festivalIntervalsJson: number[];
  giftEnabled: boolean;
  connectionEnabled: boolean;
  importantDateEnabled: boolean;
  checkinEnabled: boolean;
  pushEnabled: boolean;
  inAppEnabled: boolean;
}

const DEFAULT_PREFERENCES: NotificationPreferenceData = {
  birthdayEnabled: true,
  birthdayIntervalsJson: [7, 3, 1, 0],
  festivalEnabled: true,
  festivalIntervalsJson: [7, 3, 1, 0],
  giftEnabled: true,
  connectionEnabled: true,
  importantDateEnabled: true,
  checkinEnabled: true,
  pushEnabled: true,
  inAppEnabled: true,
};

interface DevNotificationRow {
  id: number;
  recipientUserId: number;
  senderUserId: number | null;
  type: string;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  idempotencyKey: string;
  scheduledFor: Date;
  sentAt: Date | null;
  readAt: Date | null;
  deliveryStatus: string;
  retryCount: number;
  lastError: string | null;
  metadataJson: Record<string, unknown> | null;
  createdAt: Date;
}

interface DevDeviceTokenRow {
  id: number;
  userId: number;
  token: string;
  platform: string;
  userAgent: string | null;
  isActive: boolean;
  lastSeenAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

const devNotifications: DevNotificationRow[] = [];
const devNotificationPrefs = new Map<number, NotificationPreferenceData>();
const devDeviceTokens: DevDeviceTokenRow[] = [];
let nextDevNotifId = 1;
let nextDevTokenId = 1;

function isTypeEnabled(prefs: NotificationPreferenceData, type: NotificationType): boolean {
  switch (type) {
    case 'birthday':
      return prefs.birthdayEnabled;
    case 'festival':
      return prefs.festivalEnabled;
    case 'gift_received':
    case 'gift_opened':
      return prefs.giftEnabled;
    case 'connection_request':
    case 'connection_accepted':
      return prefs.connectionEnabled;
    case 'important_date':
      return prefs.importantDateEnabled;
    case 'checkin':
      return prefs.checkinEnabled;
    default:
      return true;
  }
}

export async function getNotificationPreferences(userId: number): Promise<NotificationPreferenceData> {
  assertDbForWrite();
  if (!isDbConfigured) {
    return devNotificationPrefs.get(userId) ?? { ...DEFAULT_PREFERENCES };
  }

  const rows = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId))
    .limit(1);

  if (!rows[0]) return { ...DEFAULT_PREFERENCES };
  return {
    birthdayEnabled: rows[0].birthdayEnabled,
    birthdayIntervalsJson: rows[0].birthdayIntervalsJson,
    festivalEnabled: rows[0].festivalEnabled,
    festivalIntervalsJson: rows[0].festivalIntervalsJson,
    giftEnabled: rows[0].giftEnabled,
    connectionEnabled: rows[0].connectionEnabled,
    importantDateEnabled: rows[0].importantDateEnabled,
    checkinEnabled: rows[0].checkinEnabled,
    pushEnabled: rows[0].pushEnabled,
    inAppEnabled: rows[0].inAppEnabled,
  };
}

export async function updateNotificationPreferences(
  userId: number,
  patch: Partial<NotificationPreferenceData>,
): Promise<NotificationPreferenceData> {
  assertDbForWrite();
  const current = await getNotificationPreferences(userId);
  const merged: NotificationPreferenceData = {
    ...current,
    ...patch,
    birthdayIntervalsJson: patch.birthdayIntervalsJson
      ? Array.from(new Set(patch.birthdayIntervalsJson)).sort((a, b) => b - a)
      : current.birthdayIntervalsJson,
    festivalIntervalsJson: patch.festivalIntervalsJson
      ? Array.from(new Set(patch.festivalIntervalsJson)).sort((a, b) => b - a)
      : current.festivalIntervalsJson,
  };

  if (!isDbConfigured) {
    devNotificationPrefs.set(userId, merged);
    return merged;
  }

  await db
    .insert(notificationPreferences)
    .values({
      userId,
      ...merged,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: {
        ...merged,
        updatedAt: new Date(),
      },
    });

  return merged;
}

export async function registerDeviceToken(
  userId: number,
  input: { token: string; platform?: 'web' | 'android' | 'ios'; userAgent?: string | null },
) {
  assertDbForWrite();
  const trimmed = input.token.trim();
  const now = new Date();
  const platform = input.platform ?? 'web';

  if (!isDbConfigured) {
    const existing = devDeviceTokens.find((t) => t.token === trimmed);
    if (existing) {
      existing.userId = userId;
      existing.platform = platform;
      existing.userAgent = input.userAgent ?? existing.userAgent;
      existing.isActive = true;
      existing.revokedAt = null;
      existing.lastSeenAt = now;
      return { id: existing.id, platform: existing.platform, isActive: existing.isActive, lastSeenAt: existing.lastSeenAt };
    }
    const created: DevDeviceTokenRow = {
      id: nextDevTokenId++,
      userId,
      token: trimmed,
      platform,
      userAgent: input.userAgent ?? null,
      isActive: true,
      lastSeenAt: now,
      revokedAt: null,
      createdAt: now,
    };
    devDeviceTokens.push(created);
    return { id: created.id, platform: created.platform, isActive: created.isActive, lastSeenAt: created.lastSeenAt };
  }

  const [saved] = await db
    .insert(deviceTokens)
    .values({
      userId,
      token: trimmed,
      platform,
      userAgent: input.userAgent ?? null,
      isActive: true,
      lastSeenAt: now,
      revokedAt: null,
    })
    .onConflictDoUpdate({
      target: deviceTokens.token,
      set: {
        userId,
        platform,
        userAgent: input.userAgent ?? null,
        isActive: true,
        lastSeenAt: now,
        revokedAt: null,
      },
    })
    .returning({
      id: deviceTokens.id,
      platform: deviceTokens.platform,
      isActive: deviceTokens.isActive,
      lastSeenAt: deviceTokens.lastSeenAt,
    });

  return saved;
}

export async function revokeDeviceToken(userId: number, token: string): Promise<boolean> {
  assertDbForWrite();
  const trimmed = token.trim();
  const now = new Date();

  if (!isDbConfigured) {
    const entry = devDeviceTokens.find((t) => t.userId === userId && t.token === trimmed);
    if (!entry) return false;
    entry.isActive = false;
    entry.revokedAt = now;
    return true;
  }

  const [updated] = await db
    .update(deviceTokens)
    .set({ isActive: false, revokedAt: now })
    .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.token, trimmed)))
    .returning({ id: deviceTokens.id });

  return Boolean(updated);
}

export async function listDeviceTokensForUser(userId: number) {
  assertDbForWrite();
  if (!isDbConfigured) {
    return devDeviceTokens
      .filter((t) => t.userId === userId && t.isActive)
      .map((t) => ({
        id: t.id,
        platform: t.platform,
        isActive: t.isActive,
        lastSeenAt: t.lastSeenAt,
        createdAt: t.createdAt,
        // Never expose full push tokens in list responses
        tokenPreview: `${t.token.slice(0, 8)}...${t.token.slice(-4)}`,
      }));
  }

  const rows = await db
    .select({
      id: deviceTokens.id,
      token: deviceTokens.token,
      platform: deviceTokens.platform,
      isActive: deviceTokens.isActive,
      lastSeenAt: deviceTokens.lastSeenAt,
      createdAt: deviceTokens.createdAt,
    })
    .from(deviceTokens)
    .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.isActive, true)))
    .orderBy(desc(deviceTokens.lastSeenAt));

  return rows.map((row) => ({
    id: row.id,
    platform: row.platform,
    isActive: row.isActive,
    lastSeenAt: row.lastSeenAt,
    createdAt: row.createdAt,
    tokenPreview: row.token.length > 12 ? `${row.token.slice(0, 8)}...${row.token.slice(-4)}` : '****',
  }));
}

async function getRawActiveTokens(userId: number): Promise<string[]> {
  if (!isDbConfigured) {
    return devDeviceTokens.filter((t) => t.userId === userId && t.isActive).map((t) => t.token);
  }
  const rows = await db
    .select({ token: deviceTokens.token })
    .from(deviceTokens)
    .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.isActive, true)));
  return rows.map((r) => r.token);
}

async function deactivateInvalidTokens(tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  const now = new Date();
  if (!isDbConfigured) {
    for (const entry of devDeviceTokens) {
      if (tokens.includes(entry.token)) {
        entry.isActive = false;
        entry.revokedAt = now;
      }
    }
    return;
  }
  await db
    .update(deviceTokens)
    .set({ isActive: false, revokedAt: now })
    .where(inArray(deviceTokens.token, tokens));
}

export interface CreateNotificationInput {
  recipientUserId: number;
  senderUserId?: number | null;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | number | null;
  idempotencyKey: string;
  scheduledFor?: Date;
  metadata?: Record<string, unknown>;
  attemptPush?: boolean;
}

/**
 * Persists an idempotent notification and optionally dispatches FCM push.
 * Returns null if skipped due to duplicate idempotencyKey or disabled preference.
 */
export async function createNotification(input: CreateNotificationInput) {
  assertDbForWrite();
  const prefs = await getNotificationPreferences(input.recipientUserId);
  if (!isTypeEnabled(prefs, input.type)) {
    return { skipped: true as const, reason: 'preference_disabled' as const };
  }

  const shouldPush = (input.attemptPush ?? true) && prefs.pushEnabled;
  const now = new Date();

  let row: DevNotificationRow | null = null;

  if (!isDbConfigured) {
    if (devNotifications.some((n) => n.idempotencyKey === input.idempotencyKey)) {
      return { skipped: true as const, reason: 'duplicate' as const };
    }
    row = {
      id: nextDevNotifId++,
      recipientUserId: input.recipientUserId,
      senderUserId: input.senderUserId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId !== undefined && input.relatedEntityId !== null ? String(input.relatedEntityId) : null,
      idempotencyKey: input.idempotencyKey,
      scheduledFor: input.scheduledFor ?? now,
      sentAt: null,
      readAt: null,
      deliveryStatus: 'pending',
      retryCount: 0,
      lastError: null,
      metadataJson: input.metadata ?? null,
      createdAt: now,
    };
    devNotifications.unshift(row);
  } else {
    const inserted = await db
      .insert(notifications)
      .values({
        recipientUserId: input.recipientUserId,
        senderUserId: input.senderUserId ?? null,
        type: input.type,
        title: input.title,
        message: input.message,
        relatedEntityType: input.relatedEntityType ?? null,
        relatedEntityId: input.relatedEntityId !== undefined && input.relatedEntityId !== null ? String(input.relatedEntityId) : null,
        idempotencyKey: input.idempotencyKey,
        scheduledFor: input.scheduledFor ?? now,
        deliveryStatus: 'pending',
        retryCount: 0,
        metadataJson: input.metadata ?? null,
      })
      .onConflictDoNothing({ target: notifications.idempotencyKey })
      .returning();

    if (inserted.length === 0) {
      return { skipped: true as const, reason: 'duplicate' as const };
    }
    row = inserted[0];
  }

  let deliveryStatus = 'in_app_only';
  let sentAt: Date | null = null;
  let lastError: string | null = null;

  if (shouldPush) {
    const tokens = await getRawActiveTokens(input.recipientUserId);
    const pushResult = await sendFcmMulticast(tokens, {
      title: input.title,
      body: input.message,
      data: {
        type: input.type,
        notificationId: String(row.id),
        relatedEntityType: input.relatedEntityType ?? '',
        relatedEntityId: input.relatedEntityId ? String(input.relatedEntityId) : '',
      },
    });

    if (pushResult.invalidTokens.length > 0) {
      await deactivateInvalidTokens(pushResult.invalidTokens);
    }

    if (pushResult.status === 'sent') {
      deliveryStatus = 'sent';
      sentAt = new Date();
    } else if (pushResult.status === 'failed') {
      deliveryStatus = 'failed';
      lastError = pushResult.errorMessage ?? 'Push dispatch failed';
    } else {
      deliveryStatus = 'in_app_only';
      lastError = pushResult.errorMessage ?? null;
    }
  }

  if (!isDbConfigured) {
    row.deliveryStatus = deliveryStatus;
    row.sentAt = sentAt;
    row.lastError = lastError;
    return { skipped: false as const, notification: { ...row } };
  }

  const [updated] = await db
    .update(notifications)
    .set({ deliveryStatus, sentAt, lastError })
    .where(eq(notifications.id, row.id))
    .returning();

  return { skipped: false as const, notification: updated };
}

export async function listNotificationsForUser(
  userId: number,
  options: { unreadOnly?: boolean; limit?: number } = {},
) {
  assertDbForWrite();
  const limit = Math.min(100, Math.max(1, options.limit ?? 30));

  if (!isDbConfigured) {
    const items = devNotifications
      .filter((n) => n.recipientUserId === userId && (!options.unreadOnly || !n.readAt))
      .slice(0, limit);
    const unreadCount = devNotifications.filter((n) => n.recipientUserId === userId && !n.readAt).length;
    return { notifications: items, unreadCount };
  }

  const conditions = [eq(notifications.recipientUserId, userId)];
  if (options.unreadOnly) {
    conditions.push(isNull(notifications.readAt));
  }

  const items = await db
    .select()
    .from(notifications)
    .where(and(...conditions))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);

  const [unreadRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.recipientUserId, userId), isNull(notifications.readAt)));

  return {
    notifications: items,
    unreadCount: unreadRow?.count ?? 0,
  };
}

export async function markNotificationRead(userId: number, notificationId: number) {
  assertDbForWrite();
  const now = new Date();

  if (!isDbConfigured) {
    const entry = devNotifications.find((n) => n.id === notificationId && n.recipientUserId === userId);
    if (!entry) return null;
    if (!entry.readAt) entry.readAt = now;
    return { ...entry };
  }

  const [updated] = await db
    .update(notifications)
    .set({ readAt: now })
    .where(and(eq(notifications.id, notificationId), eq(notifications.recipientUserId, userId)))
    .returning();

  return updated ?? null;
}

export async function markAllNotificationsRead(userId: number): Promise<number> {
  assertDbForWrite();
  const now = new Date();

  if (!isDbConfigured) {
    let count = 0;
    for (const entry of devNotifications) {
      if (entry.recipientUserId === userId && !entry.readAt) {
        entry.readAt = now;
        count++;
      }
    }
    return count;
  }

  const updated = await db
    .update(notifications)
    .set({ readAt: now })
    .where(and(eq(notifications.recipientUserId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });

  return updated.length;
}

/**
 * Retries failed push notifications up to 3 attempts with exponential backoff checks.
 */
export async function retryFailedNotifications(maxRetries = 3): Promise<{
  attempted: number;
  sent: number;
  failed: number;
}> {
  if (!isDbConfigured) {
    return { attempted: 0, sent: 0, failed: 0 };
  }

  const failedRows = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.deliveryStatus, 'failed'), lt(notifications.retryCount, maxRetries)))
    .limit(50);

  let sent = 0;
  let failed = 0;

  for (const row of failedRows) {
    // Exponential backoff guard: wait 2^retryCount * 5 minutes
    const minWaitMs = Math.pow(2, row.retryCount) * 5 * 60 * 1000;
    if (Date.now() - row.createdAt.getTime() < minWaitMs) continue;

    const tokens = await getRawActiveTokens(row.recipientUserId);
    const result = await sendFcmMulticast(tokens, {
      title: row.title,
      body: row.message,
      data: {
        type: row.type,
        notificationId: String(row.id),
      },
    });

    if (result.invalidTokens.length > 0) {
      await deactivateInvalidTokens(result.invalidTokens);
    }

    if (result.status === 'sent') {
      sent++;
      await db
        .update(notifications)
        .set({
          deliveryStatus: 'sent',
          sentAt: new Date(),
          retryCount: row.retryCount + 1,
          lastError: null,
        })
        .where(eq(notifications.id, row.id));
    } else if (result.status === 'no_tokens' || result.status === 'unconfigured') {
      await db
        .update(notifications)
        .set({
          deliveryStatus: 'in_app_only',
          retryCount: row.retryCount + 1,
          lastError: result.errorMessage ?? null,
        })
        .where(eq(notifications.id, row.id));
    } else {
      failed++;
      await db
        .update(notifications)
        .set({
          retryCount: row.retryCount + 1,
          lastError: result.errorMessage ?? 'Retry failed',
        })
        .where(eq(notifications.id, row.id));
    }
  }

  return { attempted: failedRows.length, sent, failed };
}

/**
 * Deletes read notifications older than retentionDays.
 */
export async function pruneOldNotifications(retentionDays?: number): Promise<number> {
  if (!isDbConfigured) return 0;
  const days = Math.max(7, retentionDays ?? (Number(process.env['NOTIFICATION_RETENTION_DAYS']) || 90));
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(notifications)
    .where(and(lt(notifications.createdAt, cutoff), sql`${notifications.readAt} IS NOT NULL`))
    .returning({ id: notifications.id });
  return deleted.length;
}
