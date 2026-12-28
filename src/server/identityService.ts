import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { assertDbForWrite, db, isDbConfigured } from '../db/index.ts';
import { connections, giftRecipients, gifts, userIdentities, users } from '../db/schema.ts';
import { createNotification } from './notificationService.ts';

export type IdentityType = 'email' | 'phone' | 'google';

export function normalizeEmailValue(v: string): string {
  return v.trim().toLowerCase();
}

/** Keeps leading + and digits only; requires 7-15 digits. Returns null if invalid. */
export function normalizePhoneValue(v: string): string | null {
  const trimmed = v.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return (trimmed.startsWith('+') ? '+' : '') + digits;
}

const USERNAME_RE = /^[a-z0-9][a-z0-9_.]{2,29}$/;

interface DevIdentity {
  id: number;
  userId: number;
  type: IdentityType;
  value: string;
  verified: boolean;
}

const devUsernamesByUserId = new Map<number, string>();
const devIdentities: DevIdentity[] = [];
let nextDevIdentityId = 1;

function requireDb() {
  assertDbForWrite();
}

export async function listIdentities(userId: number) {
  requireDb();
  if (!isDbConfigured) {
    return devIdentities
      .filter((i) => i.userId === userId)
      .sort((a, b) => a.id - b.id)
      .map(({ id, type, value, verified }) => ({ id, type, value, verified }));
  }
  return await db
    .select({
      id: userIdentities.id,
      type: userIdentities.type,
      value: userIdentities.value,
      verified: userIdentities.verified,
    })
    .from(userIdentities)
    .where(eq(userIdentities.userId, userId))
    .orderBy(userIdentities.id);
}

export async function getAccount(userId: number) {
  requireDb();
  if (!isDbConfigured) {
    return {
      username: devUsernamesByUserId.get(userId) ?? null,
      displayName: '',
      hasPassword: true,
      identities: await listIdentities(userId),
    };
  }
  const [u] = await db
    .select({ id: users.id, displayName: users.displayName, usernameKey: users.usernameKey, email: users.email, hasPassword: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const identities = await listIdentities(userId);
  return {
    username: u?.usernameKey ?? null,
    displayName: u?.displayName ?? '',
    hasPassword: Boolean(u?.hasPassword),
    identities,
  };
}

export async function setUsername(userId: number, raw: string) {
  requireDb();
  const key = raw.trim().toLowerCase().replace(/^@/, '');
  if (!USERNAME_RE.test(key)) {
    return { error: 'Usernames are 3-30 characters: lowercase letters, numbers, dots or underscores.' } as const;
  }
  if (!isDbConfigured) {
    for (const [uid, existingKey] of devUsernamesByUserId.entries()) {
      if (existingKey === key && uid !== userId) {
        return { error: 'That username is already taken.' } as const;
      }
    }
    devUsernamesByUserId.set(userId, key);
    return { username: key } as const;
  }
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.usernameKey, key)).limit(1);
  if (taken && taken.id !== userId) return { error: 'That username is already taken.' } as const;
  await db.update(users).set({ usernameKey: key, updatedAt: new Date() }).where(eq(users.id, userId));
  return { username: key } as const;
}

/** Adds an identity. Verified identities are unique across accounts; unverified ones are just notes on the profile. */
export async function addIdentity(userId: number, type: IdentityType, rawValue: string, verified: boolean) {
  requireDb();
  const value =
    type === 'email' ? normalizeEmailValue(rawValue) : type === 'phone' ? normalizePhoneValue(rawValue) : rawValue.trim();
  if (!value) return { error: 'Enter a valid phone number (7-15 digits).' } as const;
  if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { error: 'Enter a valid email address.' } as const;

  if (!isDbConfigured) {
    if (verified) {
      const owner = devIdentities.find((i) => i.type === type && i.value === value && i.verified);
      if (owner && owner.userId !== userId) {
        return { error: 'That identity is already linked to a different account.' } as const;
      }
    }
    const mine = devIdentities.find((i) => i.userId === userId && i.type === type && i.value === value);
    if (mine) {
      if (verified && !mine.verified) mine.verified = true;
      return { id: mine.id } as const;
    }
    const created: DevIdentity = { id: nextDevIdentityId++, userId, type, value, verified };
    devIdentities.push(created);
    return { id: created.id } as const;
  }

  if (verified) {
    const [owner] = await db
      .select({ userId: userIdentities.userId })
      .from(userIdentities)
      .where(and(eq(userIdentities.type, type), eq(userIdentities.value, value), eq(userIdentities.verified, true)))
      .limit(1);
    if (owner && owner.userId !== userId) {
      return { error: 'That identity is already linked to a different account.' } as const;
    }
  }

  const [mine] = await db
    .select()
    .from(userIdentities)
    .where(and(eq(userIdentities.userId, userId), eq(userIdentities.type, type), eq(userIdentities.value, value)))
    .limit(1);
  if (mine) {
    if (verified && !mine.verified) {
      await db.update(userIdentities).set({ verified: true }).where(eq(userIdentities.id, mine.id));
    }
    return { id: mine.id } as const;
  }
  const [row] = await db.insert(userIdentities).values({ userId, type, value, verified }).returning({ id: userIdentities.id });
  return { id: row.id } as const;
}

export async function removeIdentity(userId: number, identityId: number) {
  requireDb();
  if (!isDbConfigured) {
    const idx = devIdentities.findIndex(
      (i) => i.id === identityId && i.userId === userId && (i.type === 'email' || i.type === 'phone'),
    );
    if (idx === -1) return false;
    devIdentities.splice(idx, 1);
    return true;
  }
  const deleted = await db
    .delete(userIdentities)
    .where(and(eq(userIdentities.id, identityId), eq(userIdentities.userId, userId), inArray(userIdentities.type, ['email', 'phone'])))
    .returning({ id: userIdentities.id });
  return deleted.length > 0;
}

export async function findUserIdByVerifiedIdentity(type: IdentityType, rawValue: string): Promise<number | null> {
  requireDb();
  const value = type === 'email' ? normalizeEmailValue(rawValue) : type === 'phone' ? normalizePhoneValue(rawValue) : rawValue.trim();
  if (!value) return null;
  if (!isDbConfigured) {
    const found = devIdentities.find((i) => i.type === type && i.value === value && i.verified);
    return found?.userId ?? null;
  }
  const [row] = await db
    .select({ userId: userIdentities.userId })
    .from(userIdentities)
    .where(and(eq(userIdentities.type, type), eq(userIdentities.value, value), eq(userIdentities.verified, true)))
    .limit(1);
  return row?.userId ?? null;
}

export async function findUserIdByUsername(raw: string): Promise<number | null> {
  requireDb();
  const key = raw.trim().toLowerCase().replace(/^@/, '');
  if (!key) return null;
  if (!isDbConfigured) {
    for (const [uid, existingKey] of devUsernamesByUserId.entries()) {
      if (existingKey === key) return uid;
    }
    return null;
  }
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.usernameKey, key)).limit(1);
  return row?.id ?? null;
}

/**
 * Delivers gifts that were addressed to one of this user's VERIFIED emails before they had an account / linked it.
 * Idempotent; called after every sign-in and whenever a verified identity is added.
 */
export async function claimPendingGifts(userId: number): Promise<number> {
  requireDb();
  if (!isDbConfigured) return 0;
  const emails = (
    await db
      .select({ value: userIdentities.value })
      .from(userIdentities)
      .where(and(eq(userIdentities.userId, userId), eq(userIdentities.type, 'email'), eq(userIdentities.verified, true)))
  ).map((r) => r.value);
  if (emails.length === 0) return 0;

  const pending = await db
    .select({ id: gifts.id, senderId: gifts.userId, title: gifts.title })
    .from(gifts)
    .where(and(inArray(gifts.recipientEmail, emails), isNull(gifts.recipientUserId)));
  // Gifts the sender tagged to one of their connections whose saved email is this user's verified email,
  // but that were never actually delivered (e.g. saved before delivery existed, or before the email was added).
  const tagged = await db
    .select({ id: gifts.id, senderId: gifts.userId, title: gifts.title })
    .from(gifts)
    .innerJoin(connections, and(eq(gifts.connectionId, connections.id), eq(connections.userId, gifts.userId)))
    .where(and(inArray(connections.email, emails), isNull(gifts.recipientUserId), ne(gifts.status, 'draft')));
  const seen = new Set<number>();
  const claimable = [...pending, ...tagged].filter((g) => {
    if (g.senderId === userId || seen.has(g.id)) return false;
    seen.add(g.id);
    return true;
  });
  if (claimable.length === 0) return 0;

  const now = new Date();
  for (const g of claimable) {
    await db
      .update(gifts)
      .set({ recipientUserId: userId, visibility: 'recipient', status: 'delivered', deliveredAt: now, updatedAt: now })
      .where(and(eq(gifts.id, g.id), isNull(gifts.recipientUserId)));
    const updatedRecipients = await db
      .update(giftRecipients)
      .set({ recipientUserId: userId, deliveryStatus: 'delivered', deliveredAt: now })
      .where(and(eq(giftRecipients.giftId, g.id), isNull(giftRecipients.recipientUserId)))
      .returning({ id: giftRecipients.id });
    if (updatedRecipients.length === 0) {
      await db.insert(giftRecipients).values({
        giftId: g.id,
        recipientUserId: userId,
        deliveryStatus: 'delivered',
        sentAt: now,
        deliveredAt: now,
      });
    }
    const [sender] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, g.senderId)).limit(1);
    await createNotification({
      recipientUserId: userId,
      senderUserId: g.senderId,
      type: 'gift_received',
      title: 'You received a 3D gift',
      message: `${sender?.displayName || 'A friend'} sent you "${g.title}".`,
      relatedEntityType: 'gift',
      relatedEntityId: g.id,
      idempotencyKey: `gift_sent:${g.id}:${userId}`,
    }).catch(() => undefined);
  }
  return claimable.length;
}
