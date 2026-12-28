import { useTheme } from '../contexts/ThemeContext';
import { useFestival } from '../contexts/FestivalContext';
import type { FestivalThemeId } from '../shared/festivals';

interface KinfettiLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Tiny themed ornament perched on the top-left corner of the capital "K" in Kinfetti.
 * Adapts automatically to the active festival theme and light/dark base theme.
 */
function KOrnament({ themeId }: { themeId: FestivalThemeId }) {
  // Position tuned for Gilded Winter / Fraunces uppercase "K"
  const capClass =
    'pointer-events-none select-none absolute -top-[0.44em] -left-[0.28em] w-[0.95em] h-[0.78em] origin-bottom-right logo-cap-sway';
  const uprightClass =
    'pointer-events-none select-none absolute -top-[0.5em] -left-[0.24em] w-[0.95em] h-[0.78em]';

  switch (themeId) {
    case 'christmas':
      // Classic Santa cap perched on K
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={capClass}>
          <path d="M5 20 C6 8, 17 3, 29 9 C25 11, 22 14, 21 20 Z" fill="#d93b3b" stroke="#8f1e1e" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M16 9 C22 7, 27 8, 30 12" stroke="#f06868" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
          <circle cx="30" cy="12" r="3.4" fill="#fffaf5" stroke="#dfd5cc" strokeWidth="1" />
          <rect x="3" y="18.5" width="20" height="5.8" rx="2.9" fill="#fffaf5" stroke="#dfd5cc" strokeWidth="1" />
        </svg>
      );

    case 'diwali':
      // Glowing miniature diya with flickering flame
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={uprightClass} style={{ left: '-0.22em' }}>
          <circle cx="17" cy="9" r="7" fill="#f5c85c" opacity="0.28" />
          <path
            d="M17 2 C19.5 6, 21.2 8.2, 20.6 11.4 C20 13.8, 14 13.8, 13.4 11.4 C12.8 8.2, 14.5 6, 17 2 Z"
            fill="#f7b733"
            className="animate-diya-flicker"
          />
          <path
            d="M17 5.5 C18.3 7.8, 18.8 9.2, 18.4 11 C18 12.2, 16 12.2, 15.6 11 C15.2 9.2, 15.7 7.8, 17 5.5 Z"
            fill="#fff5c0"
          />
          <path d="M6 15 C8 22.5, 26 22.5, 28 15 C24 17, 10 17, 6 15 Z" fill="#b85a2c" stroke="#7d3616" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M9 17.5 Q17 20 25 17.5" stroke="#e8b85a" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'holi':
      // Festive gulal-splashed party cap
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={capClass}>
          <path d="M5 21 L18 3 L24 21 Z" fill="#c81d77" stroke="#85104d" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M9 16 L21.5 11.5 L23 16 Z" fill="#ffd166" />
          <path d="M6.5 19.5 L22.5 17 L23.5 21 L5.5 21 Z" fill="#2ec4b6" />
          <circle cx="18" cy="3.5" r="3" fill="#ff9f1c" stroke="#b56700" strokeWidth="0.9" />
          <circle cx="4" cy="9" r="1.8" fill="#2ec4b6" />
          <circle cx="28" cy="6" r="2.1" fill="#ff3e8a" />
          <circle cx="30" cy="14" r="1.6" fill="#ffd166" />
        </svg>
      );

    case 'spring':
      // Blossom flower perched gently on K
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={uprightClass} style={{ transform: 'rotate(-10deg)', top: '-0.44em' }}>
          <path d="M18 19 C11 22, 6 19, 4 14 C10 13, 14 14, 18 19 Z" fill="#5da649" />
          <path d="M18 19 C25 22, 30 19, 32 14 C26 13, 22 14, 18 19 Z" fill="#77bf60" />
          <circle cx="18" cy="7.5" r="4.2" fill="#f7a8c4" />
          <circle cx="23.5" cy="11.5" r="4.2" fill="#f7b9d0" />
          <circle cx="21.4" cy="17.8" r="4.2" fill="#f7a8c4" />
          <circle cx="14.6" cy="17.8" r="4.2" fill="#f7b9d0" />
          <circle cx="12.5" cy="11.5" r="4.2" fill="#f7a8c4" />
          <circle cx="18" cy="13" r="3.2" fill="#f7d154" />
        </svg>
      );

    case 'navratri':
      // Embroidered festive cap / pagdi crest
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={capClass}>
          <path d="M5 20 C5 10, 12 7, 19 8 C24 8.5, 27 12, 26 20 Z" fill="#b83b32" stroke="#78201a" strokeWidth="1.2" />
          <path d="M6 16 Q16 10 26 16" stroke="#f0c45c" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M19 8 C22 3, 27 2, 30 5 C27 7, 23 8, 20 10 Z" fill="#f0c45c" stroke="#9e741c" strokeWidth="0.9" />
          <rect x="4" y="18.5" width="23" height="4.2" rx="2.1" fill="#f0c45c" stroke="#9e741c" strokeWidth="0.9" />
        </svg>
      );

    case 'durga_puja':
      // Graceful golden crown / lotus crest
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={capClass}>
          <path d="M4 21 L6 9 L12 15 L17 4 L22 15 L28 9 L30 21 Z" fill="#e5b84b" stroke="#946c15" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="17" cy="14" r="2.6" fill="#9e192d" />
          <circle cx="10.5" cy="16.5" r="1.6" fill="#9e192d" />
          <circle cx="23.5" cy="16.5" r="1.6" fill="#9e192d" />
          <rect x="4" y="19.5" width="26" height="3.8" rx="1.9" fill="#9e192d" />
        </svg>
      );

    case 'ganesh_chaturthi':
      // Saffron festive cap with golden trim
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={capClass}>
          <path d="M5 20 C6 10, 12 4, 18 4 C24 4, 29 10, 29 20 Z" fill="#e0651f" stroke="#993a09" strokeWidth="1.2" />
          <path d="M18 4 C19.5 1.5, 22 1.8, 22 4" stroke="#f5c85c" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M6 16.5 Q17 13 28 16.5" stroke="#f5cb6e" strokeWidth="1.6" />
          <circle cx="17.5" cy="12" r="2.2" fill="#f5cb6e" />
          <rect x="4" y="19" width="26" height="4" rx="2" fill="#f5cb6e" stroke="#a6740d" strokeWidth="0.9" />
        </svg>
      );

    case 'janmashtami':
      // Peacock feather (mor pankh) tucked at K
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={uprightClass} style={{ transform: 'rotate(-18deg)', top: '-0.52em', left: '-0.3em' }}>
          <path d="M12 25 C14 18, 17 12, 23 6" stroke="#f2c14e" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="22" cy="9.5" rx="7.5" ry="9.5" transform="rotate(24 22 9.5)" fill="#2a9d8f" stroke="#1b6f66" strokeWidth="1" />
          <ellipse cx="22" cy="10" rx="5" ry="6.5" transform="rotate(24 22 10)" fill="#f2c14e" />
          <ellipse cx="22" cy="10.4" rx="3.2" ry="4.2" transform="rotate(24 22 10.4)" fill="#264b8a" />
          <circle cx="22.4" cy="10.8" r="1.7" fill="#0d1b36" />
        </svg>
      );

    case 'raksha_bandhan':
      // Soft rose silk bow perched on K
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={capClass}>
          <path d="M18 15 C12 7, 4 8, 5 15 C6 22, 13 21, 18 15 Z" fill="#e67399" stroke="#a83b5f" strokeWidth="1.1" />
          <path d="M18 15 C24 7, 32 8, 31 15 C30 22, 23 21, 18 15 Z" fill="#f08eae" stroke="#a83b5f" strokeWidth="1.1" />
          <path d="M16 17 L12 25" stroke="#e6be6c" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M20 17 L24 25" stroke="#e6be6c" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18" cy="15" r="3.6" fill="#f2cf78" stroke="#a87c1c" strokeWidth="1" />
        </svg>
      );

    case 'eid':
      // Golden crescent moon & tiny star
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={uprightClass} style={{ left: '-0.25em' }}>
          <path
            d="M21.5 3.5 A10.5 10.5 0 1 0 27.5 19.5 A8.2 8.2 0 1 1 21.5 3.5 Z"
            fill="#e8c468"
            stroke="#a88424"
            strokeWidth="0.9"
          />
          <path
            d="M26 6.5 L27.1 9.5 L30.2 9.6 L27.8 11.5 L28.6 14.5 L26 12.7 L23.4 14.5 L24.2 11.5 L21.8 9.6 L24.9 9.5 Z"
            fill="#f7e49e"
            className="animate-twinkle"
          />
        </svg>
      );

    case 'makar_sankranti':
      // Sunlit diamond kite gliding off K
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={uprightClass} style={{ transform: 'rotate(-16deg)', left: '-0.3em' }}>
          <path d="M16 20 C12 24, 9 23, 6 26" stroke="#1c78b8" strokeWidth="1.2" strokeLinecap="round" />
          <polygon points="18,2 28,12 16,21 8,11" fill="#f5a623" stroke="#b56700" strokeWidth="1.1" strokeLinejoin="round" />
          <polygon points="18,2 28,12 17,11.5" fill="#e05a1e" />
          <line x1="18" y1="2" x2="16" y2="21" stroke="#fff3d6" strokeWidth="0.9" />
          <line x1="8" y1="11" x2="28" y2="12" stroke="#fff3d6" strokeWidth="0.9" />
        </svg>
      );

    case 'onam':
      // Golden marigold crown / kasavu cap
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={capClass}>
          <path d="M5 20 C6 11, 13 7, 20 8 C26 9, 29 14, 28 20 Z" fill="#fff8e6" stroke="#c9961d" strokeWidth="1.2" />
          <rect x="4" y="18.5" width="25" height="4.2" rx="2.1" fill="#c9961d" />
          <circle cx="11" cy="14" r="2.2" fill="#e06a4a" />
          <circle cx="17" cy="12" r="2.5" fill="#f0ca59" />
          <circle cx="23" cy="14" r="2.2" fill="#3e7a44" />
        </svg>
      );

    case 'shivaratri':
      // Silver crescent moon with soft star
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={uprightClass} style={{ top: '-0.48em' }}>
          <path
            d="M21 4 A10 10 0 1 0 26.5 19.5 A7.8 7.8 0 1 1 21 4 Z"
            fill="#dce3fa"
            stroke="#8e98d8"
            strokeWidth="0.9"
          />
          <circle cx="25.5" cy="9.5" r="2" fill="#e6b87d" className="animate-twinkle" />
        </svg>
      );

    case 'valentines':
      // Romantic crimson & blush heart perched on K
      return (
        <svg viewBox="0 0 36 28" fill="none" aria-hidden="true" className={uprightClass} style={{ transform: 'rotate(-14deg)', top: '-0.48em', left: '-0.28em' }}>
          <path
            d="M18 23.5 C18 23.5 6 16.2 6 9 C6 4.8 9.2 2 13 2 C15.4 2 17.2 3.3 18 5 C18.8 3.3 20.6 2 23 2 C26.8 2 30 4.8 30 9 C30 16.2 18 23.5 18 23.5 Z"
            fill="#f73b49"
            stroke="#8c1d2c"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M10.5 8.5 C10.8 6.4 12.6 5.2 14.4 5.5"
            stroke="#ffb7c5"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M30 4.8 C30 4.8 27 2.8 27 1 C27 0.2 28 -0.2 28.9 0.2 C29.4 0.4 29.8 0.8 30 1.2 C30.2 0.8 30.6 0.4 31.1 0.2 C32 -0.2 33 0.2 33 1 C33 2.8 30 4.8 30 4.8 Z"
            fill="#ff8fa3"
            transform="translate(-1, 3) scale(0.95)"
          />
        </svg>
      );

    default:
      // No ornament or emoji on the default theme
      return null;
  }
}

const SIZE_CLASSES: Record<NonNullable<KinfettiLogoProps['size']>, string> = {
  sm: 'text-xl',
  md: 'text-2xl',
  lg: 'text-4xl',
};

export function KinfettiLogo({ size = 'md', className = '' }: KinfettiLogoProps) {
  const { theme } = useTheme();
  const { activeThemeId } = useFestival();

  const color =
    activeThemeId !== 'default'
      ? 'var(--festival-brand)'
      : theme === 'macchiato'
        ? '#2c6478'
        : '#ef9f76';

  return (
    <span
      className={`font-brand ${SIZE_CLASSES[size]} leading-none whitespace-nowrap shrink-0 inline-flex items-baseline transition-colors duration-500 ${className}`}
      style={{ color }}
      aria-label="Kinfetti"
    >
      <span className="relative inline-block">
        <KOrnament themeId={activeThemeId} />
        <span aria-hidden="true">K</span>
      </span>
      <span aria-hidden="true">infetti</span>
    </span>
  );
}
