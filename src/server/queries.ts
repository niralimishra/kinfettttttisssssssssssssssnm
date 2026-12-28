import { findUserIdByUsername, findUserIdByVerifiedIdentity } from './identityService.ts';
import { and, desc, eq, getTableColumns, gte, isNull, ne, or, sql } from 'drizzle-orm';
import { assertDbForWrite, db, isDbConfigured } from '../db/index.ts';
import { mockStore } from './mockStore.ts';
import {
  checkins,
  connections,
  giftRecipients,
  gifts,
  occasions,
  users,
  type AssetMetadataJson,
  type GiftBoundsJson,
  type SceneObjectJson,
} from '../db/schema.ts';
import type { ActivityType, ThemeMode } from '../shared/models.ts';
import {
  ACTIVITY_BASE_POINTS,
  DAILY_CHECKIN_POINTS_CAP,
  buildGentleReminders,
  computeNextStreak,
  todayIsoDate,
} from './gamification.ts';
import { createNotification } from './notificationService.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`${context}:`, error);
  throw new Error('Unable to save or load data right now. Please try again shortly.', {
    cause: error,
  });
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  location?: string;
  gender?: string;
  age?: number | null;
  birthday?: string | null;
  bioNote?: string;
}) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.getOrCreateUser(params);
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existing.length > 0) {
      const current = existing[0];
      const updated = await db
        .update(users)
        .set({
          email: params.email || current.email,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning();
      return stripPassword(updated[0]);
    }

    const fallbackName =
      params.displayName?.trim() ||
      (params.email ? params.email.split('@')[0] : 'Friend');

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: fallbackName,
        bioNote: params.bioNote ?? '',
        location: params.location ?? '',
        gender: params.gender ?? '',
        age: params.age ?? null,
        birthday: params.birthday ?? null,
        preferredTheme: 'macchiato',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: params.email, updatedAt: new Date() },
      })
      .returning();

    return stripPassword(inserted[0]);
  } catch (error) {
    wrapDbError('getOrCreateUser failed', error);
  }
}

export async function getUserById(userId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return null;
  try {
    const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return row ? stripPassword(row) : null;
  } catch (error) {
    wrapDbError('getUserById failed', error);
  }
}

function stripPassword<T extends { passwordHash?: string | null; passwordSalt?: string | null }>(row: T) {
  const { passwordHash: _hashOmitted, passwordSalt: _saltOmitted, ...safe } = row;
  return safe;
}

export async function updateUserProfile(
  userId: number,
  data: {
    displayName?: string;
    bioNote?: string;
    avatarHue?: string;
    preferredTheme?: ThemeMode;
    location?: string;
    gender?: string;
    age?: number | null;
    birthday?: string | null;
    email?: string;
    profileImageUrl?: string | null;
    birthdayVisibility?: 'private' | 'connections' | 'public';
    preferredRegion?: 'all' | 'north' | 'east' | 'west' | 'south';
    timezone?: string;
  },
) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.updateUserProfile(userId, data);
  try {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (data.displayName !== undefined) patch.displayName = data.displayName;
    if (data.bioNote !== undefined) patch.bioNote = data.bioNote;
    if (data.avatarHue !== undefined) patch.avatarHue = data.avatarHue;
    if (data.preferredTheme !== undefined) patch.preferredTheme = data.preferredTheme;
    if (data.location !== undefined) patch.location = data.location;
    if (data.gender !== undefined) patch.gender = data.gender;
    if (data.age !== undefined) patch.age = data.age;
    if (data.birthday !== undefined) patch.birthday = data.birthday;
    if (data.email !== undefined) patch.email = data.email.trim().toLowerCase();
    if (data.profileImageUrl !== undefined) patch.profileImageUrl = data.profileImageUrl;
    if (data.birthdayVisibility !== undefined) patch.birthdayVisibility = data.birthdayVisibility;
    if (data.preferredRegion !== undefined) patch.preferredRegion = data.preferredRegion;
    if (data.timezone !== undefined) patch.timezone = data.timezone;

    const updated = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ? stripPassword(updated[0]) : undefined;
  } catch (error) {
    wrapDbError('updateUserProfile failed', error);
  }
}

export async function listOccasions() {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.listOccasions();
  try {
    const rows = await db.select().from(occasions).orderBy(occasions.sortOrder, occasions.id);
    if (rows.length > 0) return rows;
    // Fresh database: seed the default occasions once (idempotent on slug).
    const defaults = (await mockStore.listOccasions()).map(({ id: _id, ...rest }) => rest);
    await db.insert(occasions).values(defaults).onConflictDoNothing({ target: occasions.slug });
    return await db.select().from(occasions).orderBy(occasions.sortOrder, occasions.id);
  } catch (error) {
    wrapDbError('listOccasions failed', error);
  }
}

export async function listConnections(userId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.listConnections(userId);
  try {
    const rows = await db
      .select({ ...getTableColumns(connections), connectedUsername: users.usernameKey })
      .from(connections)
      .leftJoin(users, eq(users.id, connections.connectedUserId))
      .where(eq(connections.userId, userId))
      .orderBy(desc(connections.isFavorite), desc(connections.createdAt));

    const checkinCounts = await db
      .select({
        connectionId: checkins.connectionId,
        count: sql<number>`count(*)::int`,
      })
      .from(checkins)
      .where(eq(checkins.userId, userId))
      .groupBy(checkins.connectionId);

    const giftCounts = await db
      .select({
        connectionId: gifts.connectionId,
        count: sql<number>`count(*)::int`,
      })
      .from(gifts)
      .where(eq(gifts.userId, userId))
      .groupBy(gifts.connectionId);

    const cMap = new Map(checkinCounts.map((r) => [r.connectionId, r.count]));
    const gMap = new Map(
      giftCounts
        .filter((r) => r.connectionId !== null)
        .map((r) => [r.connectionId as number, r.count]),
    );

    return rows.map((row) => ({
      ...row,
      checkinCount: cMap.get(row.id) ?? 0,
      giftCount: gMap.get(row.id) ?? 0,
    }));
  } catch (error) {
    wrapDbError('listConnections failed', error);
  }
}

export async function getConnectionById(userId: number, connectionId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.getConnectionById(userId, connectionId);
  try {
    const rows = await db
      .select()
      .from(connections)
      .where(and(eq(connections.userId, userId), eq(connections.id, connectionId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('getConnectionById failed', error);
  }
}

export async function createConnection(
  userId: number,
  input: {
    name: string;
    relationship: string;
    avatarColor: string;
    specialDate?: string | null;
    specialLabel?: string | null;
    checkinCadenceDays: number;
    notes: string;
    email?: string | null;
    phone?: string | null;
    connectedUserId?: number | null;
  },
) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.createConnection(userId, input);
  try {
    const [created] = await db
      .insert(connections)
      .values({
        userId,
        name: input.name,
        relationship: input.relationship,
        avatarColor: input.avatarColor,
        specialDate: input.specialDate || null,
        specialLabel: input.specialLabel || null,
        checkinCadenceDays: input.checkinCadenceDays,
        notes: input.notes,
        email: input.email ? input.email.trim().toLowerCase() : null,
        phone: input.phone ? input.phone.trim() : null,
        ...(input.connectedUserId
          ? { connectedUserId: input.connectedUserId, isRegisteredUser: true, status: 'accepted', acceptedAt: new Date() }
          : {}),
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('createConnection failed', error);
  }
}

export async function updateConnection(
  userId: number,
  connectionId: number,
  input: Partial<{
    name: string;
    relationship: string;
    avatarColor: string;
    specialDate: string | null;
    specialLabel: string | null;
    checkinCadenceDays: number;
    notes: string;
    email: string | null;
    phone: string | null;
    connectedUserId: number;
  }>,
) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.updateConnection(userId, connectionId, input);
  try {
    const patch: Record<string, unknown> & typeof input = { ...input };
    if (input.connectedUserId) {
      patch.isRegisteredUser = true;
      patch.status = 'accepted';
      patch.acceptedAt = new Date();
    }
    if (typeof patch.email === 'string') patch.email = patch.email.trim().toLowerCase() || null;
    if (typeof patch.phone === 'string') patch.phone = patch.phone.trim() || null;
    const [updated] = await db
      .update(connections)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(connections.userId, userId), eq(connections.id, connectionId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    wrapDbError('updateConnection failed', error);
  }
}

export async function deleteConnection(userId: number, connectionId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.deleteConnection(userId, connectionId);
  try {
    const [deleted] = await db
      .delete(connections)
      .where(and(eq(connections.userId, userId), eq(connections.id, connectionId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    wrapDbError('deleteConnection failed', error);
  }
}

export async function snoozeReminder(userId: number, connectionId: number, days = 3) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.snoozeReminder(userId, connectionId, days);
  try {
    const snoozeUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const [updated] = await db
      .update(connections)
      .set({ reminderSnoozedUntil: snoozeUntil })
      .where(and(eq(connections.userId, userId), eq(connections.id, connectionId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    wrapDbError('snoozeReminder failed', error);
  }
}

export async function logMeaningfulCheckin(params: {
  userId: number;
  connectionId: number;
  activityType: ActivityType;
  note: string;
  attachment?: {
    fileName: string;
    fileSize: number;
    mimeType: string;
  };
}) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.logMeaningfulCheckin(params);
  try {
    const conn = await getConnectionById(params.userId, params.connectionId);
    if (!conn) return null;

    const today = todayIsoDate();

    // Anti-farming: at most 1 rewarded check-in per connection per day, plus daily cap
    const existingForPersonToday = await db
      .select({ id: checkins.id, pointsAwarded: checkins.pointsAwarded })
      .from(checkins)
      .where(
        and(
          eq(checkins.userId, params.userId),
          eq(checkins.connectionId, params.connectionId),
          eq(checkins.checkinDate, today),
        ),
      );

    const todayAllRows = await db
      .select({ total: sql<number>`coalesce(sum(${checkins.pointsAwarded}), 0)::int` })
      .from(checkins)
      .where(and(eq(checkins.userId, params.userId), eq(checkins.checkinDate, today)));

    const alreadyAwardedTodayForPerson = existingForPersonToday.some(
      (r) => r.pointsAwarded > 0,
    );
    const totalEarnedToday = todayAllRows[0]?.total ?? 0;

    let pointsAwarded = 0;
    let pointNote = '';

    if (alreadyAwardedTodayForPerson) {
      pointNote = `Logged with love. Warmth points for ${conn.name} were already counted today.`;
    } else if (totalEarnedToday >= DAILY_CHECKIN_POINTS_CAP) {
      pointNote = 'Logged with love. Daily warmth point cap reached to keep focus on real connection.';
    } else {
      const base = ACTIVITY_BASE_POINTS[params.activityType] ?? 10;
      pointsAwarded = Math.min(base, DAILY_CHECKIN_POINTS_CAP - totalEarnedToday);
      pointNote = `+${pointsAwarded} warmth points added.`;
    }

    let finalNote = params.note;
    if (params.activityType === 'file' && params.attachment) {
      const sizeKb = params.attachment.fileSize / 1024;
      const sizeLabel =
        sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`;
      finalNote = params.note
        ? `Sent file: ${params.attachment.fileName} (${sizeLabel}) — ${params.note}`
        : `Sent file: ${params.attachment.fileName} (${sizeLabel})`;
    }

    const [createdCheckin] = await db
      .insert(checkins)
      .values({
        userId: params.userId,
        connectionId: params.connectionId,
        activityType: params.activityType,
        note: finalNote,
        pointsAwarded,
        checkinDate: today,
      })
      .returning();

    // Update connection last check-in and clear any snooze
    await db
      .update(connections)
      .set({
        lastCheckinAt: new Date(),
        reminderSnoozedUntil: null,
      })
      .where(eq(connections.id, conn.id));

    // Update user warmth points & forgiving streak
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.id, params.userId))
      .limit(1);

    const nextStreak = computeNextStreak({
      currentStreak: userRow.currentStreak,
      longestStreak: userRow.longestStreak,
      graceDaysUsed: userRow.graceDaysUsed,
      lastMeaningfulDate: userRow.lastMeaningfulDate,
      activityDate: today,
    });

    const [updatedUser] = await db
      .update(users)
      .set({
        warmthPoints: userRow.warmthPoints + pointsAwarded,
        currentStreak: nextStreak.currentStreak,
        longestStreak: nextStreak.longestStreak,
        graceDaysUsed: nextStreak.graceDaysUsed,
        lastMeaningfulDate: nextStreak.lastMeaningfulDate,
        updatedAt: new Date(),
      })
      .where(eq(users.id, params.userId))
      .returning();

    return {
      checkin: {
        ...createdCheckin,
        connectionName: conn.name,
      },
      profile: stripPassword(updatedUser),
      feedback: pointNote,
    };
  } catch (error) {
    wrapDbError('logMeaningfulCheckin failed', error);
  }
}

export async function listCheckinsForConnection(userId: number, connectionId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.listCheckinsForConnection(userId, connectionId);
  try {
    return await db
      .select()
      .from(checkins)
      .where(and(eq(checkins.userId, userId), eq(checkins.connectionId, connectionId)))
      .orderBy(desc(checkins.createdAt))
      .limit(30);
  } catch (error) {
    wrapDbError('listCheckinsForConnection failed', error);
  }
}

export async function listGifts(userId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.listGifts(userId);
  try {
    const rows = await db
      .select({
        id: gifts.id,
        connectionId: gifts.connectionId,
        connectionName: connections.name,
        occasionId: gifts.occasionId,
        occasionName: occasions.name,
        title: gifts.title,
        message: gifts.message,
        wrappingColor: gifts.wrappingColor,
        ribbonColor: gifts.ribbonColor,
        paddingLevel: gifts.paddingLevel,
        sceneJson: gifts.sceneJson,
        boundsJson: gifts.boundsJson,
        status: gifts.status,
        createdAt: gifts.createdAt,
        updatedAt: gifts.updatedAt,
      })
      .from(gifts)
      .leftJoin(connections, eq(gifts.connectionId, connections.id))
      .leftJoin(occasions, eq(gifts.occasionId, occasions.id))
      .where(eq(gifts.userId, userId))
      .orderBy(desc(gifts.updatedAt));

    return rows;
  } catch (error) {
    wrapDbError('listGifts failed', error);
  }
}

export async function getGiftById(userId: number, giftId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.getGiftById(userId, giftId);
  try {
    const rows = await db
      .select({
        id: gifts.id,
        userId: gifts.userId,
        recipientUserId: gifts.recipientUserId,
        connectionId: gifts.connectionId,
        connectionName: connections.name,
        occasionId: gifts.occasionId,
        occasionName: occasions.name,
        title: gifts.title,
        message: gifts.message,
        wrappingColor: gifts.wrappingColor,
        ribbonColor: gifts.ribbonColor,
        paddingLevel: gifts.paddingLevel,
        sceneJson: gifts.sceneJson,
        boundsJson: gifts.boundsJson,
        assetMetaJson: gifts.assetMetaJson,
        visibility: gifts.visibility,
        status: gifts.status,
        sentAt: gifts.sentAt,
        deliveredAt: gifts.deliveredAt,
        openedAt: gifts.openedAt,
        createdAt: gifts.createdAt,
        updatedAt: gifts.updatedAt,
      })
      .from(gifts)
      .leftJoin(connections, eq(gifts.connectionId, connections.id))
      .leftJoin(occasions, eq(gifts.occasionId, occasions.id))
      .where(
        and(
          eq(gifts.id, giftId),
          or(eq(gifts.userId, userId), eq(gifts.recipientUserId, userId)),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    if (row.userId !== userId) {
      // Recipient view: tag as received and expose who it is from.
      const [sender] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, row.userId)).limit(1);
      return {
        ...row,
        boundsJson: {
          ...(row.boundsJson ?? { width: 1, height: 1, depth: 1, centerX: 0, centerY: 0, centerZ: 0, padding: 0 }),
          direction: 'received' as const,
          senderName: sender?.displayName || 'A friend',
        },
      };
    }
    return row;
  } catch (error) {
    wrapDbError('getGiftById failed', error);
  }
}

export async function listReceivedGifts(recipientUserId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return [];
  try {
    return await db
      .select({
        id: gifts.id,
        senderUserId: gifts.userId,
        senderName: users.displayName,
        occasionId: gifts.occasionId,
        occasionName: occasions.name,
        title: gifts.title,
        message: gifts.message,
        wrappingColor: gifts.wrappingColor,
        ribbonColor: gifts.ribbonColor,
        paddingLevel: gifts.paddingLevel,
        sceneJson: gifts.sceneJson,
        boundsJson: gifts.boundsJson,
        status: gifts.status,
        sentAt: gifts.sentAt,
        deliveredAt: gifts.deliveredAt,
        openedAt: gifts.openedAt,
        createdAt: gifts.createdAt,
        updatedAt: gifts.updatedAt,
      })
      .from(gifts)
      .innerJoin(users, eq(gifts.userId, users.id))
      .leftJoin(occasions, eq(gifts.occasionId, occasions.id))
      .where(eq(gifts.recipientUserId, recipientUserId))
      .orderBy(desc(gifts.sentAt), desc(gifts.updatedAt))
      .then((rows) =>
        rows.map((r) => ({
          ...r,
          connectionId: null,
          boundsJson: {
            ...(r.boundsJson ?? { width: 1, height: 1, depth: 1, centerX: 0, centerY: 0, centerZ: 0, padding: 0 }),
            direction: 'received' as const,
            senderName: r.senderName,
          },
        })),
      );
  } catch (error) {
    wrapDbError('listReceivedGifts failed', error);
  }
}

export async function sendGiftToRecipient(
  senderUserId: number,
  giftId: number,
  input: {
    recipientUserId?: number | null;
    connectionId?: number | null;
    recipientEmail?: string | null;
    recipientUsername?: string | null;
  },
) {
  assertDbForWrite();
  if (!isDbConfigured) {
    return { status: 503 as const, error: 'Gift delivery between users requires PostgreSQL to be configured.' };
  }

  try {
    const [existing] = await db
      .select()
      .from(gifts)
      .where(and(eq(gifts.id, giftId), eq(gifts.userId, senderUserId)))
      .limit(1);

    if (!existing) {
      return { status: 404 as const, error: 'Gift not found.' };
    }

    let resolvedRecipientUserId = input.recipientUserId ?? existing.recipientUserId ?? null;
    let pendingEmail: string | null = existing.recipientEmail ?? null;
    const resolvedConnectionId = input.connectionId ?? existing.connectionId ?? null;

    if (resolvedConnectionId) {
      const [conn] = await db
        .select({ id: connections.id, connectedUserId: connections.connectedUserId })
        .from(connections)
        .where(and(eq(connections.id, resolvedConnectionId), eq(connections.userId, senderUserId)))
        .limit(1);
      if (!conn) {
        return { status: 404 as const, error: 'Selected connection not found.' };
      }
      if (!resolvedRecipientUserId && conn.connectedUserId) {
        resolvedRecipientUserId = conn.connectedUserId;
      }
      // Contact details saved on the connection: match a registered account by VERIFIED identity only.
      if (!resolvedRecipientUserId) {
        const [full] = await db
          .select({ email: connections.email, phone: connections.phone })
          .from(connections)
          .where(eq(connections.id, resolvedConnectionId))
          .limit(1);
        if (full?.email) {
          resolvedRecipientUserId = await findUserIdByVerifiedIdentity('email', full.email);
          if (!resolvedRecipientUserId && !pendingEmail) pendingEmail = full.email.trim().toLowerCase();
        }
        if (!resolvedRecipientUserId && full?.phone) {
          resolvedRecipientUserId = await findUserIdByVerifiedIdentity('phone', full.phone);
        }
      }
    }

    if (!resolvedRecipientUserId && input.recipientUsername) {
      resolvedRecipientUserId = await findUserIdByUsername(input.recipientUsername);
      if (!resolvedRecipientUserId) {
        return { status: 404 as const, error: `No user with the username "${input.recipientUsername.replace(/^@/, '')}".` };
      }
    }
    if (!resolvedRecipientUserId && input.recipientEmail) {
      const email = input.recipientEmail.trim().toLowerCase();
      resolvedRecipientUserId = await findUserIdByVerifiedIdentity('email', email);
      if (!resolvedRecipientUserId) pendingEmail = email;
    }

    if (resolvedRecipientUserId && resolvedRecipientUserId === senderUserId) {
      return { status: 400 as const, error: 'You cannot deliver a gift to yourself.' };
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [giftRow] = await tx
        .update(gifts)
        .set({
          recipientUserId: resolvedRecipientUserId,
          recipientEmail: resolvedRecipientUserId ? null : pendingEmail,
          connectionId: resolvedConnectionId,
          visibility: resolvedRecipientUserId ? 'recipient' : existing.visibility,
          status: resolvedRecipientUserId ? 'delivered' : 'sent',
          sentAt: existing.sentAt ?? now,
          deliveredAt: resolvedRecipientUserId ? now : existing.deliveredAt,
          updatedAt: now,
        })
        .where(and(eq(gifts.id, giftId), eq(gifts.userId, senderUserId)))
        .returning();

      await tx.insert(giftRecipients).values({
        giftId,
        recipientUserId: resolvedRecipientUserId,
        contactId: resolvedConnectionId,
        deliveryStatus: resolvedRecipientUserId ? 'delivered' : 'sent',
        sentAt: now,
        deliveredAt: resolvedRecipientUserId ? now : null,
      });

      return giftRow;
    });

    if (resolvedRecipientUserId) {
      const [sender] = await db
        .select({ displayName: users.displayName })
        .from(users)
        .where(eq(users.id, senderUserId))
        .limit(1);

      await createNotification({
        recipientUserId: resolvedRecipientUserId,
        senderUserId,
        type: 'gift_received',
        title: 'You received a 3D gift',
        message: `${sender?.displayName || 'A friend'} sent you "${updated.title}".`,
        relatedEntityType: 'gift',
        relatedEntityId: updated.id,
        idempotencyKey: `gift_sent:${updated.id}:${resolvedRecipientUserId}`,
      });
    }

    const full = await getGiftById(senderUserId, updated.id);
    return { status: 200 as const, gift: full };
  } catch (error) {
    wrapDbError('sendGiftToRecipient failed', error);
  }
}

export async function markGiftOpened(recipientUserId: number, giftId: number) {
  assertDbForWrite();
  if (!isDbConfigured) {
    return { status: 503 as const, error: 'Opening delivered gifts requires PostgreSQL to be configured.' };
  }

  try {
    const [existing] = await db
      .select()
      .from(gifts)
      .where(and(eq(gifts.id, giftId), eq(gifts.recipientUserId, recipientUserId)))
      .limit(1);

    if (!existing) {
      return { status: 404 as const, error: 'Received gift not found.' };
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [giftRow] = await tx
        .update(gifts)
        .set({
          status: 'opened',
          openedAt: existing.openedAt ?? now,
          updatedAt: now,
        })
        .where(and(eq(gifts.id, giftId), eq(gifts.recipientUserId, recipientUserId)))
        .returning();

      await tx
        .update(giftRecipients)
        .set({ deliveryStatus: 'opened', openedAt: now })
        .where(
          and(
            eq(giftRecipients.giftId, giftId),
            eq(giftRecipients.recipientUserId, recipientUserId),
          ),
        );

      return giftRow;
    });

    if (!existing.openedAt) {
      const [recipient] = await db
        .select({ displayName: users.displayName })
        .from(users)
        .where(eq(users.id, recipientUserId))
        .limit(1);

      await createNotification({
        recipientUserId: existing.userId,
        senderUserId: recipientUserId,
        type: 'gift_opened',
        title: 'Your gift was opened',
        message: `${recipient?.displayName || 'Your friend'} just opened "${existing.title}".`,
        relatedEntityType: 'gift',
        relatedEntityId: existing.id,
        idempotencyKey: `gift_opened:${existing.id}:${recipientUserId}`,
      });
    }

    return { status: 200 as const, gift: updated };
  } catch (error) {
    wrapDbError('markGiftOpened failed', error);
  }
}

export async function updateGiftStatus(
  userId: number,
  giftId: number,
  status: 'draft' | 'wrapped' | 'sent' | 'delivered' | 'opened' | 'archived',
) {
  assertDbForWrite();
  if (!isDbConfigured) {
    return await mockStore.updateGift(userId, giftId, { status });
  }
  try {
    const patch: Record<string, unknown> = { status, updatedAt: new Date() };
    if (status === 'sent') patch.sentAt = new Date();
    if (status === 'delivered') patch.deliveredAt = new Date();
    if (status === 'opened') patch.openedAt = new Date();

    const [updated] = await db
      .update(gifts)
      .set(patch)
      .where(and(eq(gifts.userId, userId), eq(gifts.id, giftId)))
      .returning();

    return updated ? await getGiftById(userId, updated.id) : null;
  } catch (error) {
    wrapDbError('updateGiftStatus failed', error);
  }
}

export async function createGift(
  userId: number,
  input: {
    connectionId: number | null;
    occasionId: number | null;
    title: string;
    message: string;
    wrappingColor: string;
    ribbonColor: string;
    paddingLevel: string;
    sceneJson: SceneObjectJson[];
    boundsJson: GiftBoundsJson | null;
    assetMetaJson?: AssetMetadataJson[] | null;
    visibility?: 'private' | 'recipient' | 'shared';
    status: string;
  },
) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.createGift(userId, input);
  try {
    // Verify recipient belongs to user if provided
    if (input.connectionId) {
      const conn = await getConnectionById(userId, input.connectionId);
      if (!conn) return { error: 'Recipient not found.' as const };
    }

    const [created] = await db
      .insert(gifts)
      .values({
        userId,
        connectionId: input.connectionId,
        occasionId: input.occasionId,
        title: input.title,
        message: input.message,
        wrappingColor: input.wrappingColor,
        ribbonColor: input.ribbonColor,
        paddingLevel: input.paddingLevel,
        sceneJson: input.sceneJson,
        boundsJson: input.boundsJson,
        assetMetaJson: input.assetMetaJson ?? null,
        visibility: input.visibility ?? 'private',
        status: input.status,
      })
      .returning();

    // Award gentle gift-crafting points if wrapped with a recipient (respects anti-farming!)
    let rewardFeedback: string | null = null;
    if (
      input.status === 'wrapped' &&
      input.connectionId &&
      input.boundsJson?.direction !== 'received'
    ) {
      const checkinResult = await logMeaningfulCheckin({
        userId,
        connectionId: input.connectionId,
        activityType: 'gift',
        note: `Wrapped a 3D gift: "${input.title}"`,
      });
      if (checkinResult) {
        rewardFeedback = checkinResult.feedback;
      }
    }

    const full = await getGiftById(userId, created.id);
    return { gift: full, rewardFeedback };
  } catch (error) {
    wrapDbError('createGift failed', error);
  }
}

export async function updateGift(
  userId: number,
  giftId: number,
  input: Partial<{
    connectionId: number | null;
    occasionId: number | null;
    title: string;
    message: string;
    wrappingColor: string;
    ribbonColor: string;
    paddingLevel: string;
    sceneJson: SceneObjectJson[];
    boundsJson: GiftBoundsJson | null;
    status: string;
  }>,
) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.updateGift(userId, giftId, input);
  try {
    if (input.connectionId) {
      const conn = await getConnectionById(userId, input.connectionId);
      if (!conn) return null;
    }

    const [updated] = await db
      .update(gifts)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(gifts.userId, userId), eq(gifts.id, giftId)))
      .returning();

    if (!updated) return null;
    return await getGiftById(userId, updated.id);
  } catch (error) {
    wrapDbError('updateGift failed', error);
  }
}

export async function deleteGift(userId: number, giftId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.deleteGift(userId, giftId);
  try {
    const [deleted] = await db
      .delete(gifts)
      .where(and(eq(gifts.userId, userId), eq(gifts.id, giftId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    wrapDbError('deleteGift failed', error);
  }
}

export async function getDashboardData(userId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.getDashboardData(userId);
  try {
    const [profile] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const connRows = await db
      .select()
      .from(connections)
      .where(eq(connections.userId, userId))
      .orderBy(desc(connections.createdAt));

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const weeklyCheckins = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(checkins)
      .where(and(eq(checkins.userId, userId), gte(checkins.createdAt, sevenDaysAgo)));

    const recentCheckins = await db
      .select({
        id: checkins.id,
        connectionId: checkins.connectionId,
        connectionName: connections.name,
        activityType: checkins.activityType,
        note: checkins.note,
        pointsAwarded: checkins.pointsAwarded,
        checkinDate: checkins.checkinDate,
        createdAt: checkins.createdAt,
      })
      .from(checkins)
      .innerJoin(connections, eq(checkins.connectionId, connections.id))
      .where(eq(checkins.userId, userId))
      .orderBy(desc(checkins.createdAt))
      .limit(8);

    const giftRows = await db
      .select({
        id: gifts.id,
        connectionId: gifts.connectionId,
      })
      .from(gifts)
      .where(eq(gifts.userId, userId));

    const occasionRows = await listOccasions();

    const reminders = buildGentleReminders(connRows);

    return {
      profile: profile ? stripPassword(profile) : undefined,
      stats: {
        connectionsCount: connRows.length,
        checkinsThisWeek: weeklyCheckins[0]?.count ?? 0,
        giftsCraftedCount: giftRows.length,
        giftsWithRecipientsCount: giftRows.filter((g) => g.connectionId !== null).length,
      },
      reminders,
      recentCheckins,
      connectionsPreview: connRows.slice(0, 6),
      occasions: occasionRows,
    };
  } catch (error) {
    wrapDbError('getDashboardData failed', error);
  }
}

/**
 * After a connection's email changes: deliver every non-draft gift the sender tagged to that connection that
 * hasn't been delivered yet. Gifts for emails with no account yet are claimed on that person's verified sign-in.
 */
export async function deliverTaggedGiftsForConnection(senderUserId: number, connectionId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return 0;
  const undelivered = await db
    .select({ id: gifts.id })
    .from(gifts)
    .where(
      and(
        eq(gifts.userId, senderUserId),
        eq(gifts.connectionId, connectionId),
        isNull(gifts.recipientUserId),
        ne(gifts.status, 'draft'),
      ),
    );
  let delivered = 0;
  for (const g of undelivered) {
    const res = await sendGiftToRecipient(senderUserId, g.id, { connectionId });
    if (res.status === 200 && res.gift?.status === 'delivered') delivered += 1;
  }
  return delivered;
}

export async function setConnectionFavorite(userId: number, connectionId: number, isFavorite: boolean) {
  assertDbForWrite();
  if (!isDbConfigured) return mockStore.setConnectionFavorite(userId, connectionId, isFavorite);
  try {
    const [updated] = await db
      .update(connections)
      .set({ isFavorite })
      .where(and(eq(connections.userId, userId), eq(connections.id, connectionId)))
      .returning({ id: connections.id, isFavorite: connections.isFavorite });
    return updated ?? null;
  } catch (error) {
    wrapDbError('setConnectionFavorite failed', error);
  }
}
