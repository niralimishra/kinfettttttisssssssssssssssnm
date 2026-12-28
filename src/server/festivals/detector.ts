import {
  addCalendarDays,
  computeFestivalPhase,
  diffCalendarDays,
  getTodayInIst,
  type FestivalApiResponse,
  type FestivalDataSource,
  type FestivalEvent,
  type FestivalRegion,
  type FestivalSourceStatus,
  type FestivalThemeId,
} from '../../shared/festivals.ts';
import {
  fetchFromGoogleCalendarApi,
  fetchFromGoogleCalendarIcs,
  fetchFromPanchangApi,
  type RawCalendarEvent,
} from './googleCalendar.ts';
import { CURATED_INDIAN_FESTIVALS, matchFestivalRule } from './panchangData.ts';

const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const MANUAL_REFRESH_COOLDOWN_MS = 1000 * 60; // 1 minute

interface MergedFestivalDraft {
  id: string;
  slug: string;
  name: string;
  themeId: FestivalThemeId;
  startDate: string;
  endDate: string;
  isLunar: boolean;
  lunarInfo?: string;
  description: string;
  regions: FestivalRegion[];
  priority: number;
  sources: Set<FestivalDataSource>;
  greeting: string;
  badgeLabel: string;
}

interface FestivalCacheEntry {
  todayIst: string;
  drafts: MergedFestivalDraft[];
  sourceStatus: FestivalSourceStatus;
  cachedAtMs: number;
}

let festivalCache: FestivalCacheEntry | null = null;
let inFlightRefresh: Promise<FestivalCacheEntry> | null = null;
let lastManualRefreshMs = 0;
const ERROR_RETRY_TTL_MS = 1000 * 60 * 30; // 30 minutes when falling back to curated DB

function mergeRawEventsWithCurated(
  rawEvents: RawCalendarEvent[],
  windowStart: string,
  windowEnd: string,
): MergedFestivalDraft[] {
  const drafts: MergedFestivalDraft[] = [];

  // 1. Seed with curated Panchang/lunar database entries overlapping the window
  for (const record of CURATED_INDIAN_FESTIVALS) {
    if (record.endDate < windowStart || record.startDate > windowEnd) continue;
    drafts.push({
      id: record.slug,
      slug: record.slug,
      name: record.name,
      themeId: record.themeId,
      startDate: record.startDate,
      endDate: record.endDate,
      isLunar: record.isLunar,
      lunarInfo: record.lunarInfo,
      description: record.description,
      regions: record.regions,
      priority: record.priority,
      sources: new Set<FestivalDataSource>(['curated_panchang']),
      greeting: record.greeting,
      badgeLabel: record.badgeLabel,
    });
  }

  // 2. Merge live Google Calendar & Panchang API events (deduping by themeId within ±3 days)
  for (const raw of rawEvents) {
    const rule = matchFestivalRule(raw.summary);
    if (!rule) continue;

    const existing = drafts.find((d) => {
      if (d.themeId !== rule.themeId) return false;
      const gapStart = Math.abs(diffCalendarDays(d.startDate, raw.startDate));
      const overlaps = raw.startDate <= addCalendarDays(d.endDate, 2) && raw.endDate >= addCalendarDays(d.startDate, -2);
      return gapStart <= 3 || overlaps;
    });

    if (existing) {
      existing.sources.add(raw.source);
      // Prefer live Google Calendar date when a single-day festival shifts by 1 day due to regional Panchang
      if (
        (raw.source === 'google_calendar_api' || raw.source === 'google_calendar_ics') &&
        existing.startDate === existing.endDate
      ) {
        existing.startDate = raw.startDate;
        existing.endDate = raw.endDate;
      } else if (raw.startDate < existing.startDate) {
        existing.startDate = raw.startDate;
      } else if (raw.endDate > existing.endDate) {
        existing.endDate = raw.endDate;
      }
      if (!existing.description && raw.description) {
        existing.description = raw.description;
      }
    } else {
      drafts.push({
        id: raw.id,
        slug: `${rule.themeId}-${raw.startDate}`,
        name: raw.summary.replace(/\s*\(restricted\)|\s*\(optional\)/gi, '').trim() || rule.canonicalName,
        themeId: rule.themeId,
        startDate: raw.startDate,
        endDate: raw.endDate,
        isLunar: rule.isLunar,
        lunarInfo: rule.isLunar ? 'Lunar calendar observance (Google Calendar)' : undefined,
        description: rule.description,
        regions: rule.regions,
        priority: rule.priority,
        sources: new Set<FestivalDataSource>([raw.source]),
        greeting: rule.greeting,
        badgeLabel: rule.badgeLabel,
      });
    }
  }

  return drafts;
}

async function runRefreshCache(todayIst: string): Promise<FestivalCacheEntry> {
  // Fetch slightly into the past (-4d) for cooldown & multi-day spans, and +45d ahead
  const windowStart = addCalendarDays(todayIst, -4);
  const windowEnd = addCalendarDays(todayIst, 45);

  const gcalApiResult = await fetchFromGoogleCalendarApi({
    timeMinDate: windowStart,
    timeMaxDate: windowEnd,
  });

  let gcalIcsStatus: 'connected' | 'skipped' | 'error' = 'skipped';
  let gcalIcsEvents: RawCalendarEvent[] = [];

  if (gcalApiResult.status !== 'connected') {
    const icsResult = await fetchFromGoogleCalendarIcs({
      timeMinDate: windowStart,
      timeMaxDate: windowEnd,
    });
    gcalIcsStatus = icsResult.status;
    gcalIcsEvents = icsResult.events;
  }

  const panchangResult = await fetchFromPanchangApi({
    timeMinDate: windowStart,
    timeMaxDate: windowEnd,
  });

  const anyLiveConnected =
    gcalApiResult.status === 'connected' ||
    gcalIcsStatus === 'connected' ||
    panchangResult.status === 'connected';

  // Preserve previous live calendar data for today if a manual refresh hits a temporary timeout/429
  if (
    !anyLiveConnected &&
    festivalCache &&
    festivalCache.todayIst === todayIst &&
    (festivalCache.sourceStatus.googleCalendarApi === 'connected' ||
      festivalCache.sourceStatus.googleCalendarIcs === 'connected')
  ) {
    festivalCache = {
      ...festivalCache,
      cachedAtMs: Date.now(),
    };
    return festivalCache;
  }

  const allRawEvents = [
    ...gcalApiResult.events,
    ...gcalIcsEvents,
    ...panchangResult.events,
  ];

  const drafts = mergeRawEventsWithCurated(allRawEvents, windowStart, windowEnd);

  const sourceStatus: FestivalSourceStatus = {
    googleCalendarApi: gcalApiResult.status,
    googleCalendarIcs: gcalIcsStatus,
    panchangApi: panchangResult.status,
    curatedFallback: 'active',
    lastSyncedAt: new Date().toISOString(),
    cacheTtlMinutes: Math.round((anyLiveConnected ? CACHE_TTL_MS : ERROR_RETRY_TTL_MS) / 60000),
    timezone: 'Asia/Kolkata',
  };

  festivalCache = {
    todayIst,
    drafts,
    sourceStatus,
    cachedAtMs: Date.now(),
  };

  return festivalCache;
}

async function refreshCache(todayIst: string): Promise<FestivalCacheEntry> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = runRefreshCache(todayIst).finally(() => {
    inFlightRefresh = null;
  });
  return inFlightRefresh;
}

function hydrateEvent(draft: MergedFestivalDraft, todayIst: string): FestivalEvent {
  const isOngoing = todayIst >= draft.startDate && todayIst <= draft.endDate;
  const daysRemaining = isOngoing
    ? 0
    : draft.startDate > todayIst
      ? diffCalendarDays(todayIst, draft.startDate)
      : 0;
  const daysSinceEnd =
    !isOngoing && draft.endDate < todayIst
      ? diffCalendarDays(draft.endDate, todayIst)
      : 0;

  const { phase, intensity } = computeFestivalPhase({
    daysRemaining,
    isOngoing,
    daysSinceEnd,
  });

  return {
    id: draft.id,
    slug: draft.slug,
    name: draft.name,
    themeId: draft.themeId,
    startDate: draft.startDate,
    endDate: draft.endDate,
    isMultiDay: draft.endDate > draft.startDate,
    isLunar: draft.isLunar,
    lunarInfo: draft.lunarInfo,
    description: draft.description,
    regions: draft.regions,
    priority: draft.priority,
    sources: Array.from(draft.sources),
    greeting: draft.greeting,
    badgeLabel: draft.badgeLabel,
    daysRemaining,
    isOngoing,
    daysSinceEnd,
    phase,
    intensity,
  };
}

function matchesRegion(event: FestivalEvent, region: FestivalRegion): boolean {
  if (region === 'all') return true;
  return event.regions.includes('all') || event.regions.includes(region);
}

function computePriorityScore(event: FestivalEvent, region: FestivalRegion): number {
  let score = event.priority;
  if (region !== 'all' && event.regions.includes(region) && event.regions[0] === region) {
    // Boost festivals whose primary region matches the user's preference (e.g. Durga Puja in East)
    score += 20;
  }
  return score;
}

/**
 * Selects the single highest-priority active festival following NavPal's activation rules:
 * 1. Ongoing festivals win first (breaking overlaps by regional preference + priority).
 * 2. Upcoming festivals within 30 days win next, grouped by phase proximity (7d > 15d > 30d).
 * 3. Recently concluded festivals (1-3 days ago) gently transition back in cooldown phase.
 */
function pickActiveFestival(events: FestivalEvent[], region: FestivalRegion): FestivalEvent | null {
  const relevant = events.filter((e) => e.phase !== 'none' && matchesRegion(e, region));
  if (relevant.length === 0) return null;

  const ongoing = relevant
    .filter((e) => e.phase === 'celebration')
    .sort((a, b) => computePriorityScore(b, region) - computePriorityScore(a, region));
  if (ongoing.length > 0) return ongoing[0];

  const byPhaseOrder: Array<FestivalEvent['phase']> = ['full', 'emerging', 'anticipation', 'cooldown'];
  for (const targetPhase of byPhaseOrder) {
    const candidates = relevant
      .filter((e) => e.phase === targetPhase)
      .sort((a, b) => {
        if (targetPhase === 'cooldown') {
          if (a.daysSinceEnd !== b.daysSinceEnd) return a.daysSinceEnd - b.daysSinceEnd;
        } else {
          if (a.daysRemaining !== b.daysRemaining) return a.daysRemaining - b.daysRemaining;
        }
        return computePriorityScore(b, region) - computePriorityScore(a, region);
      });
    if (candidates.length > 0) return candidates[0];
  }

  return null;
}

export async function getFestivalState(params: {
  region?: FestivalRegion;
  forceRefresh?: boolean;
}): Promise<FestivalApiResponse> {
  const region: FestivalRegion = params.region ?? 'all';
  const todayIst = getTodayInIst();

  const effectiveTtlMs =
    festivalCache &&
    (festivalCache.sourceStatus.googleCalendarApi === 'connected' ||
      festivalCache.sourceStatus.googleCalendarIcs === 'connected' ||
      festivalCache.sourceStatus.panchangApi === 'connected')
      ? CACHE_TTL_MS
      : ERROR_RETRY_TTL_MS;

  const cacheExpired =
    !festivalCache ||
    festivalCache.todayIst !== todayIst ||
    Date.now() - festivalCache.cachedAtMs > effectiveTtlMs;

  const canForceRefresh =
    Boolean(params.forceRefresh) && Date.now() - lastManualRefreshMs > MANUAL_REFRESH_COOLDOWN_MS;

  if (canForceRefresh) {
    lastManualRefreshMs = Date.now();
  }

  const entry = cacheExpired || canForceRefresh ? await refreshCache(todayIst) : festivalCache!;

  const hydrated = entry.drafts
    .map((d) => hydrateEvent(d, todayIst))
    .filter((e) => matchesRegion(e, region));

  const activeFestival = pickActiveFestival(hydrated, region);

  const upcomingFestivals = hydrated
    .filter((e) => e.isOngoing || (e.daysRemaining > 0 && e.daysRemaining <= 45))
    .sort((a, b) => {
      if (a.isOngoing && !b.isOngoing) return -1;
      if (!a.isOngoing && b.isOngoing) return 1;
      if (a.daysRemaining !== b.daysRemaining) return a.daysRemaining - b.daysRemaining;
      return computePriorityScore(b, region) - computePriorityScore(a, region);
    })
    .slice(0, 6);

  const recentFestival =
    hydrated
      .filter((e) => e.phase === 'cooldown')
      .sort((a, b) => a.daysSinceEnd - b.daysSinceEnd)[0] ?? null;

  // Gift window: ongoing, up to 10 days after it ended (late gifts), or up to 30 days ahead. One per theme.
  const rank = (e: FestivalEvent) => (e.isOngoing ? 0 : e.daysSinceEnd > 0 ? 1 : 2);
  const giftFestivals: FestivalEvent[] = [];
  for (const e of hydrated
    .filter((e) => e.isOngoing || (e.daysSinceEnd >= 1 && e.daysSinceEnd <= 10) || (e.daysRemaining > 0 && e.daysRemaining <= 30))
    .sort((a, b) => rank(a) - rank(b) || a.daysSinceEnd - b.daysSinceEnd || a.daysRemaining - b.daysRemaining)) {
    if (!giftFestivals.some((g) => g.themeId === e.themeId)) giftFestivals.push(e);
  }

  return {
    timezone: 'Asia/Kolkata',
    todayIst,
    region,
    activeFestival,
    upcomingFestivals,
    recentFestival,
    giftFestivals,
    sourceStatus: entry.sourceStatus,
  };
}
