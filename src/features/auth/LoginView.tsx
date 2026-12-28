import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, MapPin, Moon, RotateCcw, Sun } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useFestival } from '../../contexts/FestivalContext';
import { FestivalThemeSelector } from '../festivals/FestivalThemeSelector';
import { FestivalArtwork } from '../festivals/FestivalDecorations';
import { KinfettiLogo } from '../../components/KinfettiLogo';

interface LoginViewProps {
  onReplayStory: () => void;
}

function DefaultLoginArtwork() {
  return (
    <svg
      viewBox="0 0 260 230"
      fill="none"
      aria-hidden="true"
      className="w-64 sm:w-80 md:w-[340px] h-auto drop-shadow-sm"
    >
      {/* Soft glowing aura + dashed ring */}
      <circle cx="130" cy="118" r="92" fill="var(--accent)" fillOpacity="0.12" />
      <circle cx="130" cy="118" r="70" stroke="var(--warm)" strokeOpacity="0.3" strokeWidth="1.8" strokeDasharray="5 7" />

      {/* Ground shadow */}
      <ellipse cx="130" cy="196" rx="74" ry="10" fill="var(--text-primary)" fillOpacity="0.08" />

      {/* Cute smaller gift peeking on the left */}
      <g transform="translate(46, 102) rotate(-10)">
        <rect x="0" y="24" width="64" height="54" rx="12" fill="var(--warm)" fillOpacity="0.92" />
        <rect x="-5" y="13" width="74" height="19" rx="8" fill="var(--warm)" />
        {/* Soft glossy highlight */}
        <rect x="6" y="34" width="8" height="22" rx="4" fill="#ffffff" fillOpacity="0.28" />
        {/* Satin ribbon */}
        <rect x="26" y="13" width="12" height="65" rx="3" fill="var(--bg-elevated)" fillOpacity="0.88" />
        <rect x="0" y="45" width="64" height="11" rx="2" fill="var(--bg-elevated)" fillOpacity="0.72" />
        {/* Fluffy bow */}
        <path d="M32 14 C18 -6, 0 -1, 8 13 C12 19, 25 17, 32 14 Z" fill="var(--bg-elevated)" fillOpacity="0.92" />
        <path d="M32 14 C46 -6, 64 -1, 56 13 C52 19, 39 17, 32 14 Z" fill="var(--bg-elevated)" fillOpacity="0.92" />
        <circle cx="32" cy="14" r="5" fill="var(--rose)" />
      </g>

      {/* Bigger adorable front keepsake gift box */}
      <g transform="translate(94, 96) rotate(4)">
        {/* Box body */}
        <rect x="0" y="28" width="96" height="74" rx="16" fill="var(--accent)" />
        {/* Soft shading at bottom */}
        <rect x="0" y="82" width="96" height="20" rx="10" fill="#000000" fillOpacity="0.08" />
        {/* Vertical ribbon */}
        <rect x="40" y="28" width="16" height="74" rx="2" fill="var(--bg-elevated)" fillOpacity="0.9" />
        {/* Glossy corner sheen */}
        <rect x="10" y="40" width="9" height="28" rx="4.5" fill="#ffffff" fillOpacity="0.25" />

        {/* Plump lid */}
        <rect x="-7" y="12" width="110" height="24" rx="10" fill="var(--rose)" />
        <rect x="40" y="12" width="16" height="24" rx="2" fill="var(--bg-elevated)" fillOpacity="0.92" />
        <rect x="4" y="16" width="24" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.32" />

        {/* Oversized puffy bow with tiny tails */}
        <path d="M44 18 Q36 30 28 34" stroke="var(--bg-elevated)" strokeWidth="5" strokeLinecap="round" opacity="0.88" />
        <path d="M52 18 Q60 30 68 34" stroke="var(--bg-elevated)" strokeWidth="5" strokeLinecap="round" opacity="0.88" />
        <path d="M48 13 C30 -16, 4 -10, 14 10 C19 19, 38 17, 48 13 Z" fill="var(--bg-elevated)" fillOpacity="0.95" />
        <path d="M48 13 C66 -16, 92 -10, 82 10 C77 19, 58 17, 48 13 Z" fill="var(--bg-elevated)" fillOpacity="0.95" />
        <circle cx="48" cy="13" r="7.5" fill="var(--warm)" />
        <circle cx="46" cy="11" r="2.2" fill="#ffffff" fillOpacity="0.55" />

        {/* Cute shy smiling face & rosy cheeks */}
        <circle cx="31" cy="64" r="4" fill="#2a1f24" fillOpacity="0.72" />
        <circle cx="65" cy="64" r="4" fill="#2a1f24" fillOpacity="0.72" />
        <circle cx="29.6" cy="62.6" r="1.4" fill="#ffffff" fillOpacity="0.85" />
        <circle cx="63.6" cy="62.6" r="1.4" fill="#ffffff" fillOpacity="0.85" />
        <ellipse cx="22" cy="70" rx="5.5" ry="3.2" fill="#ff8fa3" fillOpacity="0.65" />
        <ellipse cx="74" cy="70" rx="5.5" ry="3.2" fill="#ff8fa3" fillOpacity="0.65" />
        <path d="M43 70 Q48 76 53 70" stroke="#2a1f24" strokeOpacity="0.72" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      </g>

      {/* Playful floating ribbon curls & sparkles */}
      <path d="M42 64 C48 52, 62 56, 68 44" stroke="var(--rose)" strokeWidth="4.2" strokeLinecap="round" opacity="0.78" />
      <path d="M188 54 C194 44, 208 48, 214 38" stroke="var(--warm)" strokeWidth="3.8" strokeLinecap="round" opacity="0.78" />
      <path d="M214 134 C222 128, 224 140, 232 132" stroke="var(--accent)" strokeWidth="3.4" strokeLinecap="round" opacity="0.72" />
      {/* Twinkling 4-point sparkles */}
      <path d="M84 40 L87 48 L95 51 L87 54 L84 62 L81 54 L73 51 L81 48 Z" fill="var(--warm)" opacity="0.82" />
      <path d="M204 76 L206.2 82 L212 84.2 L206.2 86.4 L204 92 L201.8 86.4 L196 84.2 L201.8 82 Z" fill="var(--rose)" opacity="0.82" />
      <circle cx="56" cy="176" r="4.5" fill="var(--accent)" opacity="0.58" />
      <circle cx="206" cy="166" r="4" fill="var(--warm)" opacity="0.6" />
      <circle cx="152" cy="36" r="3.5" fill="var(--rose)" opacity="0.65" />
    </svg>
  );
}

const GENDER_OPTIONS = [
  'Female',
  'Male',
  'Non-binary',
  'Prefer not to say',
  'Other',
];

function getTodayLocalIso(): string {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeAgeFromBirthday(birthdayIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdayIso)) return null;
  const birth = new Date(`${birthdayIso}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  if (age < 1 || age > 120) return null;
  return age;
}

function updateBirthdayYearForAge(birthdayIso: string, targetAge: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdayIso)) return null;
  if (!Number.isInteger(targetAge) || targetAge < 1 || targetAge > 120) return null;
  const [, monthStr, dayStr] = birthdayIso.split('-');
  const month = Number(monthStr);
  const rawDay = Number(dayStr);
  const today = new Date();
  const hasPassedThisYear =
    today.getMonth() + 1 > month ||
    (today.getMonth() + 1 === month && today.getDate() >= rawDay);
  const targetYear = today.getFullYear() - targetAge - (hasPassedThisYear ? 0 : 1);
  if (targetYear < 1900 || targetYear > today.getFullYear()) return null;
  const maxDayInMonth = new Date(targetYear, month, 0).getDate();
  const safeDay = Math.min(rawDay, maxDayInMonth);
  return `${targetYear}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

interface LocationSuggestion {
  label: string;
  city: string;
  state?: string;
  country?: string;
}

export function LoginView({ onReplayStory }: LoginViewProps) {
  const {
    registerAccount,
    loginWithPassword,
    loginWithGoogle,
    signingIn,
    authError,
    clearAuthError,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { activeThemeId, activeTheme, detectedFestival, themesEnabled } = useFestival();

  const [mode, setMode] = useState<'register' | 'signin'>('register');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Account & profile fields
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [location, setLocation] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const locationWrapRef = useRef<HTMLDivElement | null>(null);
  const skipLocationSearchRef = useRef(false);
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [birthday, setBirthday] = useState('');
  const [bioNote, setBioNote] = useState('');

  const activeError = localError || authError;

  // Live location autocomplete suggestions
  useEffect(() => {
    if (mode !== 'register') return;
    if (skipLocationSearchRef.current) {
      skipLocationSearchRef.current = false;
      return;
    }
    const q = location.trim();
    if (q.length < 2) {
      setLocationSuggestions([]);
      setLocationLoading(false);
      setActiveSuggestionIdx(-1);
      return;
    }
    const controller = new AbortController();
    setLocationLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/locations/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setLocationSuggestions([]);
          return;
        }
        const data = (await res.json()) as { suggestions?: LocationSuggestion[] };
        const items = Array.isArray(data.suggestions) ? data.suggestions : [];
        setLocationSuggestions(items);
        setActiveSuggestionIdx(items.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err as { name?: string }).name !== 'AbortError') {
          setLocationSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) setLocationLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [location, mode]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (locationWrapRef.current && !locationWrapRef.current.contains(e.target as Node)) {
        setLocationOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const handleSelectLocation = (label: string) => {
    skipLocationSearchRef.current = true;
    setLocation(label);
    setLocationSuggestions([]);
    setLocationOpen(false);
    setActiveSuggestionIdx(-1);
  };

  const switchMode = (nextMode: 'register' | 'signin') => {
    setMode(nextMode);
    setLocalError(null);
    clearAuthError();
  };

  const handleBirthdayChange = (value: string) => {
    setBirthday(value);
    if (!value) {
      setAge('');
      return;
    }
    const derived = computeAgeFromBirthday(value);
    setAge(derived !== null ? String(derived) : '');
  };

  const handleAgeChange = (value: string) => {
    setAge(value);
    const trimmed = value.trim();
    if (!trimmed) {
      // Resetting age clears the synced birthday too
      setBirthday('');
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 120 && birthday) {
      const shifted = updateBirthdayYearForAge(birthday, parsed);
      if (shifted) setBirthday(shifted);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError('Please enter your name.');
      return;
    }

    if (mode === 'signin') {
      if (!password) {
        setLocalError('Please enter your password.');
        return;
      }
      await loginWithPassword({ name: trimmedName, password });
      return;
    }

    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters.');
      return;
    }

    let parsedAge: number | null = null;
    if (age.trim()) {
      const n = Number(age);
      if (!Number.isInteger(n) || n < 1 || n > 120) {
        setLocalError('Please enter a valid age between 1 and 120.');
        return;
      }
      parsedAge = n;
    }

    await registerAccount({
      name: trimmedName,
      password,
      location: location.trim(),
      gender,
      age: parsedAge,
      birthday: birthday || null,
      bioNote: bioNote.trim(),
    });
  };

  const isLightSurface =
    theme === 'macchiato' ||
    activeThemeId === 'diwali' ||
    activeThemeId === 'navratri' ||
    activeThemeId === 'holi' ||
    activeThemeId === 'spring' ||
    activeThemeId === 'durga_puja' ||
    activeThemeId === 'ganesh_chaturthi' ||
    activeThemeId === 'raksha_bandhan' ||
    activeThemeId === 'makar_sankranti' ||
    activeThemeId === 'onam' ||
    activeThemeId === 'valentines';

  return (
    <div
      className="relative min-h-screen w-full flex flex-col overflow-x-hidden"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Cozy Soft Ambient Glass Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0 transition-colors duration-500"
          style={{
            background: isLightSurface
              ? 'radial-gradient(ellipse 68% 58% at 14% 18%, color-mix(in srgb, var(--warm) 22%, transparent), transparent 72%), radial-gradient(ellipse 62% 55% at 88% 80%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 70%), radial-gradient(ellipse 52% 48% at 52% 10%, rgba(255, 255, 255, 0.52), transparent 68%), var(--bg-canvas)'
              : 'radial-gradient(ellipse 68% 58% at 14% 18%, color-mix(in srgb, var(--warm) 18%, transparent), transparent 72%), radial-gradient(ellipse 62% 55% at 88% 80%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%), var(--bg-canvas)',
          }}
        />
        {/* Soft pillowy light orbs behind glass panels */}
        <div
          className="absolute -top-24 -left-20 h-[420px] w-[420px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, color-mix(in srgb, var(--warm) 26%, transparent), transparent 70%)',
          }}
        />
        <div
          className="absolute -bottom-28 right-8 h-[460px] w-[460px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%)',
          }}
        />
        <div
          className="absolute top-1/3 left-1/2 -translate-x-1/2 h-[320px] w-[320px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, color-mix(in srgb, var(--rose) 16%, transparent), transparent 72%)',
          }}
        />
      </div>

      {/* Frosted Glass Top Bar */}
      <header className="glass-nav sticky top-0 flex items-center justify-between px-6 md:px-10 h-16 border-b z-20">
        <KinfettiLogo />
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {themesEnabled && <FestivalThemeSelector />}
          <button
            type="button"
            onClick={onReplayStory}
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium opacity-80 hover:opacity-100 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Replay story</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="glass-input h-9 w-9 rounded-xl flex items-center justify-center cursor-pointer"
            aria-label="Toggle theme"
          >
            {theme === 'macchiato' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Split Stage */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-5 sm:px-8 md:px-10 py-8 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch relative z-10">
        {/* Left: Cozy Frosted Glass Auth Card */}
        <section className="lg:col-span-6 flex">
          <div className="glass-panel w-full rounded-[28px] p-6 sm:p-9 flex flex-col justify-center animate-slide-enter">
            <p className="text-xs font-medium tracking-wide" style={{ color: 'var(--warm)' }}>
              {detectedFestival && activeThemeId !== 'default'
                ? detectedFestival.greeting
                : mode === 'register'
                  ? 'Welcome to your cozy circle'
                  : 'Welcome back'}
            </p>
            <h1
              className="mt-2 font-display font-semibold tracking-tight text-balance leading-[1.14]"
              style={{ fontSize: 'clamp(1.8rem, 2.7vw, 2.45rem)' }}
            >
              {mode === 'register'
                ? 'Tell us a little about yourself.'
                : 'Sign in to your circle.'}
            </h1>
            <p
              className="mt-2.5 text-sm leading-relaxed max-w-md"
              style={{ color: 'var(--text-secondary)' }}
            >
              {mode === 'register'
                ? 'Create your personal profile to keep loved ones close, receive gentle reminders, and craft 3D diorama gifts.'
                : 'Enter your name and password to pick up right where you left off.'}
            </p>

            {/* Recessed Frosted Mode Toggle */}
            <div
              className="glass-track mt-6 inline-flex w-fit rounded-2xl p-1 gap-1"
              role="tablist"
              aria-label="Account mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className="px-4 py-2 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                style={
                  mode === 'register'
                    ? {
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                        boxShadow:
                          '0 6px 16px -4px color-mix(in srgb, var(--accent) 42%, transparent)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
              >
                Create profile
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className="px-4 py-2 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                style={
                  mode === 'signin'
                    ? {
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                        boxShadow:
                          '0 6px 16px -4px color-mix(in srgb, var(--accent) 42%, transparent)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
              >
                Sign in
              </button>
            </div>

            {activeError && (
              <div
                className="mt-5 rounded-2xl border px-4 py-3 text-sm flex items-start justify-between gap-3"
                style={{
                  borderColor: 'color-mix(in srgb, var(--danger) 55%, transparent)',
                  backgroundColor: 'color-mix(in srgb, var(--danger) 10%, var(--bg-elevated))',
                  color: 'var(--text-primary)',
                }}
                role="alert"
              >
                <span>{activeError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="text-xs underline shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Dismiss
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Name *
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    autoComplete={mode === 'register' ? 'name' : 'username'}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    maxLength={60}
                    className="glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={
                        mode === 'register' ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'register' ? 'At least 8 characters' : 'Your password'
                      }
                      maxLength={128}
                      className="glass-input w-full rounded-2xl pl-3.5 pr-10 py-2.5 text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
                      style={{ color: 'var(--text-secondary)' }}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {mode === 'register' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div ref={locationWrapRef} className="relative">
                      <label
                        htmlFor="auth-location"
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Location
                      </label>
                      <input
                        id="auth-location"
                        type="text"
                        autoComplete="off"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded={locationOpen && (locationSuggestions.length > 0 || locationLoading)}
                        aria-controls="auth-location-listbox"
                        value={location}
                        onFocus={() => setLocationOpen(true)}
                        onChange={(e) => {
                          setLocation(e.target.value);
                          setLocationOpen(true);
                        }}
                        onKeyDown={(e) => {
                          if (!locationOpen || locationSuggestions.length === 0) {
                            if (e.key === 'Escape') setLocationOpen(false);
                            return;
                          }
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setActiveSuggestionIdx((prev) => (prev + 1) % locationSuggestions.length);
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setActiveSuggestionIdx((prev) =>
                              prev <= 0 ? locationSuggestions.length - 1 : prev - 1,
                            );
                          } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                            e.preventDefault();
                            handleSelectLocation(locationSuggestions[activeSuggestionIdx].label);
                          } else if (e.key === 'Escape') {
                            setLocationOpen(false);
                          }
                        }}
                        placeholder="City, Country"
                        maxLength={80}
                        className="glass-input w-full rounded-2xl px-3.5 py-2.5 pr-9 text-sm outline-none"
                      />
                      {locationLoading && location.trim().length >= 2 && (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin absolute right-3 top-[38px]"
                          style={{ color: 'var(--text-muted)' }}
                          aria-hidden="true"
                        />
                      )}

                      {locationOpen && locationSuggestions.length > 0 && (
                        <ul
                          id="auth-location-listbox"
                          role="listbox"
                          className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl border p-1.5 shadow-xl max-h-56 overflow-y-auto backdrop-blur-md"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-strong)',
                          }}
                        >
                          {locationSuggestions.map((s, idx) => {
                            const active = idx === activeSuggestionIdx;
                            return (
                              <li key={s.label} role="option" aria-selected={active}>
                                <button
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelectLocation(s.label);
                                  }}
                                  onMouseEnter={() => setActiveSuggestionIdx(idx)}
                                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-sm transition-colors cursor-pointer"
                                  style={{
                                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                                    color: 'var(--text-primary)',
                                  }}
                                >
                                  <MapPin
                                    className="h-3.5 w-3.5 shrink-0"
                                    style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                                  />
                                  <span className="truncate">
                                    <span className="font-medium">{s.city}</span>
                                    {(s.state || s.country) && (
                                      <span style={{ color: 'var(--text-muted)' }}>
                                        {`, ${[s.state, s.country].filter(Boolean).join(', ')}`}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="auth-gender"
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Gender
                      </label>
                      <select
                        id="auth-gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                      >
                        <option
                          value=""
                          style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                        >
                          Select gender
                        </option>
                        {GENDER_OPTIONS.map((opt) => (
                          <option
                            key={opt}
                            value={opt}
                            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                          >
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="auth-birthday"
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Birthday
                      </label>
                      <input
                        id="auth-birthday"
                        type="date"
                        value={birthday}
                        onChange={(e) => handleBirthdayChange(e.target.value)}
                        max={getTodayLocalIso()}
                        className="glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="auth-age"
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Age
                      </label>
                      <input
                        id="auth-age"
                        type="number"
                        min={1}
                        max={120}
                        inputMode="numeric"
                        value={age}
                        onChange={(e) => handleAgeChange(e.target.value)}
                        placeholder="Your age"
                        className="glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-bio"
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Short bio or note
                    </label>
                    <textarea
                      id="auth-bio"
                      rows={2}
                      value={bioNote}
                      onChange={(e) => setBioNote(e.target.value)}
                      placeholder="A quick note about you or the people you want to stay close to"
                      maxLength={240}
                      className="glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none resize-none"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={signingIn}
                className="w-full flex items-center justify-center px-6 py-3.5 rounded-2xl font-semibold text-sm transition-transform duration-150 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                style={{
                  background:
                    'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 82%, var(--warm)) 100%)',
                  color: 'var(--accent-contrast)',
                  boxShadow:
                    '0 12px 26px -10px color-mix(in srgb, var(--accent) 55%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
                }}
              >
                {signingIn
                  ? mode === 'register'
                    ? 'Creating your profile...'
                    : 'Signing in...'
                  : mode === 'register'
                    ? 'Continue to Kinfetti'
                    : 'Sign in & continue'}
              </button>

              <div className="flex items-center gap-3" aria-hidden="true">
                <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-hairline)' }} />
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>or</span>
                <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-hairline)' }} />
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void loginWithGoogle()}
                className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-semibold text-sm disabled:opacity-60 cursor-pointer"
                style={{
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-primary)',
                  backgroundColor: 'var(--bg-surface, transparent)',
                }}
              >
                Continue with Google
              </button>

              <p className="text-xs leading-relaxed text-center" style={{ color: 'var(--text-muted)' }}>
                Your profile, circle, check-in notes, and crafted 3D gifts stay private to your account.
              </p>
            </form>
          </div>
        </section>

        {/* Right: Theme-Matched Visual Showcase Card */}
        <section className="lg:col-span-6 flex">
          <div
            className="glass-panel relative w-full overflow-hidden rounded-[28px] min-h-[340px] lg:min-h-[540px] flex flex-col justify-between p-6 sm:p-8 transition-all duration-500"
            style={{
              background:
                activeThemeId !== 'default'
                  ? 'var(--festival-hero-gradient)'
                  : isLightSurface
                    ? 'linear-gradient(145deg, color-mix(in srgb, var(--bg-elevated) 88%, var(--warm) 12%) 0%, color-mix(in srgb, var(--bg-mantle) 85%, var(--accent) 15%) 100%)'
                    : 'linear-gradient(145deg, color-mix(in srgb, var(--bg-elevated) 90%, var(--accent) 10%) 0%, color-mix(in srgb, var(--bg-mantle) 92%, var(--warm) 8%) 100%)',
              borderColor: 'var(--border-strong)',
            }}
          >
            {/* Subtle decorative backdrop rings */}
            <div
              className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full blur-3xl"
              style={{
                background: 'radial-gradient(circle, color-mix(in srgb, var(--rose) 28%, transparent), transparent 70%)',
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 -left-20 h-72 w-72 rounded-full blur-3xl"
              style={{
                background: 'radial-gradient(circle, color-mix(in srgb, var(--warm) 26%, transparent), transparent 70%)',
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-6 rounded-[22px] border opacity-35"
              style={{ borderColor: 'var(--border-strong)' }}
              aria-hidden="true"
            />

            {/* Top subtle theme label */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span
                className="text-xs font-medium tracking-wide"
                style={{ color: 'var(--warm)' }}
              >
                {activeThemeId !== 'default' ? `${activeTheme.name} Theme` : 'Everyday Sanctuary'}
              </span>
              <span
                className="text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                {activeTheme.tagline}
              </span>
            </div>

            {/* Centered Theme Illustration */}
            <div className="relative z-10 flex-1 flex items-center justify-center py-6">
              <div className="relative flex items-center justify-center animate-gentle-float">
                <div
                  className="absolute h-52 w-52 sm:h-60 sm:w-60 rounded-full blur-2xl opacity-50"
                  style={{
                    background:
                      'radial-gradient(circle, color-mix(in srgb, var(--rose) 38%, transparent), transparent 70%)',
                  }}
                  aria-hidden="true"
                />
                {activeThemeId === 'default' ? (
                  <DefaultLoginArtwork />
                ) : (
                  <div className="scale-[1.45] sm:scale-[1.65]">
                    <FestivalArtwork themeId={activeThemeId} phase="celebration" />
                  </div>
                )}
              </div>
            </div>

            {/* Theme-Matched Frosted Caption */}
            <div
              className="relative z-10 w-full rounded-[20px] border p-5 sm:p-6 backdrop-blur-md"
              style={{
                backgroundColor: isLightSurface
                  ? 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)'
                  : 'color-mix(in srgb, var(--bg-crust) 62%, transparent)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p
                className="font-display italic text-lg md:text-xl leading-snug text-balance"
                style={{ color: 'var(--text-primary)' }}
              >
                “Because sometimes, the smallest gesture means the most.”
              </p>
              <p className="mt-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                All-Occasion Collection
                <span aria-hidden="true"> · </span>
                3D Diorama Gift Studio
                <span aria-hidden="true"> · </span>
                Forgiving Streaks
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
