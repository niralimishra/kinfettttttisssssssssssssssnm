import {
  FESTIVAL_TIMEZONE,
  addCalendarDays,
  type FestivalDataSource,
} from '../../shared/festivals.ts';

export interface RawCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  /** Inclusive start date in YYYY-MM-DD (Asia/Kolkata) */
  startDate: string;
  /** Inclusive end date in YYYY-MM-DD (Asia/Kolkata) */
  endDate: string;
  source: FestivalDataSource;
}

const DEFAULT_INDIAN_CALENDAR_ID = 'en.indian#holiday@group.v.calendar.google.com';
const FETCH_TIMEOUT_MS = 12000;
const ICS_BACKOFF_MS = 1000 * 60 * 15; // 15 min backoff after 429/timeout

let icsBackoffUntilMs = 0;

function formatDateInIst(dateInput: Date): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: FESTIVAL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(dateInput);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function normalizeCalendarId(raw?: string): string {
  const candidate = (raw ?? '').trim();
  if (!candidate) return DEFAULT_INDIAN_CALENDAR_ID;
  // Basic allowlist characters for Google Calendar IDs (prevents URL path injection)
  if (!/^[a-zA-Z0-9._#@+-]+$/.test(candidate)) {
    return DEFAULT_INDIAN_CALENDAR_ID;
  }
  return candidate;
}

function parseGoogleDateBoundary(
  value: { date?: string; dateTime?: string } | undefined,
  isEnd: boolean,
): string | null {
  if (!value) return null;
  if (value.date && /^\d{4}-\d{2}-\d{2}$/.test(value.date)) {
    // Google Calendar all-day end.date is EXCLUSIVE — convert to inclusive date.
    return isEnd ? addCalendarDays(value.date, -1) : value.date;
  }
  if (value.dateTime) {
    const parsed = new Date(value.dateTime);
    if (!Number.isNaN(parsed.getTime())) {
      return formatDateInIst(parsed);
    }
  }
  return null;
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Primary source: Official Google Calendar API v3 (Indian public holidays calendar).
 * Requires server-side GOOGLE_CALENDAR_API_KEY env var.
 */
export async function fetchFromGoogleCalendarApi(params: {
  timeMinDate: string;
  timeMaxDate: string;
}): Promise<{ status: 'connected' | 'not_configured' | 'error'; events: RawCalendarEvent[] }> {
  const apiKey = process.env['GOOGLE_CALENDAR_API_KEY']?.trim();
  if (!apiKey) {
    return { status: 'not_configured', events: [] };
  }

  const calendarId = normalizeCalendarId(process.env['GOOGLE_CALENDAR_ID']);
  const timeMin = `${params.timeMinDate}T00:00:00+05:30`;
  const timeMax = `${params.timeMaxDate}T23:59:59+05:30`;

  const url = new URL(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
  );
  url.searchParams.set('key', apiKey);
  url.searchParams.set('timeMin', timeMin);
  url.searchParams.set('timeMax', timeMax);
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('timeZone', FESTIVAL_TIMEZONE);
  url.searchParams.set('maxResults', '100');

  try {
    const res = await fetchWithTimeout(url.toString(), {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      console.warn(`[Festivals] Google Calendar API returned HTTP ${res.status}`);
      return { status: 'error', events: [] };
    }
    const payload = (await res.json()) as {
      items?: Array<{
        id?: string;
        summary?: string;
        description?: string;
        start?: { date?: string; dateTime?: string };
        end?: { date?: string; dateTime?: string };
      }>;
    };

    const events: RawCalendarEvent[] = [];
    for (const item of payload.items ?? []) {
      const summary = item.summary?.trim();
      const startDate = parseGoogleDateBoundary(item.start, false);
      if (!summary || !startDate) continue;
      const rawEnd = parseGoogleDateBoundary(item.end, true);
      const endDate = rawEnd && rawEnd >= startDate ? rawEnd : startDate;
      events.push({
        id: `gcal_${item.id ?? `${summary}_${startDate}`}`,
        summary,
        description: item.description?.trim(),
        startDate,
        endDate,
        source: 'google_calendar_api',
      });
    }
    return { status: 'connected', events };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    console.info(
      isAbort
        ? '[Festivals] Google Calendar API request timed out — using fallback source.'
        : `[Festivals] Google Calendar API unavailable (${err instanceof Error ? err.message : 'network error'}) — using fallback source.`,
    );
    return { status: 'error', events: [] };
  }
}

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDate(raw: string, isEnd: boolean): string | null {
  const cleaned = raw.trim();
  const dateOnlyMatch = cleaned.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnlyMatch) {
    const iso = `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}`;
    return isEnd ? addCalendarDays(iso, -1) : iso;
  }
  const dateTimeMatch = cleaned.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (dateTimeMatch) {
    const [, y, m, d, hh, mm, ss, z] = dateTimeMatch;
    const dt = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}${z ? 'Z' : '+05:30'}`);
    if (!Number.isNaN(dt.getTime())) {
      return formatDateInIst(dt);
    }
  }
  return null;
}

/**
 * Parses unfolded RFC 5545 VEVENT blocks from Google Calendar's public Indian holidays ICS feed.
 */
function parseIcsEvents(icsText: string, timeMinDate: string, timeMaxDate: string): RawCalendarEvent[] {
  // Unfold continuation lines
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: RawCalendarEvent[] = [];
  let inEvent = false;
  let uid = '';
  let summary = '';
  let description = '';
  let dtStart = '';
  let dtEnd = '';

  const flush = () => {
    if (!summary || !dtStart) return;
    const startDate = parseIcsDate(dtStart, false);
    if (!startDate) return;
    const parsedEnd = dtEnd ? parseIcsDate(dtEnd, true) : startDate;
    const endDate = parsedEnd && parsedEnd >= startDate ? parsedEnd : startDate;
    if (endDate < timeMinDate || startDate > timeMaxDate) return;
    events.push({
      id: `gcal_ics_${uid || `${summary}_${startDate}`}`,
      summary: unescapeIcsText(summary),
      description: description ? unescapeIcsText(description) : undefined,
      startDate,
      endDate,
      source: 'google_calendar_ics',
    });
  };

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      uid = '';
      summary = '';
      description = '';
      dtStart = '';
      dtEnd = '';
      continue;
    }
    if (line === 'END:VEVENT') {
      if (inEvent) flush();
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const value = line.slice(colonIdx + 1);
    const key = keyPart.split(';')[0];

    if (key === 'UID') uid = value.trim();
    else if (key === 'SUMMARY') summary = value;
    else if (key === 'DESCRIPTION') description = value;
    else if (key === 'DTSTART') dtStart = value;
    else if (key === 'DTEND') dtEnd = value;
  }

  return events;
}

/**
 * Live public Google Calendar feed for Indian holidays (no API key required).
 * Uses the exact same official Google calendar ID.
 */
export async function fetchFromGoogleCalendarIcs(params: {
  timeMinDate: string;
  timeMaxDate: string;
}): Promise<{ status: 'connected' | 'error'; events: RawCalendarEvent[] }> {
  if (Date.now() < icsBackoffUntilMs) {
    return { status: 'error', events: [] };
  }

  const calendarId = normalizeCalendarId(process.env['GOOGLE_CALENDAR_ID']);
  const url = `https://calendar.google.com/calendar/ical/${encodeURIComponent(calendarId)}/public/basic.ics`;

  try {
    const res = await fetchWithTimeout(url, {
      headers: {
        Accept: 'text/calendar,text/plain',
        'User-Agent': 'Kinfetti-FestivalSync/1.0',
      },
    });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        icsBackoffUntilMs = Date.now() + ICS_BACKOFF_MS;
      }
      console.info(`[Festivals] Google Calendar ICS returned HTTP ${res.status} — using curated Panchang database.`);
      return { status: 'error', events: [] };
    }
    const text = await res.text();
    const events = parseIcsEvents(text, params.timeMinDate, params.timeMaxDate);
    icsBackoffUntilMs = 0;
    return { status: 'connected', events };
  } catch (err) {
    icsBackoffUntilMs = Date.now() + ICS_BACKOFF_MS;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    console.info(
      isAbort
        ? '[Festivals] Google Calendar ICS timed out — using curated Panchang database.'
        : `[Festivals] Google Calendar ICS unavailable (${err instanceof Error ? err.message : 'network error'}) — using curated Panchang database.`,
    );
    return { status: 'error', events: [] };
  }
}

/**
 * Optional supplementary Panchang / Indian holiday API provider (e.g. Calendarific).
 * Configured purely via server-side env vars.
 */
export async function fetchFromPanchangApi(params: {
  timeMinDate: string;
  timeMaxDate: string;
}): Promise<{ status: 'connected' | 'not_configured' | 'error'; events: RawCalendarEvent[] }> {
  const calendarificKey = process.env['CALENDARIFIC_API_KEY']?.trim();
  if (!calendarificKey) {
    return { status: 'not_configured', events: [] };
  }

  const startYear = Number(params.timeMinDate.slice(0, 4));
  const endYear = Number(params.timeMaxDate.slice(0, 4));
  const years = startYear === endYear ? [startYear] : [startYear, endYear];

  const events: RawCalendarEvent[] = [];
  try {
    for (const year of years) {
      const url = new URL('https://calendarific.com/api/v2/holidays');
      url.searchParams.set('api_key', calendarificKey);
      url.searchParams.set('country', 'IN');
      url.searchParams.set('year', String(year));

      const res = await fetchWithTimeout(url.toString(), {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        return { status: 'error', events: [] };
      }
      const data = (await res.json()) as {
        response?: {
          holidays?: Array<{
            name?: string;
            description?: string;
            date?: { iso?: string };
          }>;
        };
      };
      for (const h of data.response?.holidays ?? []) {
        const name = h.name?.trim();
        const iso = h.date?.iso?.slice(0, 10);
        if (!name || !iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
        if (iso < params.timeMinDate || iso > params.timeMaxDate) continue;
        events.push({
          id: `panchang_${name}_${iso}`,
          summary: name,
          description: h.description?.trim(),
          startDate: iso,
          endDate: iso,
          source: 'panchang_api',
        });
      }
    }
    return { status: 'connected', events };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    console.info(
      isAbort
        ? '[Festivals] Supplementary holiday API timed out — using curated Panchang database.'
        : `[Festivals] Supplementary holiday API unavailable (${err instanceof Error ? err.message : 'network error'}) — using curated Panchang database.`,
    );
    return { status: 'error', events: [] };
  }
}
