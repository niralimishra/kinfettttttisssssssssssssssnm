import { useTheme } from '../contexts/ThemeContext';
import { getAvatarHex } from '../shared/palette';

export type AvatarAnimalId =
  | 'cat'
  | 'dog'
  | 'shiba'
  | 'bunny'
  | 'bear'
  | 'panda'
  | 'fox'
  | 'frog';

export const AVATAR_ANIMALS: { id: AvatarAnimalId; label: string }[] = [
  { id: 'cat', label: 'Cat' },
  { id: 'dog', label: 'Puppy' },
  { id: 'shiba', label: 'Shiba' },
  { id: 'bunny', label: 'Bunny' },
  { id: 'bear', label: 'Bear' },
  { id: 'panda', label: 'Panda' },
  { id: 'fox', label: 'Fox' },
  { id: 'frog', label: 'Frog' },
];

const VALID_ANIMALS = new Set<string>(AVATAR_ANIMALS.map((a) => a.id));

/**
 * Parse a persisted avatar string ("mauve" or "mauve:dog") into its color key and animal id.
 * Keeps full backward compatibility with legacy color-only values.
 */
export function parseAvatarValue(raw?: string | null): {
  colorKey: string;
  animalId: AvatarAnimalId;
} {
  if (!raw) return { colorKey: 'mauve', animalId: 'cat' };
  const [colorPart, animalPart] = raw.split(':');
  const colorKey = colorPart || 'mauve';
  const animalId: AvatarAnimalId =
    animalPart && VALID_ANIMALS.has(animalPart)
      ? (animalPart as AvatarAnimalId)
      : 'cat';
  return { colorKey, animalId };
}

/**
 * Encode a color key and animal id back into a single short string (<= 32 chars)
 * compatible with existing user/connection storage.
 */
export function encodeAvatarValue(colorKey: string, animalId: AvatarAnimalId): string {
  const cleanColor = (colorKey || 'mauve').split(':')[0];
  return animalId === 'cat' ? cleanColor : `${cleanColor}:${animalId}`;
}

interface AvatarCircleProps {
  name: string;
  colorKey: string;
  size?: 'sm' | 'md' | 'lg';
  animal?: AvatarAnimalId;
}

function renderAnimalSvg(animal: AvatarAnimalId, strokeColor: string) {
  switch (animal) {
    case 'dog':
      return (
        <>
          {/* Floppy caramel puppy ears */}
          <path
            d="M17 24 C9 25 7 38 11 45 C14 49 18 44 19 36 Z"
            fill="#c98e5b"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M47 24 C55 25 57 38 53 45 C50 49 46 44 45 36 Z"
            fill="#c98e5b"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Rounded cozy puppy head */}
          <ellipse cx="32" cy="34" rx="19" ry="17.5" fill="#fff8ee" stroke={strokeColor} strokeWidth="2.8" />
          {/* Cute caramel eye patch */}
          <ellipse cx="23.5" cy="32" rx="7.5" ry="7" fill="#d9a16d" opacity="0.88" />
          {/* Rosy cheeks */}
          <ellipse cx="19.5" cy="39.5" rx="3.2" ry="1.9" fill="#f5a6c1" opacity="0.7" />
          <ellipse cx="44.5" cy="39.5" rx="3.2" ry="1.9" fill="#f5a6c1" opacity="0.7" />
          {/* Eyes */}
          <circle cx="24" cy="32.5" r="2.7" fill={strokeColor} />
          <circle cx="40" cy="32.5" r="2.7" fill={strokeColor} />
          <circle cx="24.9" cy="31.5" r="0.95" fill="#ffffff" />
          <circle cx="40.9" cy="31.5" r="0.95" fill="#ffffff" />
          {/* Happy little tongue */}
          <path
            d="M29.8 43.2 C29.8 47 34.2 47 34.2 43.2 Z"
            fill="#f2849e"
            stroke={strokeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Cute button nose */}
          <ellipse cx="32" cy="37.2" rx="3.6" ry="2.6" fill={strokeColor} />
          <ellipse cx="31" cy="36.3" rx="1.1" ry="0.65" fill="#ffffff" opacity="0.75" />
          {/* Sweet smile */}
          <path
            d="M26.5 41.2 Q29.2 44.2 32 41.2 Q34.8 44.2 37.5 41.2"
            stroke={strokeColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'shiba':
      return (
        <>
          {/* Pointed golden ears */}
          <path d="M15 29 L12 12 L27 20 Z" fill="#e69f56" stroke={strokeColor} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M49 29 L52 12 L37 20 Z" fill="#e69f56" stroke={strokeColor} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M17.5 25 L16 17 L24 21.5 Z" fill="#fff3e0" />
          <path d="M46.5 25 L48 17 L40 21.5 Z" fill="#fff3e0" />
          {/* Head */}
          <ellipse cx="32" cy="36" rx="20" ry="17" fill="#e69f56" stroke={strokeColor} strokeWidth="2.8" />
          {/* Fluffy cream cheeks & snout mask */}
          <path
            d="M14 40 Q18 32 27 36 Q32 30 37 36 Q46 32 50 40 C47 50 38 52.5 32 52.5 C26 52.5 17 50 14 40 Z"
            fill="#fff8ee"
          />
          {/* Re-stroke outer head cleanly */}
          <ellipse cx="32" cy="36" rx="20" ry="17" fill="none" stroke={strokeColor} strokeWidth="2.8" />
          {/* Signature Shiba eyebrows */}
          <ellipse cx="24" cy="27.5" rx="2.5" ry="1.5" fill="#fff8ee" />
          <ellipse cx="40" cy="27.5" rx="2.5" ry="1.5" fill="#fff8ee" />
          {/* Rosy cheeks */}
          <ellipse cx="20" cy="40" rx="3.2" ry="1.9" fill="#f5a6c1" opacity="0.65" />
          <ellipse cx="44" cy="40" rx="3.2" ry="1.9" fill="#f5a6c1" opacity="0.65" />
          {/* Eyes */}
          <circle cx="24" cy="33.5" r="2.6" fill={strokeColor} />
          <circle cx="40" cy="33.5" r="2.6" fill={strokeColor} />
          <circle cx="24.9" cy="32.5" r="0.9" fill="#ffffff" />
          <circle cx="40.9" cy="32.5" r="0.9" fill="#ffffff" />
          {/* Nose & happy smile */}
          <ellipse cx="32" cy="38" rx="3" ry="2.2" fill={strokeColor} />
          <path
            d="M27.5 42.2 Q29.7 45 32 42.2 Q34.3 45 36.5 42.2"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'bunny':
      return (
        <>
          {/* Tall cute bunny ears */}
          <ellipse
            cx="22.5"
            cy="18"
            rx="5.8"
            ry="13.5"
            transform="rotate(-10 22.5 18)"
            fill="#fffdf9"
            stroke={strokeColor}
            strokeWidth="2.8"
          />
          <ellipse
            cx="41.5"
            cy="18"
            rx="5.8"
            ry="13.5"
            transform="rotate(10 41.5 18)"
            fill="#fffdf9"
            stroke={strokeColor}
            strokeWidth="2.8"
          />
          <ellipse cx="22.5" cy="18.5" rx="2.9" ry="9" transform="rotate(-10 22.5 18.5)" fill="#f8bdd6" />
          <ellipse cx="41.5" cy="18.5" rx="2.9" ry="9" transform="rotate(10 41.5 18.5)" fill="#f8bdd6" />
          {/* Soft plump bunny head */}
          <ellipse cx="32" cy="39" rx="19.5" ry="16" fill="#fffdf9" stroke={strokeColor} strokeWidth="2.8" />
          {/* Rosy cheeks */}
          <ellipse cx="20.2" cy="42.5" rx="3.5" ry="2.1" fill="#f5a6c1" opacity="0.72" />
          <ellipse cx="43.8" cy="42.5" rx="3.5" ry="2.1" fill="#f5a6c1" opacity="0.72" />
          {/* Eyes */}
          <circle cx="24.2" cy="37" r="2.7" fill={strokeColor} />
          <circle cx="39.8" cy="37" r="2.7" fill={strokeColor} />
          <circle cx="25.1" cy="36" r="0.95" fill="#ffffff" />
          <circle cx="40.7" cy="36" r="0.95" fill="#ffffff" />
          {/* Tiny pink bunny nose */}
          <ellipse cx="32" cy="41" rx="2.6" ry="1.9" fill="#f29cb8" stroke={strokeColor} strokeWidth="1.2" />
          <path
            d="M28 44.8 Q30 47.2 32 44.8 Q34 47.2 36 44.8"
            stroke={strokeColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'bear':
      return (
        <>
          {/* Round fuzzy bear ears */}
          <circle cx="16.5" cy="22" r="7.5" fill="#a87654" stroke={strokeColor} strokeWidth="2.8" />
          <circle cx="47.5" cy="22" r="7.5" fill="#a87654" stroke={strokeColor} strokeWidth="2.8" />
          <circle cx="16.5" cy="22" r="3.6" fill="#f1d3b3" />
          <circle cx="47.5" cy="22" r="3.6" fill="#f1d3b3" />
          {/* Rounded teddy bear head */}
          <ellipse cx="32" cy="36" rx="20" ry="17.5" fill="#b8845f" stroke={strokeColor} strokeWidth="2.8" />
          {/* Soft cream muzzle */}
          <ellipse cx="32" cy="41.5" rx="8.8" ry="6.6" fill="#f5e3cd" />
          {/* Rosy cheeks */}
          <ellipse cx="19" cy="39.5" rx="3.1" ry="1.8" fill="#f29cb8" opacity="0.6" />
          <ellipse cx="45" cy="39.5" rx="3.1" ry="1.8" fill="#f29cb8" opacity="0.6" />
          {/* Eyes */}
          <circle cx="23.5" cy="33" r="2.6" fill={strokeColor} />
          <circle cx="40.5" cy="33" r="2.6" fill={strokeColor} />
          <circle cx="24.4" cy="32" r="0.9" fill="#ffffff" />
          <circle cx="41.4" cy="32" r="0.9" fill="#ffffff" />
          {/* Nose & smile */}
          <ellipse cx="32" cy="39.2" rx="3.2" ry="2.2" fill={strokeColor} />
          <path
            d="M27.8 43.2 Q29.9 45.6 32 43.2 Q34.1 45.6 36.2 43.2"
            stroke={strokeColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'panda':
      return (
        <>
          {/* Classic dark round panda ears */}
          <circle cx="16.5" cy="22" r="7.5" fill="#2f323e" stroke={strokeColor} strokeWidth="2.6" />
          <circle cx="47.5" cy="22" r="7.5" fill="#2f323e" stroke={strokeColor} strokeWidth="2.6" />
          {/* Plump snow-white head */}
          <ellipse cx="32" cy="36" rx="20" ry="17.5" fill="#fffdf9" stroke={strokeColor} strokeWidth="2.8" />
          {/* Tilted eye patches */}
          <ellipse
            cx="22.8"
            cy="34.2"
            rx="5.4"
            ry="6.6"
            transform="rotate(20 22.8 34.2)"
            fill="#2f323e"
          />
          <ellipse
            cx="41.2"
            cy="34.2"
            rx="5.4"
            ry="6.6"
            transform="rotate(-20 41.2 34.2)"
            fill="#2f323e"
          />
          {/* Bright twinkling eyes */}
          <circle cx="23.8" cy="33.5" r="2.2" fill="#ffffff" />
          <circle cx="40.2" cy="33.5" r="2.2" fill="#ffffff" />
          <circle cx="24.2" cy="33.5" r="1.15" fill={strokeColor} />
          <circle cx="39.8" cy="33.5" r="1.15" fill={strokeColor} />
          {/* Rosy cheeks */}
          <ellipse cx="18.5" cy="41.5" rx="3.2" ry="1.9" fill="#f5a6c1" opacity="0.72" />
          <ellipse cx="45.5" cy="41.5" rx="3.2" ry="1.9" fill="#f5a6c1" opacity="0.72" />
          {/* Cute button nose & smile */}
          <ellipse cx="32" cy="39.2" rx="3.1" ry="2.2" fill={strokeColor} />
          <path
            d="M27.8 43.2 Q29.9 45.6 32 43.2 Q34.1 45.6 36.2 43.2"
            stroke={strokeColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'fox':
      return (
        <>
          {/* Pointy fox ears with dark tips */}
          <path d="M14 29 L11 10 L27 20 Z" fill="#e87a3e" stroke={strokeColor} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M50 29 L53 10 L37 20 Z" fill="#e87a3e" stroke={strokeColor} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M12.2 18.5 L11 10 L18.5 14.8 Z" fill="#3a2f2d" />
          <path d="M51.8 18.5 L53 10 L45.5 14.8 Z" fill="#3a2f2d" />
          {/* Fox face shape */}
          <path
            d="M12 35 C12 24 21 19 32 19 C43 19 52 24 52 35 C52 44 42 52.5 32 52.5 C22 52.5 12 44 12 35 Z"
            fill="#e87a3e"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Fluffy cream cheeks */}
          <path
            d="M13.5 36.5 Q22 33 28.5 41 Q32 44.5 35.5 41 Q42 33 50.5 36.5 C48.5 45.5 39.5 51.5 32 51.5 C24.5 51.5 15.5 45.5 13.5 36.5 Z"
            fill="#fff8ee"
          />
          <path
            d="M12 35 C12 24 21 19 32 19 C43 19 52 24 52 35 C52 44 42 52.5 32 52.5 C22 52.5 12 44 12 35 Z"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Rosy cheeks */}
          <ellipse cx="20.5" cy="40.5" rx="3" ry="1.8" fill="#f5a6c1" opacity="0.6" />
          <ellipse cx="43.5" cy="40.5" rx="3" ry="1.8" fill="#f5a6c1" opacity="0.6" />
          {/* Eyes */}
          <circle cx="24" cy="32.8" r="2.6" fill={strokeColor} />
          <circle cx="40" cy="32.8" r="2.6" fill={strokeColor} />
          <circle cx="24.9" cy="31.8" r="0.9" fill="#ffffff" />
          <circle cx="40.9" cy="31.8" r="0.9" fill="#ffffff" />
          {/* Little dark nose & smile */}
          <ellipse cx="32" cy="42.5" rx="3" ry="2.2" fill={strokeColor} />
          <path
            d="M28.2 46 Q32 48.2 35.8 46"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );

    case 'frog':
      return (
        <>
          {/* Cute top frog eye domes */}
          <circle cx="21" cy="24" r="8.2" fill="#9cd48d" stroke={strokeColor} strokeWidth="2.8" />
          <circle cx="43" cy="24" r="8.2" fill="#9cd48d" stroke={strokeColor} strokeWidth="2.8" />
          {/* Wide soft sage frog face */}
          <ellipse cx="32" cy="38" rx="20.5" ry="15" fill="#9cd48d" stroke={strokeColor} strokeWidth="2.8" />
          {/* Blend eye dome seam */}
          <ellipse cx="32" cy="31" rx="14" ry="8" fill="#9cd48d" />
          {/* Eyes sitting high & happy */}
          <circle cx="21" cy="23.5" r="3.4" fill={strokeColor} />
          <circle cx="43" cy="23.5" r="3.4" fill={strokeColor} />
          <circle cx="22.1" cy="22.3" r="1.2" fill="#ffffff" />
          <circle cx="44.1" cy="22.3" r="1.2" fill="#ffffff" />
          {/* Big soft rosy cheeks */}
          <ellipse cx="19" cy="39" rx="4.2" ry="2.5" fill="#f59ebd" opacity="0.78" />
          <ellipse cx="45" cy="39" rx="4.2" ry="2.5" fill="#f59ebd" opacity="0.78" />
          {/* Little nostrils */}
          <circle cx="29.4" cy="34.5" r="1" fill={strokeColor} />
          <circle cx="34.6" cy="34.5" r="1" fill={strokeColor} />
          {/* Sweet wide frog smile */}
          <path
            d="M23.5 39.5 Q32 46 40.5 39.5"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'cat':
    default:
      return (
        <>
          {/* Left & right ears */}
          <path
            d="M15 30 L12 12 L27 21 Z"
            fill="#fffdf9"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M49 30 L52 12 L37 21 Z"
            fill="#fffdf9"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Soft pink inner ears */}
          <path d="M17.5 26 L16 17.5 L24 22.5 Z" fill="#f5bde6" />
          <path d="M46.5 26 L48 17.5 L40 22.5 Z" fill="#f5bde6" />

          {/* Rounded cozy cat head */}
          <ellipse
            cx="32"
            cy="36"
            rx="20"
            ry="17"
            fill="#fffdf9"
            stroke={strokeColor}
            strokeWidth="2.8"
          />

          {/* Rosy cheeks */}
          <ellipse cx="20.5" cy="40" rx="3.4" ry="2" fill="#f5bde6" opacity="0.7" />
          <ellipse cx="43.5" cy="40" rx="3.4" ry="2" fill="#f5bde6" opacity="0.7" />

          {/* Eyes */}
          <circle cx="24" cy="34" r="2.7" fill={strokeColor} />
          <circle cx="40" cy="34" r="2.7" fill={strokeColor} />
          <circle cx="24.9" cy="33" r="0.9" fill="#ffffff" />
          <circle cx="40.9" cy="33" r="0.9" fill="#ffffff" />

          {/* Little nose */}
          <path
            d="M29.5 38.2 Q32 37 34.5 38.2 L32 41 Z"
            fill="#ee99a0"
            stroke={strokeColor}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Sweet 'w' smile */}
          <path
            d="M27.5 42.5 Q29.7 45.2 32 42.5 Q34.3 45.2 36.5 42.5"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Whiskers */}
          <path
            d="M15 37 L7.5 35.5 M15.5 40.5 L8 42"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M49 37 L56.5 35.5 M48.5 40.5 L56 42"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );
  }
}

export function AvatarCircle({ name, colorKey, size = 'md', animal }: AvatarCircleProps) {
  const { theme } = useTheme();
  const parsed = parseAvatarValue(colorKey);
  const bg = getAvatarHex(parsed.colorKey, theme);
  const activeAnimal = animal ?? parsed.animalId;
  const strokeColor = theme === 'macchiato' ? '#1f232b' : '#232634';

  const dims =
    size === 'sm'
      ? 'h-8 w-8'
      : size === 'lg'
        ? 'h-12 w-12'
        : 'h-10 w-10';

  const label = AVATAR_ANIMALS.find((a) => a.id === activeAnimal)?.label ?? 'Cat';

  return (
    <div
      className={`${dims} rounded-full shrink-0 flex items-center justify-center select-none overflow-hidden`}
      style={{ backgroundColor: bg }}
      role="img"
      aria-label={name ? `${name} ${label.toLowerCase()} avatar` : `${label} avatar`}
      title={name || undefined}
    >
      <svg
        viewBox="0 0 64 64"
        className="w-[82%] h-[82%] block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {renderAnimalSvg(activeAnimal, strokeColor)}
      </svg>
    </div>
  );
}

interface AvatarAnimalPickerProps {
  label?: string;
  value: string;
  onChange: (encoded: string) => void;
}

export function AvatarAnimalPicker({
  label = 'Avatar Friend',
  value,
  onChange,
}: AvatarAnimalPickerProps) {
  const { colorKey, animalId } = parseAvatarValue(value);

  return (
    <div>
      <label
        className="block text-xs font-medium mb-2"
        style={{ color: 'var(--text-secondary)' }}
      >
        {label}
      </label>
      <div className="grid grid-cols-4 gap-2">
        {AVATAR_ANIMALS.map((item) => {
          const active = item.id === animalId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(encodeAvatarValue(colorKey, item.id))}
              className="flex flex-col items-center gap-1 rounded-xl border py-2 px-1 transition-all cursor-pointer hover:scale-[1.03]"
              style={{
                borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                backgroundColor: active ? 'var(--bg-mantle)' : 'transparent',
                boxShadow: active ? '0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent)' : 'none',
              }}
              aria-pressed={active}
            >
              <AvatarCircle name={item.label} colorKey={colorKey} animal={item.id} size="md" />
              <span
                className="text-[10px] font-medium leading-none"
                style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
