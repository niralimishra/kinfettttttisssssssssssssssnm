import { and, asc, eq } from 'drizzle-orm';
import { assertDbForWrite, db, isDbConfigured } from '../db/index.ts';
import { connections, importantDates } from '../db/schema.ts';
import { diffCalendarDays, getTodayInIst } from '../shared/festivals.ts';

export type ImportantDateEventType = 'birthday' | 'anniversary' | 'wedding' | 'milestone' | 'custom';

export interface ImportantDateInput {
  connectionId?: number | null;
  title: string;
  eventType?: ImportantDateEventType;
  eventDate: string; // YYYY-MM-DD or MM-DD
  isRecurring?: boolean;
  reminderDays?: number[];
  notes?: string;
  isEnabled?: boolean;
}

interface DevImportantDate {
  id: number;
  userId: number;
  connectionId: number | null;
  title: string;
  eventType: string;
  eventDate: string;
  isRecurring: boolean;
  reminderDays: number[];
  notes: string;
  isEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const devImportantDates: DevImportantDate[] = [];
let nextDevDateId = 1;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Parses YYYY-MM-DD or MM-DD into month/day and optional year.
 */
export function parseMonthDay(dateStr: string): { year: number | null; month: number; day: number } | null {
  const trimmed = dateStr.trim();
  const fullMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (fullMatch) {
    const year = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    const day = Number(fullMatch[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return { year, month, day };
  }
  const shortMatch = /^(\d{2})-(\d{2})$/.exec(trimmed);
  if (shortMatch) {
    const month = Number(shortMatch[1]);
    const day = Number(shortMatch[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return { year: null, month, day };
  }
  return null;
}

/**
 * Resolves the next calendar occurrence date (YYYY-MM-DD) relative to todayIst.
 * Handles leap-year Feb 29 birthdays by mapping to Feb 28 in non-leap years.
 */
export function computeDaysUntilOccurrence(
  dateStr: string,
  options: { isRecurring?: boolean; todayIst?: string } = {},
): { nextDate: string; daysUntil: number; occurrenceYear: number } | null {
  const parsed = parseMonthDay(dateStr);
  if (!parsed) return null;

  const todayIst = options.todayIst ?? getTodayInIst();
  const [todayYear] = todayIst.split('-').map(Number);
  const isRecurring = options.isRecurring ?? true;

  if (!isRecurring && parsed.year !== null) {
    const exactDate = `${parsed.year}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`;
    const daysUntil = diffCalendarDays(todayIst, exactDate);
    return { nextDate: exactDate, daysUntil, occurrenceYear: parsed.year };
  }

  const resolveForYear = (year: number) => {
    const day = parsed.month === 2 && parsed.day === 29 && !isLeapYear(year) ? 28 : parsed.day;
    return `${year}-${String(parsed.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  let candidateDate = resolveForYear(todayYear);
  let daysUntil = diffCalendarDays(todayIst, candidateDate);
  let occurrenceYear = todayYear;

  if (daysUntil < 0) {
    occurrenceYear = todayYear + 1;
    candidateDate = resolveForYear(occurrenceYear);
    daysUntil = diffCalendarDays(todayIst, candidateDate);
  }

  return { nextDate: candidateDate, daysUntil, occurrenceYear };
}

export async function listImportantDates(userId: number) {
  assertDbForWrite();
  const todayIst = getTodayInIst();

  const rows = isDbConfigured
    ? await db
        .select()
        .from(importantDates)
        .where(eq(importantDates.userId, userId))
        .orderBy(asc(importantDates.eventDate))
    : devImportantDates.filter((d) => d.userId === userId);

  return rows
    .map((row) => {
      const countdown = computeDaysUntilOccurrence(row.eventDate, {
        isRecurring: row.isRecurring,
        todayIst,
      });
      return {
        ...row,
        nextDate: countdown?.nextDate ?? null,
        daysUntil: countdown?.daysUntil ?? null,
      };
    })
    .sort((a, b) => (a.daysUntil ?? 9999) - (b.daysUntil ?? 9999));
}

export async function createImportantDate(userId: number, input: ImportantDateInput) {
  assertDbForWrite();
  if (!parseMonthDay(input.eventDate)) {
    return { error: 'Date must be formatted as YYYY-MM-DD or MM-DD.' as const };
  }

  const reminderDays = Array.from(
    new Set((input.reminderDays ?? [7, 3, 1, 0]).filter((d) => Number.isInteger(d) && d >= 0 && d <= 365)),
  ).sort((a, b) => b - a);

  if (!isDbConfigured) {
    const now = new Date();
    const created: DevImportantDate = {
      id: nextDevDateId++,
      userId,
      connectionId: input.connectionId ?? null,
      title: input.title.trim(),
      eventType: input.eventType ?? 'custom',
      eventDate: input.eventDate.trim(),
      isRecurring: input.isRecurring ?? true,
      reminderDays,
      notes: (input.notes ?? '').trim(),
      isEnabled: input.isEnabled ?? true,
      createdAt: now,
      updatedAt: now,
    };
    devImportantDates.push(created);
    return { importantDate: created };
  }

  if (input.connectionId) {
    const [conn] = await db
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.id, input.connectionId), eq(connections.userId, userId)))
      .limit(1);
    if (!conn) return { error: 'Referenced connection not found.' as const };
  }

  const [created] = await db
    .insert(importantDates)
    .values({
      userId,
      connectionId: input.connectionId ?? null,
      title: input.title.trim(),
      eventType: input.eventType ?? 'custom',
      eventDate: input.eventDate.trim(),
      isRecurring: input.isRecurring ?? true,
      reminderDays,
      notes: (input.notes ?? '').trim(),
      isEnabled: input.isEnabled ?? true,
    })
    .returning();

  return { importantDate: created };
}

export async function updateImportantDate(
  userId: number,
  dateId: number,
  input: Partial<ImportantDateInput>,
) {
  assertDbForWrite();
  if (input.eventDate !== undefined && !parseMonthDay(input.eventDate)) {
    return { error: 'Date must be formatted as YYYY-MM-DD or MM-DD.' as const };
  }

  const reminderDays = input.reminderDays
    ? Array.from(new Set(input.reminderDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 365))).sort(
        (a, b) => b - a,
      )
    : undefined;

  if (!isDbConfigured) {
    const existing = devImportantDates.find((d) => d.id === dateId && d.userId === userId);
    if (!existing) return { error: 'Important date not found.' as const };
    if (input.title !== undefined) existing.title = input.title.trim();
    if (input.eventType !== undefined) existing.eventType = input.eventType;
    if (input.eventDate !== undefined) existing.eventDate = input.eventDate.trim();
    if (input.isRecurring !== undefined) existing.isRecurring = input.isRecurring;
    if (reminderDays !== undefined) existing.reminderDays = reminderDays;
    if (input.notes !== undefined) existing.notes = input.notes.trim();
    if (input.isEnabled !== undefined) existing.isEnabled = input.isEnabled;
    if (input.connectionId !== undefined) existing.connectionId = input.connectionId;
    existing.updatedAt = new Date();
    return { importantDate: { ...existing } };
  }

  if (input.connectionId) {
    const [conn] = await db
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.id, input.connectionId), eq(connections.userId, userId)))
      .limit(1);
    if (!conn) return { error: 'Referenced connection not found.' as const };
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.title !== undefined) patch.title = input.title.trim();
  if (input.eventType !== undefined) patch.eventType = input.eventType;
  if (input.eventDate !== undefined) patch.eventDate = input.eventDate.trim();
  if (input.isRecurring !== undefined) patch.isRecurring = input.isRecurring;
  if (reminderDays !== undefined) patch.reminderDays = reminderDays;
  if (input.notes !== undefined) patch.notes = input.notes.trim();
  if (input.isEnabled !== undefined) patch.isEnabled = input.isEnabled;
  if (input.connectionId !== undefined) patch.connectionId = input.connectionId;

  const [updated] = await db
    .update(importantDates)
    .set(patch)
    .where(and(eq(importantDates.id, dateId), eq(importantDates.userId, userId)))
    .returning();

  if (!updated) return { error: 'Important date not found.' as const };
  return { importantDate: updated };
}

export async function deleteImportantDate(userId: number, dateId: number): Promise<boolean> {
  assertDbForWrite();
  if (!isDbConfigured) {
    const idx = devImportantDates.findIndex((d) => d.id === dateId && d.userId === userId);
    if (idx === -1) return false;
    devImportantDates.splice(idx, 1);
    return true;
  }

  const [deleted] = await db
    .delete(importantDates)
    .where(and(eq(importantDates.id, dateId), eq(importantDates.userId, userId)))
    .returning({ id: importantDates.id });

  return Boolean(deleted);
}
