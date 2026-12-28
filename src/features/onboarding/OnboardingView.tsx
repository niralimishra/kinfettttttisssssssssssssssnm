import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { useFestival } from '../../contexts/FestivalContext';
import { KinfettiLogo } from '../../components/KinfettiLogo';
import { FestivalThemeSelector } from '../festivals/FestivalThemeSelector';

export const ONBOARDING_STORAGE_KEY = 'cozy_connection_onboarding_done';

export function hasCompletedOnboarding(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(): void {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
  } catch {
    // ignore
  }
}

interface SlideDef {
  id: number;
  chapter: string;
  heading: string;
  supporting: string;
  emotionalLine?: string;
}

const SLIDES: SlideDef[] = [
  {
    id: 1,
    chapter: 'Chapter 1 · The quiet drift',
    heading: 'Life moves fast, and the people we love can quietly slip out of reach.',
    supporting:
      'Days turn into weeks, routines take over, and even a simple check-in becomes easy to forget.',
  },
  {
    id: 2,
    chapter: 'Chapter 2 · Small gestures matter',
    heading: "The biggest distance isn't measured in miles, but in messages never sent.",
    supporting:
      'A thoughtful note, a gentle reminder, or a tiny handcrafted gift can remind someone they are still close to heart.',
  },
  {
    id: 3,
    chapter: 'Chapter 3 · Reconnect effortlessly',
    heading: 'Stay close to the people who matter. Make every little moment count.',
    supporting:
      'Build lasting warmth with gentle reminders, forgiving streaks, and personal 3D diorama gifts.',
    emotionalLine: 'Because staying close should never feel like a task.',
  },
];

function SlideIllustration({ slideId }: { slideId: number }) {
  if (slideId === 1) {
    // Two gentle drifting silhouettes / stepping stones connected by a soft dashed arc
    return (
      <svg viewBox="0 0 180 72" fill="none" className="w-40 h-16" aria-hidden="true">
        <path
          d="M28 48 C68 18, 112 18, 152 48"
          stroke="var(--text-muted)"
          strokeWidth="1.5"
          strokeDasharray="4 6"
          strokeLinecap="round"
          opacity="0.55"
        />
        <circle cx="28" cy="48" r="10" fill="var(--accent)" opacity="0.9" />
        <circle cx="28" cy="48" r="18" fill="var(--accent)" opacity="0.16" />
        <circle cx="152" cy="48" r="8" fill="var(--warm)" opacity="0.82" />
        <circle cx="152" cy="48" r="15" fill="var(--warm)" opacity="0.16" />
      </svg>
    );
  }
  if (slideId === 2) {
    // Warm envelope / miniature gift spark bridging the line
    return (
      <svg viewBox="0 0 180 72" fill="none" className="w-40 h-16" aria-hidden="true">
        <path
          d="M36 44 C64 26, 116 26, 144 44"
          stroke="var(--accent)"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.65"
        />
        <circle cx="36" cy="44" r="7" fill="var(--warm)" opacity="0.85" />
        <circle cx="144" cy="44" r="7" fill="var(--accent)" opacity="0.9" />
        <g transform="translate(74, 14)">
          <rect x="0" y="10" width="32" height="22" rx="5" fill="var(--bg-elevated)" stroke="var(--warm)" strokeWidth="1.6" />
          <path d="M16 10 V32 M0 20 H32" stroke="var(--warm)" strokeWidth="1.5" />
          <path d="M16 10 C11 2, 5 5, 8 10 Z" fill="var(--rose)" opacity="0.9" />
          <path d="M16 10 C21 2, 27 5, 24 10 Z" fill="var(--rose)" opacity="0.9" />
        </g>
      </svg>
    );
  }
  // Two circles brought close together inside a shared warm halo
  return (
    <svg viewBox="0 0 180 72" fill="none" className="w-40 h-16" aria-hidden="true">
      <circle cx="90" cy="36" r="30" fill="var(--accent)" opacity="0.12" />
      <circle cx="90" cy="36" r="20" fill="var(--warm)" opacity="0.16" />
      <circle cx="78" cy="36" r="11" fill="var(--accent)" opacity="0.92" />
      <circle cx="102" cy="36" r="11" fill="var(--warm)" opacity="0.88" />
      <path d="M90 14 L91.8 18.8 L96.8 19.2 L93 22.4 L94.2 27.2 L90 24.5 L85.8 27.2 L87 22.4 L83.2 19.2 L88.2 18.8 Z" fill="var(--rose)" opacity="0.9" />
    </svg>
  );
}

interface OnboardingViewProps {
  onFinish: () => void;
}

export function OnboardingView({ onFinish }: OnboardingViewProps) {
  const [index, setIndex] = useState(0);
  const { theme, toggleTheme } = useTheme();
  const { activeThemeId, themesEnabled } = useFestival();
  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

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

  const handleComplete = () => {
    markOnboardingCompleted();
    onFinish();
  };

  const handleContinue = () => {
    if (isLast) {
      handleComplete();
    } else {
      setIndex((prev) => Math.min(SLIDES.length - 1, prev + 1));
    }
  };

  const handleBack = () => {
    setIndex((prev) => Math.max(0, prev - 1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        handleContinue();
      } else if (e.key === 'ArrowLeft' && index > 0) {
        setIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden flex flex-col"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Pure theme-aware ambient glass backdrop (no background images) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background: isLightSurface
              ? 'radial-gradient(ellipse 68% 58% at 14% 18%, color-mix(in srgb, var(--warm) 22%, transparent), transparent 72%), radial-gradient(ellipse 62% 55% at 88% 80%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 70%), radial-gradient(ellipse 52% 48% at 52% 10%, rgba(255, 255, 255, 0.52), transparent 68%), color-mix(in srgb, var(--bg-canvas) 68%, transparent)'
              : 'radial-gradient(ellipse 68% 58% at 14% 18%, color-mix(in srgb, var(--warm) 18%, transparent), transparent 72%), radial-gradient(ellipse 62% 55% at 88% 80%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%), color-mix(in srgb, var(--bg-canvas) 74%, transparent)',
          }}
        />
        <div
          className="absolute -top-24 -left-20 h-[420px] w-[420px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, color-mix(in srgb, var(--warm) 26%, transparent), transparent 70%)',
          }}
        />
        <div
          className="absolute -bottom-28 right-8 h-[460px] w-[460px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 24%, transparent), transparent 70%)',
          }}
        />
        <div
          className="absolute top-1/3 left-1/2 -translate-x-1/2 h-[320px] w-[320px] rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, color-mix(in srgb, var(--rose) 15%, transparent), transparent 72%)',
          }}
        />
      </div>

      {/* Matching Frosted Glass Header */}
      <header className="glass-nav sticky top-0 z-20 flex items-center justify-between px-6 md:px-10 h-16 border-b">
        <KinfettiLogo />
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {themesEnabled && <FestivalThemeSelector />}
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

      {/* Centered 3-Slide Frosted Glass Story Card */}
      <main className="relative z-10 flex-1 w-full max-w-[960px] mx-auto px-5 sm:px-8 py-10 md:py-16 flex items-center justify-center">
        <section
          className="glass-panel w-full rounded-[28px] p-7 sm:p-11 md:p-14 flex flex-col justify-between min-h-[420px]"
          aria-live="polite"
        >
          <div>
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-medium tracking-wide" style={{ color: 'var(--warm)' }}>
                {slide.chapter}
              </p>
              <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                {index + 1} / {SLIDES.length}
              </span>
            </div>

            <div key={slide.id} className="mt-7 animate-slide-enter">
              <div className="mb-6">
                <SlideIllustration slideId={slide.id} />
              </div>

              <h1
                className="font-display font-semibold tracking-tight text-balance leading-[1.16] max-w-2xl"
                style={{
                  fontSize: 'clamp(1.85rem, 3.6vw, 3rem)',
                  color: 'var(--text-primary)',
                }}
              >
                {slide.heading}
              </h1>

              <p
                className="mt-4 text-base md:text-lg leading-relaxed max-w-xl"
                style={{ color: 'var(--text-secondary)' }}
              >
                {slide.supporting}
              </p>

              {slide.emotionalLine && (
                <p
                  className="mt-5 font-display italic text-lg md:text-xl"
                  style={{ color: 'var(--accent)' }}
                >
                  “{slide.emotionalLine}”
                </p>
              )}
            </div>
          </div>

          {/* 3-slide progress & navigation footer */}
          <div
            className="mt-12 pt-6 border-t flex flex-wrap items-center justify-between gap-5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div
              className="flex items-center gap-2.5"
              role="tablist"
              aria-label="Story progress"
            >
              {SLIDES.map((s, i) => {
                const active = i === index;
                const visited = i < index;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Go to slide ${i + 1}`}
                    onClick={() => setIndex(i)}
                    className="rounded-full transition-all duration-300 cursor-pointer"
                    style={{
                      width: active ? '28px' : '10px',
                      height: '10px',
                      backgroundColor: active
                        ? 'var(--accent)'
                        : visited
                          ? 'var(--warm)'
                          : 'color-mix(in srgb, var(--text-primary) 22%, transparent)',
                    }}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2.5">
              {index > 0 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-2xl transition-opacity opacity-80 hover:opacity-100 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleComplete}
                  className="px-4 py-2.5 text-sm font-medium rounded-2xl transition-opacity opacity-80 hover:opacity-100 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Skip
                </button>
              )}

              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-2xl transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  background:
                    'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 82%, var(--warm)) 100%)',
                  color: 'var(--accent-contrast)',
                  boxShadow:
                    '0 12px 24px -10px color-mix(in srgb, var(--accent) 52%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
                }}
              >
                <span>{isLast ? 'Get started' : 'Continue'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
