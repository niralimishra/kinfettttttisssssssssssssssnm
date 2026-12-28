import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { assertDbForWrite, db, isDbConfigured } from '../db/index.ts';
import { connections, sharedFiles, users } from '../db/schema.ts';
import { findUserIdByVerifiedIdentity } from './identityService.ts';
import { createNotification } from './notificationService.ts';

export const MAX_SHARED_FILE_BYTES = 4 * 1024 * 1024; // keeps the request under Vercel's 4.5 MB body limit

interface DevSharedFile {
  id: number;
  senderUserId: number;
  connectionId: number | null;
  recipientUserId: number | null;
  recipientEmail: string | null;
  recipientName: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  note: string;
  data: Buffer;
  downloadedAt: Date | null;
  createdAt: Date;
}

const devSharedFiles: DevSharedFile[] = [];
let nextDevFileId = 1;

function requireDb() {
  assertDbForWrite();
}

async function notifyReceived(recipientUserId: number, senderUserId: number, fileId: number, fileName: string) {
  const [sender] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, senderUserId)).limit(1);
  await createNotification({
    recipientUserId,
    senderUserId,
    type: 'gift_received',
    title: 'You received a custom gift',
    message: `${sender?.displayName || 'A friend'} sent you "${fileName}".`,
    relatedEntityType: 'file',
    relatedEntityId: fileId,
    idempotencyKey: `file_sent:${fileId}:${recipientUserId}`,
  }).catch(() => undefined);
}

export async function sendFileToConnection(
  senderUserId: number,
  input: { connectionId: number; fileName: string; mimeType: string; note: string; data: Buffer },
) {
  requireDb();
  if (!isDbConfigured) {
    const { mockStore } = await import('./mockStore.ts');
    const conn = await mockStore.getConnectionById(senderUserId, input.connectionId);
    if (!conn) return { status: 404 as const, error: 'Connection not found.' };
    const created: DevSharedFile = {
      id: nextDevFileId++,
      senderUserId,
      connectionId: conn.id,
      recipientUserId: null,
      recipientEmail: null,
      recipientName: conn.name,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSize: input.data.length,
      note: input.note,
      data: input.data,
      downloadedAt: null,
      createdAt: new Date(),
    };
    devSharedFiles.push(created);
    return {
      status: 201 as const,
      id: created.id,
      delivery: 'no_email' as const,
      recipientName: conn.name,
      recipientEmail: null,
    };
  }
  const [conn] = await db
    .select({ id: connections.id, connectedUserId: connections.connectedUserId, email: connections.email, name: connections.name })
    .from(connections)
    .where(and(eq(connections.id, input.connectionId), eq(connections.userId, senderUserId)))
    .limit(1);
  if (!conn) return { status: 404 as const, error: 'Connection not found.' };

  let recipientUserId = conn.connectedUserId ?? null;
  if (!recipientUserId && conn.email) recipientUserId = await findUserIdByVerifiedIdentity('email', conn.email);
  if (recipientUserId === senderUserId) return { status: 400 as const, error: 'You cannot send a file to yourself.' };

  const [row] = await db
    .insert(sharedFiles)
    .values({
      senderUserId,
      connectionId: conn.id,
      recipientUserId,
      recipientEmail: recipientUserId ? null : conn.email?.trim().toLowerCase() || null,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSize: input.data.length,
      note: input.note,
      data: input.data,
    })
    .returning({ id: sharedFiles.id });

  if (recipientUserId) await notifyReceived(recipientUserId, senderUserId, row.id, input.fileName);
  return {
    status: 201 as const,
    id: row.id,
    delivery: recipientUserId ? ('delivered' as const) : conn.email ? ('pending_email' as const) : ('no_email' as const),
    recipientName: conn.name,
    recipientEmail: conn.email ?? null,
  };
}

const metaColumns = {
  id: sharedFiles.id,
  fileName: sharedFiles.fileName,
  mimeType: sharedFiles.mimeType,
  fileSize: sharedFiles.fileSize,
  note: sharedFiles.note,
  createdAt: sharedFiles.createdAt,
  downloadedAt: sharedFiles.downloadedAt,
  senderName: users.displayName,
};

export async function listReceivedFiles(userId: number) {
  requireDb();
  if (!isDbConfigured) {
    return devSharedFiles
      .filter((f) => f.recipientUserId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((f) => ({
        id: f.id,
        fileName: f.fileName,
        mimeType: f.mimeType,
        fileSize: f.fileSize,
        note: f.note,
        createdAt: f.createdAt,
        downloadedAt: f.downloadedAt,
        senderName: 'Friend',
      }));
  }
  return await db
    .select(metaColumns)
    .from(sharedFiles)
    .innerJoin(users, eq(users.id, sharedFiles.senderUserId))
    .where(eq(sharedFiles.recipientUserId, userId))
    .orderBy(desc(sharedFiles.createdAt));
}

export async function listSentFiles(userId: number) {
  requireDb();
  if (!isDbConfigured) {
    return devSharedFiles
      .filter((f) => f.senderUserId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((f) => ({
        id: f.id,
        fileName: f.fileName,
        mimeType: f.mimeType,
        fileSize: f.fileSize,
        note: f.note,
        createdAt: f.createdAt,
        downloadedAt: f.downloadedAt,
        delivered: f.recipientUserId !== null,
        recipientEmail: f.recipientEmail,
        recipientName: f.recipientName,
      }));
  }
  return await db
    .select({
      id: sharedFiles.id,
      fileName: sharedFiles.fileName,
      mimeType: sharedFiles.mimeType,
      fileSize: sharedFiles.fileSize,
      note: sharedFiles.note,
      createdAt: sharedFiles.createdAt,
      downloadedAt: sharedFiles.downloadedAt,
      delivered: sharedFiles.recipientUserId,
      recipientEmail: sharedFiles.recipientEmail,
      recipientName: connections.name,
    })
    .from(sharedFiles)
    .leftJoin(connections, eq(connections.id, sharedFiles.connectionId))
    .where(eq(sharedFiles.senderUserId, userId))
    .orderBy(desc(sharedFiles.createdAt))
    .then((rows) => rows.map((r) => ({ ...r, delivered: r.delivered !== null })));
}

/** Returns file bytes if the user is the sender or the recipient. */
export async function getFileForUser(userId: number, fileId: number) {
  requireDb();
  if (!isDbConfigured) {
    const found = devSharedFiles.find(
      (f) => f.id === fileId && (f.senderUserId === userId || f.recipientUserId === userId),
    );
    if (!found) return null;
    if (found.recipientUserId === userId && !found.downloadedAt) {
      found.downloadedAt = new Date();
    }
    return found;
  }
  const [row] = await db
    .select()
    .from(sharedFiles)
    .where(and(eq(sharedFiles.id, fileId), or(eq(sharedFiles.senderUserId, userId), eq(sharedFiles.recipientUserId, userId))))
    .limit(1);
  if (!row) return null;
  if (row.recipientUserId === userId && !row.downloadedAt) {
    await db.update(sharedFiles).set({ downloadedAt: new Date() }).where(eq(sharedFiles.id, fileId));
  }
  return row;
}

/**
 * Delivers files addressed to this user's verified emails: stored recipient_email matches, or the sender's
 * connection has that email. Idempotent; call after sign-in / linking Google.
 */
export async function claimFilesForUser(userId: number, emails: string[]): Promise<number> {
  requireDb();
  if (!isDbConfigured) return 0;
  if (emails.length === 0) return 0;
  const direct = await db
    .select({ id: sharedFiles.id, senderId: sharedFiles.senderUserId, fileName: sharedFiles.fileName })
    .from(sharedFiles)
    .where(and(inArray(sharedFiles.recipientEmail, emails), isNull(sharedFiles.recipientUserId)));
  const viaConnection = await db
    .select({ id: sharedFiles.id, senderId: sharedFiles.senderUserId, fileName: sharedFiles.fileName })
    .from(sharedFiles)
    .innerJoin(connections, and(eq(sharedFiles.connectionId, connections.id), eq(connections.userId, sharedFiles.senderUserId)))
    .where(and(inArray(connections.email, emails), isNull(sharedFiles.recipientUserId)));
  const seen = new Set<number>();
  const claimable = [...direct, ...viaConnection].filter((f) => {
    if (f.senderId === userId || seen.has(f.id)) return false;
    seen.add(f.id);
    return true;
  });
  for (const f of claimable) {
    await db
      .update(sharedFiles)
      .set({ recipientUserId: userId, recipientEmail: null })
      .where(and(eq(sharedFiles.id, f.id), isNull(sharedFiles.recipientUserId)));
    await notifyReceived(userId, f.senderId, f.id, f.fileName);
  }
  return claimable.length;
}

/** After a connection's email is saved: hand over its undelivered files if that email already has a verified account. */
export async function deliverFilesForConnection(senderUserId: number, connectionId: number): Promise<number> {
  requireDb();
  if (!isDbConfigured) return 0;
  const [conn] = await db
    .select({ email: connections.email, connectedUserId: connections.connectedUserId })
    .from(connections)
    .where(and(eq(connections.id, connectionId), eq(connections.userId, senderUserId)))
    .limit(1);
  if (conn?.connectedUserId && conn.connectedUserId !== senderUserId) {
    const pending = await db
      .select({ id: sharedFiles.id, fileName: sharedFiles.fileName })
      .from(sharedFiles)
      .where(and(eq(sharedFiles.connectionId, connectionId), eq(sharedFiles.senderUserId, senderUserId), isNull(sharedFiles.recipientUserId)));
    for (const p of pending) {
      await db.update(sharedFiles).set({ recipientUserId: conn.connectedUserId, recipientEmail: null }).where(eq(sharedFiles.id, p.id));
      await notifyReceived(conn.connectedUserId, senderUserId, p.id, p.fileName);
    }
    return pending.length;
  }
  if (!conn?.email) return 0;
  const recipientId = await findUserIdByVerifiedIdentity('email', conn.email);
  if (!recipientId || recipientId === senderUserId) return 0;
  return await claimFilesForUser(recipientId, [conn.email.trim().toLowerCase()]);
}
