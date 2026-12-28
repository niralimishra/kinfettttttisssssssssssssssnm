export type FestivalThemeId =
  | 'default'
  | 'diwali'
  | 'holi'
  | 'spring'
  | 'navratri'
  | 'durga_puja'
  | 'ganesh_chaturthi'
  | 'janmashtami'
  | 'raksha_bandhan'
  | 'eid'
  | 'christmas'
  | 'makar_sankranti'
  | 'onam'
  | 'shivaratri'
  | 'valentines';

export type FestivalRegion = 'all' | 'north' | 'east' | 'west' | 'south';

export type FestivalPhase =
  | 'none'
  | 'anticipation' // 16-30 days before
  | 'emerging'     // 8-15 days before
  | 'full'         // 1-7 days before
  | 'celebration'  // Festival day(s)
  | 'cooldown';    // 1-3 days after

export type FestivalUserPreference = 'auto' | FestivalThemeId;

export type FestivalDataSource =
  | 'google_calendar_api'
  | 'google_calendar_ics'
  | 'panchang_api'
  | 'curated_panchang';

export interface FestivalEvent {
  id: string;
  slug: string;
  name: string;
  themeId: FestivalThemeId;
  /** Start date in YYYY-MM-DD (Asia/Kolkata calendar date) */
  startDate: string;
  /** Inclusive end date in YYYY-MM-DD (Asia/Kolkata calendar date) */
  endDate: string;
  isMultiDay: boolean;
  isLunar: boolean;
  lunarInfo?: string;
  description: string;
  regions: FestivalRegion[];
  priority: number;
  sources: FestivalDataSource[];
  greeting: string;
  badgeLabel: string;
  /** Computed relative to today in Asia/Kolkata */
  daysRemaining: number;
  /** True when today falls within [startDate, endDate] inclusive */
  isOngoing: boolean;
  /** Days since endDate when recently passed (0 if ongoing/future) */
  daysSinceEnd: number;
  phase: FestivalPhase;
  /** 0..1 visual intensity scalar */
  intensity: number;
}

export interface FestivalSourceStatus {
  googleCalendarApi: 'connected' | 'not_configured' | 'error';
  googleCalendarIcs: 'connected' | 'skipped' | 'error';
  panchangApi: 'connected' | 'not_configured' | 'error';
  curatedFallback: 'active';
  lastSyncedAt: string;
  cacheTtlMinutes: number;
  timezone: 'Asia/Kolkata';
}

export interface FestivalApiResponse {
  timezone: 'Asia/Kolkata';
  todayIst: string;
  region: FestivalRegion;
  activeFestival: FestivalEvent | null;
  upcomingFestivals: FestivalEvent[];
  recentFestival: FestivalEvent | null;
  /**
   * Festivals relevant for gift-making: happening now, ended within the last 10 days (late gifts),
   * or starting within the next 30 days. One entry per theme, ordered ongoing → recent → soonest.
   */
  giftFestivals?: FestivalEvent[];
  sourceStatus: FestivalSourceStatus;
}

export const FESTIVAL_TIMEZONE = 'Asia/Kolkata' as const;

export const REGION_OPTIONS: Array<{ value: FestivalRegion; label: string }> = [
  { value: 'all', label: 'All India' },
  { value: 'north', label: 'North India' },
  { value: 'east', label: 'East & Bengal' },
  { value: 'west', label: 'West India' },
  { value: 'south', label: 'South India' },
];

/**
 * Returns today's date in Asia/Kolkata formatted as YYYY-MM-DD.
 */
export function getTodayInIst(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: FESTIVAL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Exact calendar day difference between two YYYY-MM-DD dates (b - a).
 */
export function diffCalendarDays(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

export function addCalendarDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatIstDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: FESTIVAL_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function computeFestivalPhase(params: {
  daysRemaining: number;
  isOngoing: boolean;
  daysSinceEnd: number;
}): { phase: FestivalPhase; intensity: number } {
  const { daysRemaining, isOngoing, daysSinceEnd } = params;
  if (isOngoing) {
    return { phase: 'celebration', intensity: 1 };
  }
  if (daysRemaining > 0 && daysRemaining <= 7) {
    // 7 days -> 0.72, 1 day -> 0.96
    const intensity = Math.min(0.98, 0.7 + (8 - daysRemaining) * 0.04);
    return { phase: 'full', intensity };
  }
  if (daysRemaining >= 8 && daysRemaining <= 15) {
    return { phase: 'emerging', intensity: 0.52 };
  }
  if (daysRemaining >= 16 && daysRemaining <= 30) {
    return { phase: 'anticipation', intensity: 0.28 };
  }
  if (daysSinceEnd >= 1 && daysSinceEnd <= 3) {
    return { phase: 'cooldown', intensity: Math.max(0.15, 0.5 - daysSinceEnd * 0.12) };
  }
  return { phase: 'none', intensity: 0 };
}

export function formatCountdownLabel(event: Pick<FestivalEvent, 'isOngoing' | 'daysRemaining' | 'daysSinceEnd'>): string {
  if (event.isOngoing) return 'Happening today';
  if (event.daysRemaining === 1) return 'Tomorrow';
  if (event.daysRemaining > 1) return `In ${event.daysRemaining} days`;
  if (event.daysSinceEnd === 1) return 'Yesterday';
  if (event.daysSinceEnd > 1) return `${event.daysSinceEnd} days ago`;
  return 'Upcoming';
}

export function getPhaseLabel(phase: FestivalPhase): string {
  switch (phase) {
    case 'celebration':
      return 'Celebration Day';
    case 'full':
      return 'Full Festival Theme';
    case 'emerging':
      return 'Festive Accents';
    case 'anticipation':
      return 'Subtle Anticipation';
    case 'cooldown':
      return 'Gentle Farewell';
    default:
      return 'Default Season';
  }
}
