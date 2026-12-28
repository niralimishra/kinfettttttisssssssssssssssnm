import { requestGoogleAccessToken } from './googleAuth';

const CONTACTS_READONLY_SCOPE = 'https://www.googleapis.com/auth/contacts.readonly';
const PEOPLE_CONNECTIONS_URL = 'https://people.googleapis.com/v1/people/me/connections';
const MAX_PAGES = 10;

export interface GoogleContactEntry {
  resourceName: string;
  name: string;
  email: string | null;
  phone: string | null;
  photoUrl: string | null;
  birthday: string | null;
  birthdayDisplay: string | null;
  organization: string | null;
}

export interface GoogleContactsResult {
  email: string | null;
  contacts: GoogleContactEntry[];
}

interface PeopleApiConnection {
  resourceName?: string;
  names?: Array<{ displayName?: string; givenName?: string; familyName?: string; metadata?: { primary?: boolean } }>;
  emailAddresses?: Array<{ value?: string; metadata?: { primary?: boolean } }>;
  phoneNumbers?: Array<{ value?: string; metadata?: { primary?: boolean } }>;
  photos?: Array<{ url?: string; default?: boolean; metadata?: { primary?: boolean } }>;
  birthdays?: Array<{
    date?: { year?: number; month?: number; day?: number };
    text?: string;
    metadata?: { primary?: boolean };
  }>;
  organizations?: Array<{ name?: string; title?: string; metadata?: { primary?: boolean } }>;
}

interface PeopleApiResponse {
  connections?: PeopleApiConnection[];
  nextPageToken?: string;
  error?: { code?: number; message?: string; status?: string };
}

// In-memory only: Google access tokens are never written to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
let cachedAccountEmail: string | null = null;

export function getCachedContactsEmail(): string | null {
  return cachedAccessToken ? cachedAccountEmail : null;
}

export function hasActiveContactsSession(): boolean {
  return Boolean(cachedAccessToken);
}

export async function clearGoogleContactsSession(): Promise<void> {
  cachedAccessToken = null;
  cachedAccountEmail = null;
}

function pickPrimary<T extends { metadata?: { primary?: boolean } }>(
  items?: T[],
): T | undefined {
  if (!items || items.length === 0) return undefined;
  return items.find((item) => item.metadata?.primary) ?? items[0];
}

function formatMonthDay(month?: number, day?: number): string | null {
  if (!month || !day) return null;
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${mm}-${dd}`;
}

function formatBirthdayDisplay(date?: { year?: number; month?: number; day?: number }, text?: string): string | null {
  if (date?.month && date?.day) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthLabel = months[date.month - 1];
    if (monthLabel) {
      return date.year ? `${monthLabel} ${date.day}, ${date.year}` : `${monthLabel} ${date.day}`;
    }
  }
  return text?.trim() || null;
}

function mapPerson(person: PeopleApiConnection): GoogleContactEntry | null {
  const primaryName = pickPrimary(person.names);
  const primaryEmail = pickPrimary(person.emailAddresses);
  const primaryPhone = pickPrimary(person.phoneNumbers);
  const primaryPhoto = pickPrimary(person.photos);
  const primaryBirthday = pickPrimary(person.birthdays);
  const primaryOrg = pickPrimary(person.organizations);

  const builtName = [primaryName?.givenName, primaryName?.familyName].filter(Boolean).join(' ').trim();
  const displayName = primaryName?.displayName?.trim() || builtName;
  const email = primaryEmail?.value?.trim() || null;
  const phone = primaryPhone?.value?.trim() || null;
  const name = displayName || email || phone;

  if (!name) return null;

  const photoUrl =
    primaryPhoto?.url && !primaryPhoto.default ? primaryPhoto.url : null;

  return {
    resourceName: person.resourceName || `${name}-${email || phone || Math.random().toString(36).slice(2)}`,
    name,
    email,
    phone,
    photoUrl,
    birthday: formatMonthDay(primaryBirthday?.date?.month, primaryBirthday?.date?.day),
    birthdayDisplay: formatBirthdayDisplay(primaryBirthday?.date, primaryBirthday?.text),
    organization: primaryOrg?.name?.trim() || null,
  };
}

async function fetchAllContacts(accessToken: string): Promise<GoogleContactEntry[]> {
  const results: GoogleContactEntry[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      personFields: 'names,emailAddresses,phoneNumbers,photos,birthdays,organizations',
      pageSize: '1000',
      sortOrder: 'FIRST_NAME_ASCENDING',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await fetch(`${PEOPLE_CONNECTIONS_URL}?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (res.status === 401) {
      cachedAccessToken = null;
      cachedAccountEmail = null;
      throw new Error('Your Google Contacts permission expired. Please reconnect to reload your contacts.');
    }

    if (res.status === 403) {
      cachedAccessToken = null;
      cachedAccountEmail = null;
      const body = (await res.json().catch(() => null)) as PeopleApiResponse | null;
      const detail = body?.error?.message;
      throw new Error(
        detail
          ? `Google Contacts access was denied: ${detail}`
          : 'Google Contacts permission was not granted. Please reconnect and check the Contacts permission box.',
      );
    }

    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as PeopleApiResponse | null;
      throw new Error(body?.error?.message || 'Unable to load your saved Google Contacts.');
    }

    const data = (await res.json()) as PeopleApiResponse;
    for (const person of data.connections ?? []) {
      const mapped = mapPerson(person);
      if (mapped) {
        results.push(mapped);
      }
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return results;
}

export async function connectAndFetchGoogleContacts(
  emailHint?: string,
): Promise<GoogleContactsResult> {
  const hint = emailHint?.trim() || undefined;
  const accessToken = await requestGoogleAccessToken(`openid email ${CONTACTS_READONLY_SCOPE}`, hint);

  let accountEmail: string | null = hint ?? null;
  try {
    const ui = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (ui.ok) accountEmail = ((await ui.json()) as { email?: string }).email ?? accountEmail;
  } catch {
    // email is cosmetic
  }

  cachedAccessToken = accessToken;
  cachedAccountEmail = accountEmail;
  const contacts = await fetchAllContacts(accessToken);
  return { email: accountEmail, contacts };
}

export async function refreshGoogleContacts(): Promise<GoogleContactsResult> {
  if (!cachedAccessToken) {
    throw new Error('Please connect your Google account to refresh contacts.');
  }
  const contacts = await fetchAllContacts(cachedAccessToken);
  return { email: cachedAccountEmail, contacts };
}
