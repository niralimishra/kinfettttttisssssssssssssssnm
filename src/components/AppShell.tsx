import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Moon, PartyPopper, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useFestival } from '../contexts/FestivalContext';
import { useAuth } from '../contexts/AuthContext';
import {
  AVATAR_ANIMALS,
  AvatarCircle,
  encodeAvatarValue,
  parseAvatarValue,
} from './AvatarCircle';
import { FestivalThemeSelector } from '../features/festivals/FestivalThemeSelector';
import { KinfettiLogo } from './KinfettiLogo';
import { GiftActivityPopover } from './GiftActivityPopover';

interface AppShellProps {
  children: ReactNode;
  fullBleed?: boolean;
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Home' },
  { to: '/connections', label: 'Connections' },
  { to: '/studio', label: 'Gift Studio' },
  { to: '/gifts', label: 'Gifts' },
];

function CrystalIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="cc-crystal-top" x1="33" y1="15" x2="69" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8bd5ca" />
          <stop offset="100%" stopColor="#91d7e3" />
        </linearGradient>
        <linearGradient id="cc-crystal-left" x1="34" y1="14" x2="26" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a6da95" />
          <stop offset="55%" stopColor="#8bd5ca" />
          <stop offset="100%" stopColor="#f0c6c6" />
        </linearGradient>
        <linearGradient id="cc-crystal-sky" x1="68" y1="8" x2="43" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#91d7e3" />
          <stop offset="55%" stopColor="#8aadf4" />
          <stop offset="100%" stopColor="#b7bdf8" />
        </linearGradient>
        <linearGradient id="cc-crystal-coral" x1="42" y1="62" x2="85" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5a97f" />
          <stop offset="65%" stopColor="#ee99a0" />
          <stop offset="100%" stopColor="#ed8796" />
        </linearGradient>
        <linearGradient id="cc-crystal-yellow" x1="36" y1="81" x2="77" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5e0dc" />
          <stop offset="40%" stopColor="#eed49f" />
          <stop offset="100%" stopColor="#f5a97f" />
        </linearGradient>
        <linearGradient id="cc-crystal-blush" x1="18" y1="57" x2="41" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5bde6" />
          <stop offset="100%" stopColor="#f0c6c6" />
        </linearGradient>
      </defs>

      {/* Top teal/mint cap */}
      <polygon points="33,15 69,6 49,30" fill="url(#cc-crystal-top)" />
      {/* Left tall mint-to-blush facet */}
      <polygon points="33,15 49,30 41,63 18,57" fill="url(#cc-crystal-left)" />
      {/* Bottom-left soft pink facet */}
      <polygon points="18,57 41,63 35,82" fill="url(#cc-crystal-blush)" />
      {/* Center-upper sky/lavender facet */}
      <polygon points="69,6 80,26 41,63 49,30" fill="url(#cc-crystal-sky)" />
      {/* Diagonal peach/coral facet */}
      <polygon points="80,26 86,43 76,56 41,63" fill="url(#cc-crystal-coral)" />
      {/* Bottom warm yellow facet */}
      <polygon points="41,63 76,56 64,79 35,82" fill="url(#cc-crystal-yellow)" />

      {/* Subtle inner ridge sheen */}
      <path
        d="M33 15L49 30L69 6M49 30L41 63M80 26L41 63L76 56M18 57L41 63L35 82"
        stroke="#24273a"
        strokeOpacity="0.2"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Crisp dark silhouette outline for contrast on blue badge */}
      <polygon
        points="33,15 69,6 80,26 86,43 76,56 64,79 35,82 18,57"
        fill="none"
        stroke="#181926"
        strokeWidth="5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AppShell({ children, fullBleed = false }: AppShellProps) {
  const { theme, toggleTheme } = useTheme();
  const { themesEnabled, setThemesEnabled } = useFestival();
  const { profile, setProfile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pointsOpen, setPointsOpen] = useState(false);

  const handleQuickAvatar = async (encoded: string) => {
    if (profile) {
      setProfile({ ...profile, avatarHue: encoded });
    }
    try {
      const { api } = await import('../lib/api');
      const res = await api.updateProfile({ avatarHue: encoded });
      setProfile(res.profile);
    } catch {
      // optimistic UI already applied
    }
  };

  const handleToggleTheme = async () => {
    const next = theme === 'macchiato' ? 'latte' : 'macchiato';
    toggleTheme();
    try {
      const { api } = await import('../lib/api');
      await api.updateProfile({ preferredTheme: next });
    } catch {
      // local preference already applied
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* 3-Zone Single-Row Top Bar Contract */}
      <header
        className="sticky top-0 z-30 border-b px-5 md:px-8 h-16 flex items-center justify-between gap-8"
        style={{
          backgroundColor: 'var(--bg-mantle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Zone 1: Single-line themed brand wordmark */}
        <NavLink
          to="/dashboard"
          className="inline-flex items-center whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
        >
          <KinfettiLogo />
        </NavLink>

        {/* Zone 2: 4 hanging gift-tag navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex gift-tag-nav"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className="gift-tag"
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: Festival selector + points + primary action + account menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 relative">
          {themesEnabled && <FestivalThemeSelector />}

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setPointsOpen((prev) => !prev);
            }}
            className="h-9 px-3 rounded-lg flex items-center gap-1.5 transition-all hover:opacity-90 border cursor-pointer whitespace-nowrap shrink-0"
            style={{
              borderColor: pointsOpen ? 'var(--accent)' : 'rgba(24, 25, 38, 0.16)',
              color: 'var(--festival-points-text, #181926)',
              backgroundColor: 'var(--festival-points-bg, #8aadf4)',
              boxShadow: pointsOpen ? '0 0 0 2px color-mix(in srgb, var(--accent) 40%, transparent)' : 'none',
            }}
            aria-label={`${profile?.warmthPoints ?? 0} warmth points — view gift days graph`}
            aria-expanded={pointsOpen}
            title="View your gift days & streak"
          >
            <CrystalIcon />
            <span className="font-mono-tabular text-sm font-bold leading-none">
              {profile?.warmthPoints ?? 0}
            </span>
          </button>

          {pointsOpen && (
            <GiftActivityPopover
              warmthPoints={profile?.warmthPoints ?? 0}
              onClose={() => setPointsOpen(false)}
              onCreateGift={() => {
                setPointsOpen(false);
                navigate('/studio');
              }}
              onViewGifts={() => {
                setPointsOpen(false);
                navigate('/gifts');
              }}
            />
          )}

          <button
            type="button"
            onClick={() => navigate('/studio')}
            className="hidden sm:inline-flex items-center px-4 py-2 text-sm font-semibold rounded-lg transition-all hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--festival-cta-bg, #c6a0f6)',
              color: 'var(--festival-cta-text, #181926)',
            }}
          >
            Create Gift
          </button>

          <button
            type="button"
            onClick={() => {
              setPointsOpen(false);
              setMenuOpen((prev) => !prev);
            }}
            className="rounded-full cursor-pointer transition-transform hover:scale-105"
            style={{
              boxShadow: '0 0 0 2.5px var(--festival-avatar-ring, #f5bde6)',
            }}
            aria-label="Account menu"
            aria-expanded={menuOpen}
          >
            <AvatarCircle
              name={profile?.displayName || profile?.email || 'U'}
              colorKey={profile?.avatarHue || 'mauve'}
              size="sm"
            />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                className="absolute right-0 top-12 z-40 w-60 rounded-xl border p-2 shadow-xl"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <div className="px-3 py-2 border-b mb-1" style={{ borderColor: 'var(--border-hairline)' }}>
                  <p className="text-sm font-semibold truncate">{profile?.displayName || 'Friend'}</p>
                  <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    {profile?.email}
                  </p>
                </div>

                {/* One-click cute animal avatar switcher */}
                <div className="px-2 py-2 border-b mb-1" style={{ borderColor: 'var(--border-hairline)' }}>
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    Quick Avatar
                  </p>
                  <div className="grid grid-cols-4 gap-1">
                    {AVATAR_ANIMALS.map((item) => {
                      const current = parseAvatarValue(profile?.avatarHue);
                      const active = current.animalId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleQuickAvatar(encodeAvatarValue(current.colorKey, item.id))}
                          className="flex flex-col items-center gap-0.5 rounded-lg p-1 transition-all cursor-pointer hover:scale-105"
                          style={{
                            backgroundColor: active ? 'var(--bg-mantle)' : 'transparent',
                            boxShadow: active ? '0 0 0 1.5px var(--accent)' : 'none',
                          }}
                          title={item.label}
                          aria-label={`Switch avatar to ${item.label}`}
                          aria-pressed={active}
                        >
                          <AvatarCircle name={item.label} colorKey={current.colorKey} animal={item.id} size="sm" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/account');
                  }}
                  className="w-full text-left px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                >
                  Account & avatar colors
                </button>
                <div className="md:hidden border-b pb-1 mb-1" style={{ borderColor: 'var(--border-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/dashboard');
                    }}
                    className="w-full text-left px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                  >
                    Home
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/connections');
                    }}
                    className="w-full text-left px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                  >
                    Connections
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/studio');
                    }}
                    className="w-full text-left px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                  >
                    Gift Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/gifts');
                    }}
                    className="w-full text-left px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                  >
                    Gifts
                  </button>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await handleToggleTheme();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                  aria-label={
                    theme === 'macchiato'
                      ? 'Switch to Catppuccin Frappé theme'
                      : 'Switch to Misty Blue theme'
                  }
                >
                  <span className="flex items-center gap-2">
                    {theme === 'macchiato' ? (
                      <Sun className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <Moon className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    )}
                    <span>{theme === 'macchiato' ? 'Light theme' : 'Dark theme'}</span>
                  </span>
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {theme === 'macchiato' ? 'Misty Blue' : 'Frappé'}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={themesEnabled}
                  onClick={() => setThemesEnabled(!themesEnabled)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                  title="Festival themes recolour the app during festivals. Turn off to always use the default colours."
                >
                  <span className="flex items-center gap-2">
                    <PartyPopper className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    <span>Festival themes</span>
                  </span>
                  <span
                    className="relative inline-block h-5 w-9 rounded-full transition-colors"
                    style={{ backgroundColor: themesEnabled ? 'var(--accent)' : 'var(--border-strong)' }}
                    aria-hidden="true"
                  >
                    <span
                      className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all"
                      style={{ left: themesEnabled ? '18px' : '2px' }}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setMenuOpen(false);
                    await signOutUser();
                    navigate('/login');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors hover:opacity-90 cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className={fullBleed ? 'flex-1 relative min-h-[calc(100vh-4rem)]' : 'flex-1 w-full max-w-[1200px] mx-auto px-5 md:px-8 py-8'}>
        {children}
      </main>
    </div>
  );
}
