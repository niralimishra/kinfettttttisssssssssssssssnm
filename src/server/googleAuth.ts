/**
 * Verifies a Google OAuth access token issued to OUR client id (so tokens minted for other apps are rejected)
 * and returns the Google account's identity. Uses Google's public tokeninfo/userinfo endpoints (no SDK).
 */
export interface GoogleIdentity {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

export function getGoogleClientId(): string {
  return process.env['GOOGLE_CLIENT_ID'] || process.env['VITE_GOOGLE_CLIENT_ID'] || '';
}

export async function verifyGoogleAccessToken(accessToken: string): Promise<GoogleIdentity | null> {
  const clientId = getGoogleClientId();
  if (!clientId) throw new Error('Google sign-in is not configured on the server (GOOGLE_CLIENT_ID).');

  const infoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!infoRes.ok) return null;
  const info = (await infoRes.json()) as { aud?: string; azp?: string; sub?: string; email?: string; email_verified?: string | boolean };
  if ((info.aud ?? info.azp) !== clientId) return null;
  if (!info.sub || !info.email) return null;
  if (info.email_verified !== true && info.email_verified !== 'true') return null;

  let name: string | undefined;
  let picture: string | undefined;
  try {
    const uiRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (uiRes.ok) {
      const ui = (await uiRes.json()) as { name?: string; picture?: string };
      name = ui.name;
      picture = ui.picture;
    }
  } catch {
    // name/picture are optional
  }
  return { sub: info.sub, email: info.email.toLowerCase(), name, picture };
}
