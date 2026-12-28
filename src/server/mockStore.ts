import type { GiftBoundsJson, SceneObjectJson } from '../db/schema.ts';
import type { ActivityType, ThemeMode } from '../shared/models.ts';
import {
  ACTIVITY_BASE_POINTS,
  DAILY_CHECKIN_POINTS_CAP,
  buildGentleReminders,
  computeNextStreak,
  todayIsoDate,
} from './gamification.ts';

interface MockUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  bioNote: string;
  avatarHue: string;
  preferredTheme: string;
  warmthPoints: number;
  currentStreak: number;
  longestStreak: number;
  graceDaysUsed: number;
  lastMeaningfulDate: string | null;
  location: string;
  gender: string;
  age: number | null;
  birthday: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockOccasion {
  id: number;
  slug: string;
  name: string;
  description: string;
  themeKey: string;
  defaultWrappingColor: string;
  defaultRibbonColor: string;
  isActive: boolean;
  sortOrder: number;
}

interface MockConnection {
  id: number;
  userId: number;
  name: string;
  relationship: string;
  avatarColor: string;
  specialDate: string | null;
  specialLabel: string | null;
  checkinCadenceDays: number;
  notes: string;
  isFavorite: boolean;
  lastCheckinAt: Date | null;
  reminderSnoozedUntil: Date | null;
  createdAt: Date;
}

interface MockCheckin {
  id: number;
  userId: number;
  connectionId: number;
  activityType: string;
  note: string;
  pointsAwarded: number;
  checkinDate: string;
  createdAt: Date;
}

interface MockGift {
  id: number;
  userId: number;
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
  createdAt: Date;
  updatedAt: Date;
}

// In-memory store used when PostgreSQL / Cloud SQL env vars are not configured.
const usersStore: MockUser[] = [];
const connectionsStore: MockConnection[] = [];
const checkinsStore: MockCheckin[] = [];
const giftsStore: MockGift[] = [];

const occasionsStore: MockOccasion[] = [
  {
    id: 1,
    slug: 'just-because',
    name: 'Just Because',
    description: 'A small warm gesture for an ordinary day.',
    themeKey: 'cozy',
    defaultWrappingColor: '#c6a0f6',
    defaultRibbonColor: '#f5a97f',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 2,
    slug: 'birthday',
    name: 'Birthday',
    description: 'Celebrate another trip around the sun.',
    themeKey: 'celebration',
    defaultWrappingColor: '#f5bde6',
    defaultRibbonColor: '#eed49f',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 3,
    slug: 'holidays',
    name: 'Winter Holidays',
    description: 'Send a cozy snow-dusted keepsake.',
    themeKey: 'winter_cozy',
    defaultWrappingColor: '#ed8796',
    defaultRibbonColor: '#eed49f',
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 4,
    slug: 'anniversary',
    name: 'Anniversary',
    description: 'Honor a shared milestone and favorite memories.',
    themeKey: 'keepsake',
    defaultWrappingColor: '#8bd5ca',
    defaultRibbonColor: '#f4dbd6',
    isActive: true,
    sortOrder: 4,
  },
  {
    id: 5,
    slug: 'thank-you',
    name: 'Thank You',
    description: 'A thoughtful note of gratitude.',
    themeKey: 'cozy',
    defaultWrappingColor: '#a6da95',
    defaultRibbonColor: '#f5a97f',
    isActive: true,
    sortOrder: 5,
  },
];

let nextUserId = 1;
let nextConnectionId = 1;
let nextCheckinId = 1;
let nextGiftId = 1;

function formatGiftRow(g: MockGift) {
  const conn = g.connectionId
    ? connectionsStore.find((c) => c.id === g.connectionId)
    : undefined;
  const occ = g.occasionId
    ? occasionsStore.find((o) => o.id === g.occasionId)
    : undefined;
  return {
    id: g.id,
    connectionId: g.connectionId,
    connectionName: conn?.name ?? null,
    occasionId: g.occasionId,
    occasionName: occ?.name ?? null,
    title: g.title,
    message: g.message,
    wrappingColor: g.wrappingColor,
    ribbonColor: g.ribbonColor,
    paddingLevel: g.paddingLevel,
    sceneJson: g.sceneJson,
    boundsJson: g.boundsJson,
    status: g.status,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  };
}

export const mockStore = {
  async getOrCreateUser(params: {
    uid: string;
    email: string;
    displayName?: string;
    location?: string;
    gender?: string;
    age?: number | null;
    birthday?: string | null;
    bioNote?: string;
  }) {
    const existing = usersStore.find((u) => u.uid === params.uid);
    if (existing) {
      if (params.email) existing.email = params.email;
      existing.updatedAt = new Date();
      return { ...existing };
    }
    const now = new Date();
    const fallbackName =
      params.displayName?.trim() ||
      (params.email ? params.email.split('@')[0] : 'Friend');
    const created: MockUser = {
      id: nextUserId++,
      uid: params.uid,
      email: params.email,
      displayName: fallbackName,
      bioNote: params.bioNote ?? '',
      avatarHue: 'mauve',
      preferredTheme: 'macchiato',
      warmthPoints: 0,
      currentStreak: 0,
      longestStreak: 0,
      graceDaysUsed: 0,
      lastMeaningfulDate: null,
      location: params.location ?? '',
      gender: params.gender ?? '',
      age: params.age ?? null,
      birthday: params.birthday ?? null,
      createdAt: now,
      updatedAt: now,
    };
    usersStore.push(created);
    return { ...created };
  },

  async updateUserProfile(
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
    },
  ) {
    const user = usersStore.find((u) => u.id === userId);
    if (!user) return undefined;
    if (data.displayName !== undefined) user.displayName = data.displayName;
    if (data.bioNote !== undefined) user.bioNote = data.bioNote;
    if (data.avatarHue !== undefined) user.avatarHue = data.avatarHue;
    if (data.preferredTheme !== undefined) user.preferredTheme = data.preferredTheme;
    if (data.location !== undefined) user.location = data.location;
    if (data.gender !== undefined) user.gender = data.gender;
    if (data.age !== undefined) user.age = data.age;
    if (data.birthday !== undefined) user.birthday = data.birthday;
    user.updatedAt = new Date();
    return { ...user };
  },

  async listOccasions() {
    return occasionsStore.map((o) => ({ ...o }));
  },

  async listConnections(userId: number) {
    const rows = connectionsStore
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return rows.map((row) => ({
      ...row,
      checkinCount: checkinsStore.filter(
        (ci) => ci.userId === userId && ci.connectionId === row.id,
      ).length,
      giftCount: giftsStore.filter(
        (g) => g.userId === userId && g.connectionId === row.id,
      ).length,
    }));
  },

  async getConnectionById(userId: number, connectionId: number) {
    const found = connectionsStore.find(
      (c) => c.userId === userId && c.id === connectionId,
    );
    return found ? { ...found } : null;
  },

  async createConnection(
    userId: number,
    input: {
      name: string;
      relationship: string;
      avatarColor: string;
      specialDate?: string | null;
      specialLabel?: string | null;
      checkinCadenceDays: number;
      notes: string;
    },
  ) {
    const created: MockConnection = {
      id: nextConnectionId++,
      userId,
      name: input.name,
      relationship: input.relationship,
      avatarColor: input.avatarColor,
      specialDate: input.specialDate || null,
      specialLabel: input.specialLabel || null,
      checkinCadenceDays: input.checkinCadenceDays,
      notes: input.notes,
      isFavorite: false,
      lastCheckinAt: null,
      reminderSnoozedUntil: null,
      createdAt: new Date(),
    };
    connectionsStore.push(created);
    return { ...created };
  },

  async updateConnection(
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
    }>,
  ) {
    const conn = connectionsStore.find(
      (c) => c.userId === userId && c.id === connectionId,
    );
    if (!conn) return null;
    Object.assign(conn, input);
    return { ...conn };
  },

  async deleteConnection(userId: number, connectionId: number) {
    const idx = connectionsStore.findIndex(
      (c) => c.userId === userId && c.id === connectionId,
    );
    if (idx === -1) return null;
    const [deleted] = connectionsStore.splice(idx, 1);
    for (let i = checkinsStore.length - 1; i >= 0; i--) {
      if (checkinsStore[i].connectionId === connectionId && checkinsStore[i].userId === userId) {
        checkinsStore.splice(i, 1);
      }
    }
    for (const g of giftsStore) {
      if (g.userId === userId && g.connectionId === connectionId) {
        g.connectionId = null;
      }
    }
    return { ...deleted };
  },

  async snoozeReminder(userId: number, connectionId: number, days = 3) {
    const conn = connectionsStore.find(
      (c) => c.userId === userId && c.id === connectionId,
    );
    if (!conn) return null;
    conn.reminderSnoozedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return { ...conn };
  },

  async setConnectionFavorite(userId: number, connectionId: number, isFavorite: boolean) {
    const conn = connectionsStore.find(
      (c) => c.userId === userId && c.id === connectionId,
    );
    if (!conn) return null;
    conn.isFavorite = isFavorite;
    return { id: conn.id, isFavorite: conn.isFavorite };
  },

  async logMeaningfulCheckin(params: {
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
    const conn = connectionsStore.find(
      (c) => c.userId === params.userId && c.id === params.connectionId,
    );
    if (!conn) return null;

    const today = todayIsoDate();
    const existingForPersonToday = checkinsStore.filter(
      (ci) =>
        ci.userId === params.userId &&
        ci.connectionId === params.connectionId &&
        ci.checkinDate === today,
    );
    const totalEarnedToday = checkinsStore
      .filter((ci) => ci.userId === params.userId && ci.checkinDate === today)
      .reduce((sum, ci) => sum + ci.pointsAwarded, 0);

    const alreadyAwardedTodayForPerson = existingForPersonToday.some(
      (r) => r.pointsAwarded > 0,
    );

    let pointsAwarded = 0;
    let pointNote = '';

    if (alreadyAwardedTodayForPerson) {
      pointNote = `Logged with love. Warmth points for ${conn.name} were already counted today.`;
    } else if (totalEarnedToday >= DAILY_CHECKIN_POINTS_CAP) {
      pointNote =
        'Logged with love. Daily warmth point cap reached to keep focus on real connection.';
    } else {
      const base = ACTIVITY_BASE_POINTS[params.activityType] ?? 10;
      pointsAwarded = Math.min(base, DAILY_CHECKIN_POINTS_CAP - totalEarnedToday);
      pointNote = `+${pointsAwarded} warmth points added.`;
    }

    let finalNote = params.note;
    if (params.activityType === 'file' && params.attachment) {
      const sizeKb = params.attachment.fileSize / 1024;
      const sizeLabel =
        sizeKb >= 1024
          ? `${(sizeKb / 1024).toFixed(1)} MB`
          : `${Math.max(1, Math.round(sizeKb))} KB`;
      finalNote = params.note
        ? `Sent file: ${params.attachment.fileName} (${sizeLabel}) — ${params.note}`
        : `Sent file: ${params.attachment.fileName} (${sizeLabel})`;
    }

    const createdCheckin: MockCheckin = {
      id: nextCheckinId++,
      userId: params.userId,
      connectionId: params.connectionId,
      activityType: params.activityType,
      note: finalNote,
      pointsAwarded,
      checkinDate: today,
      createdAt: new Date(),
    };
    checkinsStore.push(createdCheckin);

    conn.lastCheckinAt = new Date();
    conn.reminderSnoozedUntil = null;

    const userRow = usersStore.find((u) => u.id === params.userId)!;
    const nextStreak = computeNextStreak({
      currentStreak: userRow.currentStreak,
      longestStreak: userRow.longestStreak,
      graceDaysUsed: userRow.graceDaysUsed,
      lastMeaningfulDate: userRow.lastMeaningfulDate,
      activityDate: today,
    });
    userRow.warmthPoints += pointsAwarded;
    userRow.currentStreak = nextStreak.currentStreak;
    userRow.longestStreak = nextStreak.longestStreak;
    userRow.graceDaysUsed = nextStreak.graceDaysUsed;
    userRow.lastMeaningfulDate = nextStreak.lastMeaningfulDate;
    userRow.updatedAt = new Date();

    return {
      checkin: {
        ...createdCheckin,
        connectionName: conn.name,
      },
      profile: { ...userRow },
      feedback: pointNote,
    };
  },

  async listCheckinsForConnection(userId: number, connectionId: number) {
    return checkinsStore
      .filter((ci) => ci.userId === userId && ci.connectionId === connectionId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 30)
      .map((ci) => ({ ...ci }));
  },

  async listGifts(userId: number) {
    return giftsStore
      .filter((g) => g.userId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map(formatGiftRow);
  },

  async getGiftById(userId: number, giftId: number) {
    const found = giftsStore.find((g) => g.userId === userId && g.id === giftId);
    return found ? formatGiftRow(found) : null;
  },

  async createGift(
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
      status: string;
    },
  ) {
    if (input.connectionId) {
      const conn = await mockStore.getConnectionById(userId, input.connectionId);
      if (!conn) return { error: 'Recipient not found.' as const };
    }

    const now = new Date();
    const created: MockGift = {
      id: nextGiftId++,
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
      status: input.status,
      createdAt: now,
      updatedAt: now,
    };
    giftsStore.push(created);

    let rewardFeedback: string | null = null;
    if (
      input.status === 'wrapped' &&
      input.connectionId &&
      input.boundsJson?.direction !== 'received'
    ) {
      const checkinResult = await mockStore.logMeaningfulCheckin({
        userId,
        connectionId: input.connectionId,
        activityType: 'gift',
        note: `Wrapped a 3D gift: "${input.title}"`,
      });
      if (checkinResult) {
        rewardFeedback = checkinResult.feedback;
      }
    }

    return { gift: formatGiftRow(created), rewardFeedback };
  },

  async updateGift(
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
    if (input.connectionId) {
      const conn = await mockStore.getConnectionById(userId, input.connectionId);
      if (!conn) return null;
    }

    const gift = giftsStore.find((g) => g.userId === userId && g.id === giftId);
    if (!gift) return null;
    Object.assign(gift, input, { updatedAt: new Date() });
    return formatGiftRow(gift);
  },

  async deleteGift(userId: number, giftId: number) {
    const idx = giftsStore.findIndex((g) => g.userId === userId && g.id === giftId);
    if (idx === -1) return null;
    const [deleted] = giftsStore.splice(idx, 1);
    return { ...deleted };
  },

  async getDashboardData(userId: number) {
    const profile = usersStore.find((u) => u.id === userId);
    const connRows = connectionsStore
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const weeklyCheckinsCount = checkinsStore.filter(
      (ci) => ci.userId === userId && ci.createdAt.getTime() >= sevenDaysAgoMs,
    ).length;

    const recentCheckins = checkinsStore
      .filter((ci) => ci.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 8)
      .map((ci) => ({
        id: ci.id,
        connectionId: ci.connectionId,
        connectionName:
          connectionsStore.find((c) => c.id === ci.connectionId)?.name ?? 'Friend',
        activityType: ci.activityType,
        note: ci.note,
        pointsAwarded: ci.pointsAwarded,
        checkinDate: ci.checkinDate,
        createdAt: ci.createdAt,
      }));

    const giftRows = giftsStore.filter((g) => g.userId === userId);
    const reminders = buildGentleReminders(connRows);

    return {
      profile: profile ? { ...profile } : undefined,
      stats: {
        connectionsCount: connRows.length,
        checkinsThisWeek: weeklyCheckinsCount,
        giftsCraftedCount: giftRows.length,
        giftsWithRecipientsCount: giftRows.filter((g) => g.connectionId !== null).length,
      },
      reminders,
      recentCheckins,
      connectionsPreview: connRows.slice(0, 6).map((c) => ({ ...c })),
      occasions: occasionsStore.map((o) => ({ ...o })),
    };
  },
};
