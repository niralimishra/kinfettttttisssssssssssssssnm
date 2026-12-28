import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  FestivalApiResponse,
  FestivalEvent,
  FestivalPhase,
  FestivalRegion,
  FestivalThemeId,
  FestivalUserPreference,
} from '../shared/festivals';
import {
  FESTIVAL_THEMES,
  FESTIVAL_TOKEN_KEYS,
  getFestivalTheme,
  type FestivalThemeConfig,
} from '../features/festivals/themes';

const PREF_STORAGE_KEY = 'navpal_festival_preference';
const REGION_STORAGE_KEY = 'navpal_festival_region';
const CACHE_STORAGE_KEY = 'navpal_festival_active_cache';
const THEMES_ENABLED_STORAGE_KEY = 'kinfetti_festival_themes_enabled';
const CLIENT_POLL_INTERVAL_MS = 1000 * 60 * 30; // 30 minutes

interface CachedFestivalBoot {
  themeId: FestivalThemeId;
  phase: FestivalPhase;
  intensity: number;
}

interface FestivalContextValue {
  /** User's selection: 'auto' (default), 'default', or a specific festival theme */
  preference: FestivalUserPreference;
  setPreference: (next: FestivalUserPreference) => void;
  /** User's preferred Indian region for regional festival priority */
  region: FestivalRegion;
  setRegion: (next: FestivalRegion) => void;
  /** Master switch (default on). When off, every festival theme falls back to the default colours. */
  themesEnabled: boolean;
  setThemesEnabled: (next: boolean) => void;
  /** Resolved active theme ID applied to the entire website */
  activeThemeId: FestivalThemeId;
  activeTheme: FestivalThemeConfig;
  /** Active intensity phase (anticipation / emerging / full / celebration / cooldown / none) */
  activePhase: FestivalPhase;
  activeIntensity: number;
  /** Festival detected by the backend (even if user overrides to 'default') */
  detectedFestival: FestivalEvent | null;
  upcomingFestivals: FestivalEvent[];
  recentFestival: FestivalEvent | null;
  apiState: FestivalApiResponse | null;
  loading: boolean;
  refreshing: boolean;
  refreshFestivals: () => Promise<void>;
}

const FestivalContext = createContext<FestivalContextValue | null>(null);

function readStoredPreference(): FestivalUserPreference {
  try {
    const raw = window.localStorage.getItem(PREF_STORAGE_KEY);
    if (raw === 'auto' || (raw && raw in FESTIVAL_THEMES)) {
      return raw as FestivalUserPreference;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

function readThemesEnabled(): boolean {
  try {
    return window.localStorage.getItem(THEMES_ENABLED_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function readStoredRegion(): FestivalRegion {
  try {
    const raw = window.localStorage.getItem(REGION_STORAGE_KEY);
    if (
      raw === 'all' ||
      raw === 'north' ||
      raw === 'east' ||
      raw === 'west' ||
      raw === 'south'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'all';
}

function readCachedBoot(): CachedFestivalBoot | null {
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedFestivalBoot>;
    if (parsed.themeId && parsed.themeId in FESTIVAL_THEMES) {
      return {
        themeId: parsed.themeId,
        phase: parsed.phase ?? 'none',
        intensity: typeof parsed.intensity === 'number' ? parsed.intensity : 0,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function applyFestivalCssVariables(
  themeId: FestivalThemeId,
  phase: FestivalPhase,
  intensity: number,
) {
  const root = document.documentElement;
  const config = getFestivalTheme(themeId);

  // Clear previously injected festival overrides first
  for (const key of FESTIVAL_TOKEN_KEYS) {
    root.style.removeProperty(key);
  }

  // Only override palette when active theme is a festival theme (and not 'none')
  const shouldOverridePalette =
    themeId !== 'default' && (phase !== 'anticipation' && phase !== 'none');

  if (shouldOverridePalette) {
    for (const [key, value] of Object.entries(config.tokens)) {
      root.style.setProperty(key, value);
    }
  } else if (themeId !== 'default' && phase === 'anticipation') {
    // Subtle 30-day anticipation: gently tint accent, warm, and ribbon without replacing the canvas
    if (config.tokens['--accent']) root.style.setProperty('--accent', config.tokens['--accent']);
    if (config.tokens['--accent-contrast']) {
      root.style.setProperty('--accent-contrast', config.tokens['--accent-contrast']);
    }
    if (config.tokens['--warm']) root.style.setProperty('--warm', config.tokens['--warm']);
  }

  // Always expose festival chrome tokens for navbar ribbon, hero glow, and tags
  root.style.setProperty('--festival-ribbon', config.ribbonGradient);
  root.style.setProperty('--festival-tag-1', config.tagColors[0]);
  root.style.setProperty('--festival-tag-2', config.tagColors[1]);
  root.style.setProperty('--festival-tag-3', config.tagColors[2]);
  root.style.setProperty('--festival-tag-4', config.tagColors[3]);
  root.style.setProperty('--festival-tag-text', config.tagTextColor);
  root.style.setProperty('--festival-brand', config.brandColor);
  root.style.setProperty('--festival-points-bg', config.pointsBg);
  root.style.setProperty('--festival-points-text', config.pointsText);
  root.style.setProperty('--festival-cta-bg', config.ctaBg);
  root.style.setProperty('--festival-cta-text', config.ctaText);
  root.style.setProperty('--festival-avatar-ring', config.avatarRing);
  root.style.setProperty('--festival-hero-gradient', config.heroGradient);
  root.style.setProperty('--festival-intensity', String(Math.max(0, Math.min(1, intensity))));

  root.dataset.festival = themeId;
  root.dataset.festivalPhase = phase;
}

export function FestivalProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<FestivalUserPreference>(readStoredPreference);
  const [region, setRegionState] = useState<FestivalRegion>(readStoredRegion);
  const [themesEnabled, setThemesEnabledState] = useState<boolean>(readThemesEnabled);
  const [apiState, setApiState] = useState<FestivalApiResponse | null>(null);
  const [cachedBoot] = useState<CachedFestivalBoot | null>(readCachedBoot);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchFestivals = useCallback(
    async (targetRegion: FestivalRegion, force = false) => {
      if (force) setRefreshing(true);
      try {
        const res = force
          ? await fetch('/api/festivals/refresh', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ region: targetRegion }),
            })
          : await fetch(`/api/festivals?region=${encodeURIComponent(targetRegion)}`);

        if (!res.ok) return;
        const data = (await res.json()) as FestivalApiResponse;
        setApiState(data);
      } catch (err) {
        console.warn('[Festivals] Unable to reach festival endpoint, keeping default/cached theme:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  // Fetch once when mounted or region changes, then poll gently every 30 minutes
  useEffect(() => {
    fetchFestivals(region, false);
    const intervalId = window.setInterval(() => {
      fetchFestivals(region, false);
    }, CLIENT_POLL_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [region, fetchFestivals]);

  const setPreference = useCallback((next: FestivalUserPreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(PREF_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const setThemesEnabled = useCallback((next: boolean) => {
    setThemesEnabledState(next);
    try {
      window.localStorage.setItem(THEMES_ENABLED_STORAGE_KEY, next ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, []);

  const setRegion = useCallback((next: FestivalRegion) => {
    setRegionState(next);
    try {
      window.localStorage.setItem(REGION_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const refreshFestivals = useCallback(async () => {
    await fetchFestivals(region, true);
  }, [fetchFestivals, region]);

  const resolved = useMemo(() => {
    if (!themesEnabled || preference === 'default') {
      return {
        themeId: 'default' as FestivalThemeId,
        phase: 'none' as FestivalPhase,
        intensity: 0,
      };
    }

    if (preference !== 'auto') {
      return {
        themeId: preference,
        phase: 'celebration' as FestivalPhase,
        intensity: 1,
      };
    }

    // Automatic mode
    if (apiState) {
      const detected = apiState.activeFestival;
      if (!detected || detected.phase === 'none') {
        return {
          themeId: 'default' as FestivalThemeId,
          phase: 'none' as FestivalPhase,
          intensity: 0,
        };
      }
      return {
        themeId: detected.themeId,
        phase: detected.phase,
        intensity: detected.intensity,
      };
    }

    // Prevent flashing on first paint using last known state
    if (cachedBoot) {
      return cachedBoot;
    }

    return {
      themeId: 'default' as FestivalThemeId,
      phase: 'none' as FestivalPhase,
      intensity: 0,
    };
  }, [themesEnabled, preference, apiState, cachedBoot]);

  // Apply CSS custom properties whenever resolved theme changes
  useEffect(() => {
    applyFestivalCssVariables(resolved.themeId, resolved.phase, resolved.intensity);
    try {
      window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(resolved));
    } catch {
      // ignore
    }
  }, [resolved]);

  const activeTheme = useMemo(
    () => getFestivalTheme(resolved.themeId),
    [resolved.themeId],
  );

  const value: FestivalContextValue = {
    preference,
    setPreference,
    region,
    setRegion,
    themesEnabled,
    setThemesEnabled,
    activeThemeId: resolved.themeId,
    activeTheme,
    activePhase: resolved.phase,
    activeIntensity: resolved.intensity,
    detectedFestival: apiState?.activeFestival ?? null,
    upcomingFestivals: apiState?.upcomingFestivals ?? [],
    recentFestival: apiState?.recentFestival ?? null,
    apiState,
    loading,
    refreshing,
    refreshFestivals,
  };

  return (
    <FestivalContext.Provider value={value}>
      {children}
    </FestivalContext.Provider>
  );
}

export function useFestival() {
  const ctx = useContext(FestivalContext);
  if (!ctx) throw new Error('useFestival must be used inside FestivalProvider');
  return ctx;
}
