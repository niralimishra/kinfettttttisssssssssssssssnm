// Google OAuth 2.0 in the browser via Google Identity Services (no Firebase).
// Needs VITE_GOOGLE_CLIENT_ID (a Google Cloud "Web application" OAuth client).

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken: (overrides?: { prompt?: string; login_hint?: string }) => void;
}
interface GoogleOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: TokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => TokenClient;
}
declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth2 } };
  }
}

export const GOOGLE_CLIENT_ID: string = import.meta.env['VITE_GOOGLE_CLIENT_ID'] ?? '';

let scriptPromise: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const el = document.createElement('script');
      el.src = 'https://accounts.google.com/gsi/client';
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        scriptPromise = null;
        reject(new Error('Could not load Google sign-in. Check your connection and try again.'));
      };
      document.head.appendChild(el);
    });
  }
  return scriptPromise;
}

/** Opens Google's consent popup and resolves with an OAuth access token for the given scopes. */
export async function requestGoogleAccessToken(scope: string, loginHint?: string): Promise<string> {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error('Google sign-in is not configured (missing VITE_GOOGLE_CLIENT_ID).');
  }
  await loadGsi();
  return new Promise<string>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope,
      callback: (resp) => {
        if (resp.access_token) resolve(resp.access_token);
        else reject(new Error(resp.error_description || resp.error || 'Google did not return an access token.'));
      },
      error_callback: (err) => {
        reject(
          new Error(
            err.type === 'popup_closed'
              ? 'The Google window was closed before finishing. Please try again.'
              : err.type === 'popup_failed_to_open'
                ? 'Your browser blocked the Google popup. Allow popups for this page and try again.'
                : err.message || 'Google sign-in failed. Please try again.',
          ),
        );
      },
    });
    client.requestAccessToken(loginHint ? { login_hint: loginHint, prompt: '' } : { prompt: 'select_account' });
  });
}

export const GOOGLE_SIGNIN_SCOPE = 'openid email profile';
