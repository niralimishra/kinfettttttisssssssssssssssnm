import { and, desc, eq, ilike, ne, notInArray, or } from 'drizzle-orm';
import { assertDbForWrite, db, isDbConfigured } from '../db/index.ts';
import {
  blockedUsers,
  connectionRequests,
  connections,
  relationshipPreferences,
  users,
} from '../db/schema.ts';
import { createNotification } from './notificationService.ts';

export interface RelationshipPreferenceData {
  allowSearchByEmail: boolean;
  allowSearchByName: boolean;
  defaultCheckinCadenceDays: number;
}

const DEFAULT_REL_PREFS: RelationshipPreferenceData = {
  allowSearchByEmail: true,
  allowSearchByName: true,
  defaultCheckinCadenceDays: 7,
};

export async function getRelationshipPreferences(userId: number): Promise<RelationshipPreferenceData> {
  assertDbForWrite();
  if (!isDbConfigured) return { ...DEFAULT_REL_PREFS };
  const rows = await db
    .select()
    .from(relationshipPreferences)
    .where(eq(relationshipPreferences.userId, userId))
    .limit(1);
  if (!rows[0]) return { ...DEFAULT_REL_PREFS };
  return {
    allowSearchByEmail: rows[0].allowSearchByEmail,
    allowSearchByName: rows[0].allowSearchByName,
    defaultCheckinCadenceDays: rows[0].defaultCheckinCadenceDays,
  };
}

export async function updateRelationshipPreferences(
  userId: number,
  patch: Partial<RelationshipPreferenceData>,
): Promise<RelationshipPreferenceData> {
  assertDbForWrite();
  const current = await getRelationshipPreferences(userId);
  const merged = { ...current, ...patch };
  if (!isDbConfigured) return merged;

  await db
    .insert(relationshipPreferences)
    .values({ userId, ...merged, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: relationshipPreferences.userId,
      set: { ...merged, updatedAt: new Date() },
    });

  return merged;
}

async function getBlockedUserIdsBothWays(userId: number): Promise<number[]> {
  if (!isDbConfigured) return [];
  const rows = await db
    .select({
      blockerUserId: blockedUsers.blockerUserId,
      blockedUserId: blockedUsers.blockedUserId,
    })
    .from(blockedUsers)
    .where(or(eq(blockedUsers.blockerUserId, userId), eq(blockedUsers.blockedUserId, userId)));

  const ids = new Set<number>();
  for (const r of rows) {
    if (r.blockerUserId !== userId) ids.add(r.blockerUserId);
    if (r.blockedUserId !== userId) ids.add(r.blockedUserId);
  }
  return Array.from(ids);
}

/**
 * Searches registered NavPal users while respecting privacy preferences and block lists.
 * Never returns password hashes, salts, or private metadata.
 */
export async function searchRegisteredUsers(userId: number, query: string) {
  assertDbForWrite();
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  if (!isDbConfigured) return [];

  const blockedIds = await getBlockedUserIdsBothWays(userId);
  const pattern = `%${trimmed.replace(/[%_]/g, '\\$&')}%`;
  const isEmailQuery = trimmed.includes('@');

  const excludeIds = [userId, ...blockedIds];

  const rows = await db
    .select({
      id: users.id,
      uid: users.uid,
      displayName: users.displayName,
      email: users.email,
      avatarHue: users.avatarHue,
      profileImageUrl: users.profileImageUrl,
      location: users.location,
      allowSearchByEmail: relationshipPreferences.allowSearchByEmail,
      allowSearchByName: relationshipPreferences.allowSearchByName,
    })
    .from(users)
    .leftJoin(relationshipPreferences, eq(relationshipPreferences.userId, users.id))
    .where(
      and(
        eq(users.accountStatus, 'active'),
        notInArray(users.id, excludeIds),
        isEmailQuery ? ilike(users.email, pattern) : ilike(users.displayName, pattern),
      ),
    )
    .limit(20);

  return rows
    .filter((row) =>
      isEmailQuery ? row.allowSearchByEmail !== false : row.allowSearchByName !== false,
    )
    .map((row) => ({
      id: row.id,
      uid: row.uid,
      displayName: row.displayName,
      email: row.allowSearchByEmail !== false ? row.email : null,
      avatarHue: row.avatarHue,
      profileImageUrl: row.profileImageUrl,
      location: row.location,
    }));
}

export async function listConnectionRequests(userId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return { incoming: [], outgoing: [] };

  const incoming = await db
    .select({
      id: connectionRequests.id,
      senderUserId: connectionRequests.senderUserId,
      senderName: users.displayName,
      senderAvatarHue: users.avatarHue,
      message: connectionRequests.message,
      status: connectionRequests.status,
      createdAt: connectionRequests.createdAt,
    })
    .from(connectionRequests)
    .innerJoin(users, eq(connectionRequests.senderUserId, users.id))
    .where(and(eq(connectionRequests.recipientUserId, userId), eq(connectionRequests.status, 'pending')))
    .orderBy(desc(connectionRequests.createdAt));

  const outgoing = await db
    .select({
      id: connectionRequests.id,
      recipientUserId: connectionRequests.recipientUserId,
      recipientName: users.displayName,
      recipientAvatarHue: users.avatarHue,
      message: connectionRequests.message,
      status: connectionRequests.status,
      createdAt: connectionRequests.createdAt,
    })
    .from(connectionRequests)
    .innerJoin(users, eq(connectionRequests.recipientUserId, users.id))
    .where(and(eq(connectionRequests.senderUserId, userId), eq(connectionRequests.status, 'pending')))
    .orderBy(desc(connectionRequests.createdAt));

  return { incoming, outgoing };
}

export async function sendConnectionRequest(
  senderUserId: number,
  input: { recipientUserId: number; message?: string },
) {
  assertDbForWrite();
  if (senderUserId === input.recipientUserId) {
    return { status: 400 as const, error: 'You cannot send a connection request to yourself.' };
  }
  if (!isDbConfigured) {
    return { status: 503 as const, error: 'User-to-user connections require PostgreSQL to be configured.' };
  }

  const [recipient] = await db
    .select({ id: users.id, displayName: users.displayName, accountStatus: users.accountStatus })
    .from(users)
    .where(eq(users.id, input.recipientUserId))
    .limit(1);

  if (!recipient || recipient.accountStatus !== 'active') {
    return { status: 404 as const, error: 'User not found.' };
  }

  const blocked = await db
    .select({ id: blockedUsers.id })
    .from(blockedUsers)
    .where(
      or(
        and(eq(blockedUsers.blockerUserId, senderUserId), eq(blockedUsers.blockedUserId, recipient.id)),
        and(eq(blockedUsers.blockerUserId, recipient.id), eq(blockedUsers.blockedUserId, senderUserId)),
      ),
    )
    .limit(1);

  if (blocked.length > 0) {
    return { status: 403 as const, error: 'Unable to send connection request to this user.' };
  }

  const existingConn = await db
    .select({ id: connections.id })
    .from(connections)
    .where(and(eq(connections.userId, senderUserId), eq(connections.connectedUserId, recipient.id)))
    .limit(1);

  if (existingConn.length > 0) {
    return { status: 409 as const, error: 'You are already connected with this user.' };
  }

  const existingPending = await db
    .select({ id: connectionRequests.id, senderUserId: connectionRequests.senderUserId })
    .from(connectionRequests)
    .where(
      and(
        eq(connectionRequests.status, 'pending'),
        or(
          and(
            eq(connectionRequests.senderUserId, senderUserId),
            eq(connectionRequests.recipientUserId, recipient.id),
          ),
          and(
            eq(connectionRequests.senderUserId, recipient.id),
            eq(connectionRequests.recipientUserId, senderUserId),
          ),
        ),
      ),
    )
    .limit(1);

  if (existingPending.length > 0) {
    return { status: 409 as const, error: 'A pending connection request already exists between you.' };
  }

  const [sender] = await db
    .select({ displayName: users.displayName })
    .from(users)
    .where(eq(users.id, senderUserId))
    .limit(1);

  const [created] = await db
    .insert(connectionRequests)
    .values({
      senderUserId,
      recipientUserId: recipient.id,
      message: (input.message ?? '').trim().slice(0, 240),
      status: 'pending',
    })
    .returning();

  await createNotification({
    recipientUserId: recipient.id,
    senderUserId,
    type: 'connection_request',
    title: 'New connection request',
    message: `${sender?.displayName || 'Someone on NavPal'} wants to connect with you.`,
    relatedEntityType: 'connection_request',
    relatedEntityId: created.id,
    idempotencyKey: `conn_req:${created.id}`,
  });

  return { status: 201 as const, request: created };
}

export async function respondToConnectionRequest(
  actorUserId: number,
  requestId: number,
  action: 'accept' | 'reject' | 'cancel',
) {
  assertDbForWrite();
  if (!isDbConfigured) {
    return { status: 503 as const, error: 'User-to-user connections require PostgreSQL to be configured.' };
  }

  const [reqRow] = await db
    .select()
    .from(connectionRequests)
    .where(eq(connectionRequests.id, requestId))
    .limit(1);

  if (!reqRow || reqRow.status !== 'pending') {
    return { status: 404 as const, error: 'Pending connection request not found.' };
  }

  if (action === 'cancel' && reqRow.senderUserId !== actorUserId) {
    return { status: 403 as const, error: 'Only the sender can cancel this request.' };
  }
  if ((action === 'accept' || action === 'reject') && reqRow.recipientUserId !== actorUserId) {
    return { status: 403 as const, error: 'Only the recipient can respond to this request.' };
  }

  const now = new Date();
  const nextStatus = action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : 'cancelled';

  const result = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(connectionRequests)
      .set({ status: nextStatus, respondedAt: now, updatedAt: now })
      .where(and(eq(connectionRequests.id, requestId), eq(connectionRequests.status, 'pending')))
      .returning();

    if (!updated) return null;

    if (action === 'accept') {
      const [senderUser] = await tx.select().from(users).where(eq(users.id, reqRow.senderUserId)).limit(1);
      const [recipientUser] = await tx.select().from(users).where(eq(users.id, reqRow.recipientUserId)).limit(1);

      if (senderUser && recipientUser) {
        // Insert mutual connections safely
        await tx
          .insert(connections)
          .values({
            userId: senderUser.id,
            connectedUserId: recipientUser.id,
            isRegisteredUser: true,
            status: 'accepted',
            acceptedAt: now,
            name: recipientUser.displayName || 'NavPal Friend',
            relationship: 'Friend',
            avatarColor: recipientUser.avatarHue || 'peach',
            specialDate: recipientUser.birthday ?? null,
            specialLabel: recipientUser.birthday ? 'Birthday' : null,
            checkinCadenceDays: 7,
            notes: '',
          })
          .onConflictDoNothing();

        await tx
          .insert(connections)
          .values({
            userId: recipientUser.id,
            connectedUserId: senderUser.id,
            isRegisteredUser: true,
            status: 'accepted',
            acceptedAt: now,
            name: senderUser.displayName || 'NavPal Friend',
            relationship: 'Friend',
            avatarColor: senderUser.avatarHue || 'peach',
            specialDate: senderUser.birthday ?? null,
            specialLabel: senderUser.birthday ? 'Birthday' : null,
            checkinCadenceDays: 7,
            notes: '',
          })
          .onConflictDoNothing();

        return { updated, senderUser, recipientUser };
      }
    }

    return { updated, senderUser: null, recipientUser: null };
  });

  if (!result) {
    return { status: 409 as const, error: 'Request was already processed.' };
  }

  if (action === 'accept' && result.senderUser && result.recipientUser) {
    await createNotification({
      recipientUserId: result.senderUser.id,
      senderUserId: result.recipientUser.id,
      type: 'connection_accepted',
      title: 'Connection accepted',
      message: `${result.recipientUser.displayName} accepted your connection request.`,
      relatedEntityType: 'user',
      relatedEntityId: result.recipientUser.id,
      idempotencyKey: `conn_acc:${requestId}`,
    });
  }

  return { status: 200 as const, request: result.updated };
}

export async function removeMutualConnection(userId: number, connectedUserId: number): Promise<boolean> {
  assertDbForWrite();
  if (!isDbConfigured) return false;

  const deleted = await db
    .delete(connections)
    .where(
      or(
        and(eq(connections.userId, userId), eq(connections.connectedUserId, connectedUserId)),
        and(eq(connections.userId, connectedUserId), eq(connections.connectedUserId, userId)),
      ),
    )
    .returning({ id: connections.id });

  return deleted.length > 0;
}

export async function blockUser(blockerUserId: number, blockedUserId: number, reason = '') {
  assertDbForWrite();
  if (blockerUserId === blockedUserId) {
    return { status: 400 as const, error: 'You cannot block yourself.' };
  }
  if (!isDbConfigured) {
    return { status: 503 as const, error: 'Blocking users requires PostgreSQL to be configured.' };
  }

  await db.transaction(async (tx) => {
    await tx
      .insert(blockedUsers)
      .values({
        blockerUserId,
        blockedUserId,
        reason: reason.trim().slice(0, 200),
      })
      .onConflictDoNothing();

    // Remove mutual connections & cancel pending requests between the two users
    await tx
      .delete(connections)
      .where(
        or(
          and(eq(connections.userId, blockerUserId), eq(connections.connectedUserId, blockedUserId)),
          and(eq(connections.userId, blockedUserId), eq(connections.connectedUserId, blockerUserId)),
        ),
      );

    await tx
      .update(connectionRequests)
      .set({ status: 'cancelled', respondedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(connectionRequests.status, 'pending'),
          or(
            and(
              eq(connectionRequests.senderUserId, blockerUserId),
              eq(connectionRequests.recipientUserId, blockedUserId),
            ),
            and(
              eq(connectionRequests.senderUserId, blockedUserId),
              eq(connectionRequests.recipientUserId, blockerUserId),
            ),
          ),
        ),
      );
  });

  return { status: 200 as const, ok: true };
}

export async function unblockUser(blockerUserId: number, blockedUserId: number): Promise<boolean> {
  assertDbForWrite();
  if (!isDbConfigured) return false;
  const deleted = await db
    .delete(blockedUsers)
    .where(and(eq(blockedUsers.blockerUserId, blockerUserId), eq(blockedUsers.blockedUserId, blockedUserId)))
    .returning({ id: blockedUsers.id });
  return deleted.length > 0;
}

export async function listBlockedUsers(blockerUserId: number) {
  assertDbForWrite();
  if (!isDbConfigured) return [];
  return await db
    .select({
      blockedUserId: blockedUsers.blockedUserId,
      displayName: users.displayName,
      reason: blockedUsers.reason,
      createdAt: blockedUsers.createdAt,
    })
    .from(blockedUsers)
    .innerJoin(users, eq(blockedUsers.blockedUserId, users.id))
    .where(and(eq(blockedUsers.blockerUserId, blockerUserId), ne(users.id, blockerUserId)))
    .orderBy(desc(blockedUsers.createdAt));
}
