// Holds the session Bearer token strictly in memory (never in localStorage/sessionStorage).
let currentSessionToken: string | null = null;

export function getSessionToken(): string | null {
  return currentSessionToken;
}

export function setSessionToken(token: string | null): void {
  currentSessionToken = token;
}

export function clearSessionToken(): void {
  currentSessionToken = null;
  cookieSession = false;
}

// After a page reload the in-memory token is gone, but the server's httpOnly session cookie survives.
// In that mode requests are authenticated by the cookie alone (JS never sees the token).
let cookieSession = false;
export function setCookieSession(on: boolean): void {
  cookieSession = on;
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const token = currentSessionToken;
  if (!token && !cookieSession) {
    throw new Error('Please sign in to continue.');
  }
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers, credentials: 'same-origin' });
}
