import { and, eq, gte, isNotNull, lte, ne } from 'drizzle-orm';
import { db, isDbConfigured } from '../db/index.ts';
import {
  connections,
  festivalEvents,
  festivalSyncLogs,
  importantDates,
  userPreferences,
  users,
} from '../db/schema.ts';
import { addCalendarDays, diffCalendarDays, getTodayInIst, type FestivalRegion } from '../shared/festivals.ts';
import { getFestivalState } from './festivals/detector.ts';
import { computeDaysUntilOccurrence } from './importantDatesService.ts';
import { createNotification, getNotificationPreferences } from './notificationService.ts';

function formatBirthdayMessage(displayName: string, daysUntil: number): { title: string; message: string } {
  if (daysUntil === 0) {
    return {
      title: `Today is ${displayName}'s birthday`,
      message: `Send warm wishes or wrap a custom 3D gift for ${displayName} today.`,
    };
  }
  if (daysUntil === 1) {
    return {
      title: `${displayName}'s birthday is tomorrow`,
      message: `Just 1 day left to craft a thoughtful gift or message for ${displayName}.`,
    };
  }
  return {
    title: `${displayName}'s birthday in ${daysUntil} days`,
    message: `Mark your calendar — ${displayName}'s birthday is coming up in ${daysUntil} days.`,
  };
}

function formatFestivalMessage(festivalName: string, daysUntil: number, isOngoing: boolean): { title: string; message: string } {
  if (isOngoing || daysUntil === 0) {
    return {
      title: `${festivalName} is here`,
      message: `Wishing you joy this ${festivalName}! Open Gift Studio to send a festive keepsake to someone you care about.`,
    };
  }
  if (daysUntil === 1) {
    return {
      title: `${festivalName} starts tomorrow`,
      message: `Prepare a warm festive greeting or custom gift for ${festivalName}.`,
    };
  }
  return {
    title: `${festivalName} in ${daysUntil} days`,
    message: `${festivalName} is ${daysUntil} days away. Start crafting a heartfelt gift early in Gift Studio.`,
  };
}

/**
 * Exports pure idempotency key helpers so tests can verify duplicate-prevention deterministically.
 */
export function buildBirthdayIdempotencyKey(
  occurrenceYear: number,
  birthdayUserId: number,
  recipientUserId: number,
  daysUntil: number,
): string {
  return `bday:${occurrenceYear}:${birthdayUserId}:${recipientUserId}:${daysUntil}d`;
}

export function buildFestivalIdempotencyKey(
  slug: string,
  startDate: string,
  recipientUserId: number,
  daysUntil: number,
): string {
  return `fest:${slug}:${startDate}:${recipientUserId}:${daysUntil}d`;
}

export function buildImportantDateIdempotencyKey(
  occurrenceYear: number,
  dateId: number,
  recipientUserId: number,
  daysUntil: number,
): string {
  return `impdate:${occurrenceYear}:${dateId}:${recipientUserId}:${daysUntil}d`;
}

/**
 * Scans all active users with birthdays visible to connections and creates idempotent
 * birthday reminders at each recipient's configured intervals (default: 7, 3, 1, 0 days).
 */
export async function runBirthdayReminderScan(todayIst = getTodayInIst()): Promise<{
  scannedUsers: number;
  notificationsCreated: number;
  skipped: number;
}> {
  if (!isDbConfigured) {
    return { scannedUsers: 0, notificationsCreated: 0, skipped: 0 };
  }

  const birthdayUsers = await db
    .select({
      id: users.id,
      displayName: users.displayName,
      birthday: users.birthday,
      birthdayVisibility: users.birthdayVisibility,
    })
    .from(users)
    .where(
      and(
        eq(users.accountStatus, 'active'),
        isNotNull(users.birthday),
        ne(users.birthdayVisibility, 'private'),
      ),
    );

  let notificationsCreated = 0;
  let skipped = 0;

  for (const bdayUser of birthdayUsers) {
    if (!bdayUser.birthday) continue;
    const countdown = computeDaysUntilOccurrence(bdayUser.birthday, {
      isRecurring: true,
      todayIst,
    });
    if (!countdown || countdown.daysUntil < 0 || countdown.daysUntil > 30) continue;

    // Notify accepted mutual registered connections
    const recipientRows = await db
      .select({ recipientUserId: connections.userId })
      .from(connections)
      .where(
        and(
          eq(connections.connectedUserId, bdayUser.id),
          eq(connections.isRegisteredUser, true),
          eq(connections.status, 'accepted'),
        ),
      );

    for (const rec of recipientRows) {
      if (rec.recipientUserId === bdayUser.id) continue;
      const prefs = await getNotificationPreferences(rec.recipientUserId);
      if (!prefs.birthdayEnabled) {
        skipped++;
        continue;
      }
      const intervals = prefs.birthdayIntervalsJson ?? [7, 3, 1, 0];
      if (!intervals.includes(countdown.daysUntil)) continue;

      const copy = formatBirthdayMessage(bdayUser.displayName || 'Your friend', countdown.daysUntil);
      const idempotencyKey = buildBirthdayIdempotencyKey(
        countdown.occurrenceYear,
        bdayUser.id,
        rec.recipientUserId,
        countdown.daysUntil,
      );

      const res = await createNotification({
        recipientUserId: rec.recipientUserId,
        senderUserId: bdayUser.id,
        type: 'birthday',
        title: copy.title,
        message: copy.message,
        relatedEntityType: 'user',
        relatedEntityId: bdayUser.id,
        idempotencyKey,
        metadata: {
          daysUntil: countdown.daysUntil,
          birthdayDate: countdown.nextDate,
          timezone: 'Asia/Kolkata',
        },
      });
      if (res.skipped) skipped++;
      else notificationsCreated++;
    }
  }

  return { scannedUsers: birthdayUsers.length, notificationsCreated, skipped };
}

/**
 * Syncs Indian festivals from NavPal's existing detector (Google Calendar API/ICS + Panchang)
 * into PostgreSQL `festival_events` and records a `festival_sync_logs` audit row.
 */
export async function syncFestivalsToDb(options: { forceRefresh?: boolean } = {}): Promise<{
  synced: number;
  source: string;
  status: 'success' | 'fallback' | 'error';
}> {
  const startedAt = new Date();
  try {
    const state = await getFestivalState({
      region: 'all',
      forceRefresh: Boolean(options.forceRefresh),
    });

    const events = [
      ...(state.activeFestival ? [state.activeFestival] : []),
      ...state.upcomingFestivals,
      ...(state.recentFestival ? [state.recentFestival] : []),
    ];

    const deduped = new Map(events.map((e) => [e.slug, e]));
    const liveConnected =
      state.sourceStatus.googleCalendarApi === 'connected' ||
      state.sourceStatus.googleCalendarIcs === 'connected' ||
      state.sourceStatus.panchangApi === 'connected';
    const sourceLabel = state.sourceStatus.googleCalendarApi === 'connected'
      ? 'google_calendar_api'
      : state.sourceStatus.googleCalendarIcs === 'connected'
        ? 'google_calendar_ics'
        : state.sourceStatus.panchangApi === 'connected'
          ? 'panchang_api'
          : 'curated_panchang';

    if (!isDbConfigured) {
      return {
        synced: deduped.size,
        source: sourceLabel,
        status: liveConnected ? 'success' : 'fallback',
      };
    }

    const now = new Date();
    for (const ev of deduped.values()) {
      await db
        .insert(festivalEvents)
        .values({
          slug: ev.slug,
          name: ev.name,
          themeId: ev.themeId,
          startDate: ev.startDate,
          endDate: ev.endDate,
          region: ev.regions[0] ?? 'all',
          regionsJson: ev.regions,
          isLunar: ev.isLunar,
          lunarInfo: ev.lunarInfo ?? null,
          description: ev.description,
          greeting: ev.greeting,
          badgeLabel: ev.badgeLabel,
          priority: ev.priority,
          source: ev.sources.join(','),
          isActive: true,
          syncedAt: now,
        })
        .onConflictDoUpdate({
          target: festivalEvents.slug,
          set: {
            name: ev.name,
            themeId: ev.themeId,
            startDate: ev.startDate,
            endDate: ev.endDate,
            region: ev.regions[0] ?? 'all',
            regionsJson: ev.regions,
            isLunar: ev.isLunar,
            lunarInfo: ev.lunarInfo ?? null,
            description: ev.description,
            greeting: ev.greeting,
            badgeLabel: ev.badgeLabel,
            priority: ev.priority,
            source: ev.sources.join(','),
            isActive: true,
            syncedAt: now,
          },
        });
    }

    await db.insert(festivalSyncLogs).values({
      source: sourceLabel,
      status: liveConnected ? 'success' : 'fallback',
      eventsCount: deduped.size,
      errorMessage: null,
      startedAt,
      completedAt: new Date(),
    });

    return {
      synced: deduped.size,
      source: sourceLabel,
      status: liveConnected ? 'success' : 'fallback',
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Festival sync failed';
    if (isDbConfigured) {
      await db
        .insert(festivalSyncLogs)
        .values({
          source: 'detector',
          status: 'error',
          eventsCount: 0,
          errorMessage: errorMessage.slice(0, 500),
          startedAt,
          completedAt: new Date(),
        })
        .catch(() => {});
    }
    return { synced: 0, source: 'detector', status: 'error' };
  }
}

function matchesUserRegion(regions: string[], preferredRegion: string): boolean {
  if (!preferredRegion || preferredRegion === 'all') return true;
  return regions.includes('all') || regions.includes(preferredRegion as FestivalRegion);
}

/**
 * Generates idempotent festival reminders (7, 3, 1, 0 days before) respecting each user's regional preferences.
 */
export async function runFestivalReminderScan(todayIst = getTodayInIst()): Promise<{
  festivalsChecked: number;
  notificationsCreated: number;
  skipped: number;
}> {
  if (!isDbConfigured) {
    return { festivalsChecked: 0, notificationsCreated: 0, skipped: 0 };
  }

  const maxDate = addCalendarDays(todayIst, 30);
  const upcomingRows = await db
    .select()
    .from(festivalEvents)
    .where(
      and(
        eq(festivalEvents.isActive, true),
        gte(festivalEvents.endDate, todayIst),
        lte(festivalEvents.startDate, maxDate),
      ),
    );

  if (upcomingRows.length === 0) {
    return { festivalsChecked: 0, notificationsCreated: 0, skipped: 0 };
  }

  const activeUsers = await db
    .select({
      id: users.id,
      preferredRegion: users.preferredRegion,
      prefRegionOverride: userPreferences.preferredFestivalRegion,
    })
    .from(users)
    .leftJoin(userPreferences, eq(userPreferences.userId, users.id))
    .where(eq(users.accountStatus, 'active'));

  let notificationsCreated = 0;
  let skipped = 0;

  for (const festival of upcomingRows) {
    const isOngoing = todayIst >= festival.startDate && todayIst <= festival.endDate;
    const daysUntil = isOngoing ? 0 : diffCalendarDays(todayIst, festival.startDate);
    if (daysUntil < 0) continue;

    for (const user of activeUsers) {
      const region = user.prefRegionOverride ?? user.preferredRegion ?? 'all';
      if (!matchesUserRegion(festival.regionsJson ?? ['all'], region)) continue;

      const prefs = await getNotificationPreferences(user.id);
      if (!prefs.festivalEnabled) {
        skipped++;
        continue;
      }
      const intervals = prefs.festivalIntervalsJson ?? [7, 3, 1, 0];
      if (!intervals.includes(daysUntil)) continue;

      const copy = formatFestivalMessage(festival.name, daysUntil, isOngoing);
      const idempotencyKey = buildFestivalIdempotencyKey(
        festival.slug,
        festival.startDate,
        user.id,
        daysUntil,
      );

      const res = await createNotification({
        recipientUserId: user.id,
        type: 'festival',
        title: copy.title,
        message: copy.message,
        relatedEntityType: 'festival',
        relatedEntityId: festival.slug,
        idempotencyKey,
        metadata: {
          themeId: festival.themeId,
          startDate: festival.startDate,
          endDate: festival.endDate,
          daysUntil,
          isLunar: festival.isLunar,
          timezone: 'Asia/Kolkata',
        },
      });
      if (res.skipped) skipped++;
      else notificationsCreated++;
    }
  }

  return { festivalsChecked: upcomingRows.length, notificationsCreated, skipped };
}

/**
 * Scans saved important_dates and sends idempotent reminders for configured reminderDays offsets.
 */
export async function runImportantDateReminderScan(todayIst = getTodayInIst()): Promise<{
  datesScanned: number;
  notificationsCreated: number;
  skipped: number;
}> {
  if (!isDbConfigured) {
    return { datesScanned: 0, notificationsCreated: 0, skipped: 0 };
  }

  const rows = await db
    .select()
    .from(importantDates)
    .where(eq(importantDates.isEnabled, true));

  let notificationsCreated = 0;
  let skipped = 0;

  for (const row of rows) {
    const countdown = computeDaysUntilOccurrence(row.eventDate, {
      isRecurring: row.isRecurring,
      todayIst,
    });
    if (!countdown || countdown.daysUntil < 0) continue;

    const intervals = Array.isArray(row.reminderDays) && row.reminderDays.length > 0
      ? row.reminderDays
      : [7, 3, 1, 0];

    if (!intervals.includes(countdown.daysUntil)) continue;

    const title =
      countdown.daysUntil === 0
        ? `Today: ${row.title}`
        : countdown.daysUntil === 1
          ? `Tomorrow: ${row.title}`
          : `${row.title} in ${countdown.daysUntil} days`;

    const res = await createNotification({
      recipientUserId: row.userId,
      type: 'important_date',
      title,
      message: row.notes || `A gentle reminder about "${row.title}" (${countdown.nextDate}).`,
      relatedEntityType: 'important_date',
      relatedEntityId: row.id,
      idempotencyKey: buildImportantDateIdempotencyKey(
        countdown.occurrenceYear,
        row.id,
        row.userId,
        countdown.daysUntil,
      ),
      metadata: {
        eventType: row.eventType,
        nextDate: countdown.nextDate,
        daysUntil: countdown.daysUntil,
      },
    });
    if (res.skipped) skipped++;
    else notificationsCreated++;
  }

  return { datesScanned: rows.length, notificationsCreated, skipped };
}

/**
 * Generates gentle overdue check-in notifications respecting snooze timestamps and user prefs.
 */
export async function runCheckinReminderScan(todayIst = getTodayInIst()): Promise<{
  connectionsChecked: number;
  notificationsCreated: number;
}> {
  if (!isDbConfigured) {
    return { connectionsChecked: 0, notificationsCreated: 0 };
  }

  const now = new Date();
  const rows = await db
    .select()
    .from(connections)
    .where(eq(connections.status, 'accepted'));

  let notificationsCreated = 0;

  for (const conn of rows) {
    if (conn.reminderSnoozedUntil && conn.reminderSnoozedUntil > now) continue;
    const referenceMs = conn.lastCheckinAt ? conn.lastCheckinAt.getTime() : conn.createdAt.getTime();
    const daysSince = Math.floor((now.getTime() - referenceMs) / (1000 * 60 * 60 * 24));
    if (daysSince < conn.checkinCadenceDays) continue;

    const res = await createNotification({
      recipientUserId: conn.userId,
      type: 'checkin',
      title: `Catch up with ${conn.name}`,
      message: `It's been ${daysSince} days since your last check-in with ${conn.name}. A quick hello goes a long way.`,
      relatedEntityType: 'connection',
      relatedEntityId: conn.id,
      idempotencyKey: `checkin:${todayIst}:${conn.userId}:${conn.id}`,
      attemptPush: false,
      metadata: { daysSince },
    });
    if (!res.skipped) notificationsCreated++;
  }

  return { connectionsChecked: rows.length, notificationsCreated };
}
