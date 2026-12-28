import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../lib/api';
import { GOOGLE_SIGNIN_SCOPE, requestGoogleAccessToken } from '../lib/googleAuth';
import { clearSessionToken, getSessionToken, setCookieSession, setSessionToken } from '../lib/session';
import type { ThemeMode, UserProfile } from '../shared/models';
import { useTheme } from './ThemeContext';

export interface RegisterInput {
  name: string;
  password: string;
  location?: string;
  gender?: string;
  age?: number | null;
  birthday?: string | null;
  bioNote?: string;
}

interface AuthContextValue {
  profile: UserProfile | null;
  loading: boolean;
  signingIn: boolean;
  authError: string | null;
  registerAccount: (input: RegisterInput) => Promise<boolean>;
  loginWithPassword: (input: { name: string; password: string }) => Promise<boolean>;
  loginWithGoogle: () => Promise<boolean>;
  needsUsername: boolean;
  dismissUsernamePrompt: (skip: boolean) => void;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfile: (profile: UserProfile) => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsUsername, setNeedsUsername] = useState(false);
  const { setTheme } = useTheme();

  const applyThemeFromProfile = useCallback(
    (fetched: UserProfile) => {
      if (fetched.preferredTheme === 'latte' || fetched.preferredTheme === 'macchiato') {
        setTheme(fetched.preferredTheme as ThemeMode);
      }
    },
    [setTheme],
  );

  // Restore the session after a page reload using the httpOnly cookie (rotating it via refresh if expired).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setCookieSession(true);
        let res = await fetch('/api/profile', { credentials: 'same-origin' });
        if (res.status === 401) {
          const refreshed = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          });
          if (refreshed.ok) res = await fetch('/api/profile', { credentials: 'same-origin' });
        }
        if (res.ok && !cancelled) {
          const { profile: restored } = (await res.json()) as { profile: UserProfile };
          setProfile((current) => current ?? restored);
          applyThemeFromProfile(restored);
        } else {
          setCookieSession(false);
        }
      } catch {
        setCookieSession(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const registerAccount = useCallback(
    async (input: RegisterInput): Promise<boolean> => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const res = await api.register(input);
        setSessionToken(res.token);
        setProfile(res.profile);
        applyThemeFromProfile(res.profile);
        return true;
      } catch (error) {
        setAuthError(
          error instanceof Error ? error.message : 'Could not create your account. Please try again.',
        );
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [applyThemeFromProfile],
  );

  const loginWithPassword = useCallback(
    async (input: { name: string; password: string }): Promise<boolean> => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const res = await api.login(input);
        setSessionToken(res.token);
        setProfile(res.profile);
        applyThemeFromProfile(res.profile);
        return true;
      } catch (error) {
        setAuthError(
          error instanceof Error ? error.message : 'Invalid name or password.',
        );
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [applyThemeFromProfile],
  );

  const loginWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const accessToken = await requestGoogleAccessToken(GOOGLE_SIGNIN_SCOPE);
      const res = await api.googleLogin(accessToken);
      setSessionToken(res.token);
      // Offer to pick a username right after Google sign-in (skippable; asked once per browser if skipped).
      try {
        const acct = await api.getAccount();
        const skipped = window.localStorage.getItem(`kinfetti_username_skipped_${res.profile.id}`) === '1';
        setNeedsUsername(!acct.username && !skipped);
      } catch {
        setNeedsUsername(false);
      }
      setProfile(res.profile);
      applyThemeFromProfile(res.profile);
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Google sign-in failed. Please try again.';
      setAuthError(message);
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [applyThemeFromProfile]);

  const dismissUsernamePrompt = useCallback(
    (skip: boolean) => {
      if (skip && profile) {
        window.localStorage.setItem(`kinfetti_username_skipped_${profile.id}`, '1');
      }
      setNeedsUsername(false);
    },
    [profile],
  );

  const signOutUser = useCallback(async () => {
    await api.logout();
    clearSessionToken();
    setNeedsUsername(false);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const { profile: fetched } = await api.getProfile();
      setProfile(fetched);
      applyThemeFromProfile(fetched);
    } catch (error) {
      console.error('Failed to refresh profile:', error);
    }
  }, [applyThemeFromProfile]);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        signingIn,
        authError,
        registerAccount,
        loginWithPassword,
        loginWithGoogle,
        needsUsername,
        dismissUsernamePrompt,
        signOutUser,
        refreshProfile,
        setProfile,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
