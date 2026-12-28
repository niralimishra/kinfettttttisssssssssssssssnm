import type { ActivityType, GentleReminder } from '../shared/models.ts';

export const ACTIVITY_BASE_POINTS: Record<ActivityType, number> = {
  message: 10,
  call: 18,
  visit: 25,
  occasion: 22,
  gift: 20,
  file: 35,
};

export const DAILY_CHECKIN_POINTS_CAP = 100;
export const GRACE_DAYS_LIMIT = 2;

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysBetweenIsoDates(fromDate: string, toDate: string): number {
  const from = new Date(`${fromDate}T00:00:00Z`).getTime();
  const to = new Date(`${toDate}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((to - from) / (1000 * 60 * 60 * 24)));
}

/**
 * Computes forgiving streak progression without harsh penalties.
 * Allows up to 2 grace days between meaningful interactions while preserving momentum.
 */
export function computeNextStreak(params: {
  currentStreak: number;
  longestStreak: number;
  graceDaysUsed: number;
  lastMeaningfulDate: string | null;
  activityDate: string;
}): {
  currentStreak: number;
  longestStreak: number;
  graceDaysUsed: number;
  lastMeaningfulDate: string;
} {
  const { currentStreak, longestStreak, graceDaysUsed, lastMeaningfulDate, activityDate } = params;

  if (!lastMeaningfulDate) {
    const next = 1;
    return {
      currentStreak: next,
      longestStreak: Math.max(longestStreak, next),
      graceDaysUsed: 0,
      lastMeaningfulDate: activityDate,
    };
  }

  const gap = daysBetweenIsoDates(lastMeaningfulDate, activityDate);

  if (gap === 0) {
    return {
      currentStreak: Math.max(1, currentStreak),
      longestStreak: Math.max(longestStreak, Math.max(1, currentStreak)),
      graceDaysUsed,
      lastMeaningfulDate,
    };
  }

  if (gap === 1) {
    const next = currentStreak + 1;
    return {
      currentStreak: next,
      longestStreak: Math.max(longestStreak, next),
      graceDaysUsed: 0,
      lastMeaningfulDate: activityDate,
    };
  }

  const missedDays = gap - 1;
  if (missedDays <= GRACE_DAYS_LIMIT) {
    const next = currentStreak + 1;
    return {
      currentStreak: next,
      longestStreak: Math.max(longestStreak, next),
      graceDaysUsed: Math.min(GRACE_DAYS_LIMIT, missedDays),
      lastMeaningfulDate: activityDate,
    };
  }

  // Gentle restart: never guilt-trip, keep a warm foundation of 1 for reaching back out
  return {
    currentStreak: 1,
    longestStreak: Math.max(longestStreak, currentStreak, 1),
    graceDaysUsed: 0,
    lastMeaningfulDate: activityDate,
  };
}

/**
 * Generates respectful, non-repetitive, non-guilt reminders derived from connections.
 */
export function buildGentleReminders(
  rows: Array<{
    id: number;
    name: string;
    relationship: string;
    avatarColor: string;
    specialDate: string | null;
    specialLabel: string | null;
    checkinCadenceDays: number;
    lastCheckinAt: Date | null;
    reminderSnoozedUntil: Date | null;
    createdAt: Date;
  }>,
): GentleReminder[] {
  const now = new Date();
  const reminders: GentleReminder[] = [];

  for (const c of rows) {
    if (c.reminderSnoozedUntil && c.reminderSnoozedUntil.getTime() > now.getTime()) {
      continue;
    }

    // Check upcoming special date within 14 days (supports YYYY-MM-DD or MM-DD)
    if (c.specialDate) {
      const normalized = c.specialDate.length === 10 ? c.specialDate.slice(5) : c.specialDate;
      const parts = normalized.split('-');
      if (parts.length === 2) {
        const month = Number(parts[0]) - 1;
        const day = Number(parts[1]);
        if (!Number.isNaN(month) && !Number.isNaN(day)) {
          const candidate = new Date(Date.UTC(now.getUTCFullYear(), month, day));
          if (candidate.getTime() < now.getTime() - 24 * 60 * 60 * 1000) {
            candidate.setUTCFullYear(now.getUTCFullYear() + 1);
          }
          const daysUntil = Math.ceil((candidate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          if (daysUntil >= 0 && daysUntil <= 14) {
            const label = c.specialLabel || 'special day';
            reminders.push({
              connectionId: c.id,
              connectionName: c.name,
              relationship: c.relationship,
              avatarColor: c.avatarColor,
              daysSinceLast: daysUntil,
              kind: 'occasion',
              specialLabel: label,
              message:
                daysUntil === 0
                  ? `Today is ${c.name}'s ${label.toLowerCase()}. A warm wish or little gift could brighten their day.`
                  : `${c.name}'s ${label.toLowerCase()} is coming up in ${daysUntil} day${daysUntil === 1 ? '' : 's'}. Maybe plan a thoughtful surprise.`,
            });
            continue;
          }
        }
      }
    }

    const referenceDate = c.lastCheckinAt ?? c.createdAt;
    const daysSince = Math.floor((now.getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24));

    if (!c.lastCheckinAt) {
      reminders.push({
        connectionId: c.id,
        connectionName: c.name,
        relationship: c.relationship,
        avatarColor: c.avatarColor,
        daysSinceLast: null,
        kind: 'welcome',
        message: `Maybe send ${c.name} a little hello when you have a quiet moment.`,
      });
    } else if (daysSince >= c.checkinCadenceDays) {
      const variants = [
        `You haven't checked in on ${c.name} in a while. A short note can mean a lot.`,
        `Someone special like ${c.name} might love a little surprise today.`,
        `It's been ${daysSince} days since you last connected with ${c.name}. No rush — say hi whenever it feels right.`,
      ];
      const message = variants[c.id % variants.length];
      reminders.push({
        connectionId: c.id,
        connectionName: c.name,
        relationship: c.relationship,
        avatarColor: c.avatarColor,
        daysSinceLast: daysSince,
        kind: 'checkin',
        message,
      });
    }
  }

  return reminders.slice(0, 4);
}
