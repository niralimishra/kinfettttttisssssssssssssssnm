import { useFestival } from '../contexts/FestivalContext';

/**
 * Cozy, plump deciduous Personal Memory Tree.
 * Grows cute blossoms/charms and wrapped parcels beneath its leafy canopy
 * as you craft gifts and nurture connections.
 */
interface PersonalTreePreviewProps {
  giftCount: number;
  connectionsCount: number;
  onCraftGift: () => void;
}

const CHARM_COLORS = [
  '#ff8fa3',
  '#f5a97f',
  '#ffd166',
  '#ff6b81',
  '#f5bde6',
  '#7dc4e4',
  '#eed49f',
  '#f73b49',
];

const CHARM_POSITIONS: Array<[number, number]> = [
  [120, 74],
  [84, 96],
  [156, 98],
  [104, 118],
  [138, 120],
  [72, 132],
  [164, 134],
  [120, 140],
];

export function PersonalTreePreview({
  giftCount,
  connectionsCount,
  onCraftGift,
}: PersonalTreePreviewProps) {
  const { activeThemeId } = useFestival();
  const isBlossomTheme = activeThemeId === 'valentines' || activeThemeId === 'raksha_bandhan' || activeThemeId === 'spring';

  const charmsToShow = Math.min(giftCount, CHARM_POSITIONS.length);
  const stage =
    giftCount >= 6
      ? 'Full of Memories'
      : giftCount >= 3
        ? 'Happily Blooming'
        : giftCount >= 1
          ? 'Starting to Bloom'
          : 'Waiting for its first bloom';

  // Soft storybook canopy shades (blush-cherry for Valentine's, lush meadow green otherwise)
  const leafDark = activeThemeId === 'valentines' ? '#e6758f' : '#5aa665';
  const leafMid = activeThemeId === 'valentines' ? '#ff9db2' : '#76c27b';
  const leafLight = activeThemeId === 'valentines' ? '#ffc4d1' : '#9bd998';
  const highlight = activeThemeId === 'valentines' ? '#ffe5ec' : '#c2ebb9';
  const moundColor = activeThemeId === 'valentines' ? '#f7b9c6' : '#a8d99a';
  const moundShadow = activeThemeId === 'valentines' ? '#e899aa' : '#85bc78';

  return (
    <div
      className="rounded-2xl border p-6 flex flex-col items-center text-center"
      style={{
        backgroundColor: 'var(--bg-mantle)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="w-full flex items-baseline justify-between gap-2 text-left">
        <h3 className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
          Personal Memory Tree
        </h3>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {stage}
        </span>
      </div>

      <svg
        viewBox="0 0 240 240"
        className="w-full max-w-[230px] h-auto my-2"
        role="img"
        aria-label={`Cute leafy tree with ${charmsToShow} blooms representing crafted gifts`}
      >
        <defs>
          <radialGradient id="cuteTreeGlow" cx="50%" cy="44%" r="50%">
            <stop offset="0%" stopColor={leafLight} stopOpacity={giftCount > 0 ? 0.28 : 0.14} />
            <stop offset="100%" stopColor={leafLight} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft halo behind the tree */}
        <circle cx="120" cy="112" r="92" fill="url(#cuteTreeGlow)" />

        {/* Cozy grassy mound */}
        <ellipse cx="120" cy="216" rx="82" ry="15" fill={moundColor} opacity="0.92" />
        <ellipse cx="120" cy="212" rx="46" ry="7" fill={moundShadow} opacity="0.38" />

        {/* Tiny grass blades / tufts */}
        <path d="M56 210 Q58 202 62 210 M62 210 Q66 200 68 210" stroke={moundShadow} strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <path d="M172 211 Q175 202 178 211 M178 211 Q182 203 185 211" stroke={moundShadow} strokeWidth="2.2" strokeLinecap="round" fill="none" />

        {/* Tiny daisies on the ground */}
        <g>
          <circle cx="72" cy="216" r="2.6" fill="#fffaf5" />
          <circle cx="72" cy="216" r="1.1" fill="#ffd166" />
          <circle cx="166" cy="218" r="2.8" fill="#fffaf5" />
          <circle cx="166" cy="218" r="1.2" fill="#ffd166" />
        </g>

        {/* Cute plump rounded trunk with gentle roots */}
        <path
          d="M104 214 C108 198, 108 168, 107 148 L133 148 C132 168, 132 198, 136 214 C128 218, 112 218, 104 214 Z"
          fill="#8c5a44"
        />
        {/* Warm bark highlight & cute little knot */}
        <path
          d="M113 156 Q112 184 110 206"
          stroke="#a67258"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.55"
        />
        <ellipse cx="122" cy="184" rx="5.5" ry="7" fill="#6b412e" />
        <ellipse cx="121" cy="183" rx="3" ry="4" fill="#523021" />

        {/* Gentle swaying plump cloud canopy */}
        <g className="animate-tree-breeze">
          {/* Small peeking wooden forks into canopy */}
          <path d="M114 156 Q102 146 92 140" stroke="#7c4d38" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path d="M126 156 Q138 146 148 140" stroke="#7c4d38" strokeWidth="6" strokeLinecap="round" fill="none" />

          {/* Back / bottom shadowed leafy puffs */}
          <circle cx="78" cy="128" r="36" fill={leafDark} />
          <circle cx="162" cy="128" r="36" fill={leafDark} />
          <circle cx="120" cy="134" r="42" fill={leafDark} />

          {/* Main fluffy rounded puffs */}
          <circle cx="84" cy="108" r="34" fill={leafMid} />
          <circle cx="156" cy="108" r="34" fill={leafMid} />
          <circle cx="120" cy="82" r="40" fill={leafMid} />
          <circle cx="104" cy="116" r="32" fill={leafMid} />
          <circle cx="136" cy="116" r="32" fill={leafMid} />

          {/* Sunlit upper crown puffs */}
          <circle cx="114" cy="70" r="24" fill={leafLight} />
          <circle cx="84" cy="96" r="18" fill={leafLight} />
          <circle cx="144" cy="92" r="17" fill={leafLight} opacity="0.88" />

          {/* Cute soft leaf shine flecks */}
          <ellipse cx="102" cy="60" rx="8" ry="4.5" transform="rotate(-18 102 60)" fill={highlight} opacity="0.85" />
          <ellipse cx="74" cy="90" rx="5.5" ry="3.2" transform="rotate(-24 74 90)" fill={highlight} opacity="0.72" />

          {/* Sweet shy smile on the cozy tree canopy when idle or blooming */}
          {giftCount >= 0 && (
            <g opacity="0.55">
              <circle cx="109" cy="106" r="2.6" fill="#4a2e22" />
              <circle cx="131" cy="106" r="2.6" fill="#4a2e22" />
              <path d="M115.5 110 Q120 114.5 124.5 110" stroke="#4a2e22" strokeWidth="2" strokeLinecap="round" fill="none" />
              <ellipse cx="101.5" cy="110" rx="4" ry="2.2" fill="#ff8fa3" opacity="0.65" />
              <ellipse cx="138.5" cy="110" rx="4" ry="2.2" fill="#ff8fa3" opacity="0.65" />
            </g>
          )}

          {/* Tiny floating heart/leaf buds for charm */}
          {CHARM_POSITIONS.slice(0, charmsToShow).map(([cx, cy], idx) => {
            const color = CHARM_COLORS[idx % CHARM_COLORS.length];
            if (isBlossomTheme && idx % 2 === 0) {
              return (
                <path
                  key={idx}
                  d={`M${cx} ${cy + 5} C${cx} ${cy + 5} ${cx - 6.5} ${cy + 0.5} ${cx - 6.5} ${cy - 3.5} C${cx - 6.5} ${cy - 6} ${cx - 4.2} ${cy - 7.5} ${cx - 2.3} ${cy - 7.5} C${cx - 1} ${cy - 7.5} ${cx} ${cy - 6.6} ${cx} ${cy - 5.8} C${cx} ${cy - 6.6} ${cx + 1} ${cy - 7.5} ${cx + 2.3} ${cy - 7.5} C${cx + 4.2} ${cy - 7.5} ${cx + 6.5} ${cy - 6} ${cx + 6.5} ${cy - 3.5} C${cx + 6.5} ${cy + 0.5} ${cx} ${cy + 5} ${cx} ${cy + 5} Z`}
                  fill={color}
                />
              );
            }
            return (
              <g key={idx}>
                <circle cx={cx} cy={cy} r="5.8" fill={color} />
                <circle cx={cx - 1.8} cy={cy - 1.8} r="1.6" fill="#ffffff" opacity="0.68" />
              </g>
            );
          })}
        </g>

        {/* Small parcels tucked under the cozy tree as gifts grow */}
        {giftCount >= 1 && (
          <g>
            <rect x="76" y="198" width="20" height="16" rx="3.5" fill="var(--ctp-mauve)" />
            <rect x="84" y="198" width="4" height="16" fill="#fff6f7" opacity="0.85" />
          </g>
        )}
        {giftCount >= 2 && (
          <g>
            <rect x="146" y="196" width="22" height="18" rx="3.5" fill="var(--ctp-peach)" />
            <rect x="155" y="196" width="4" height="18" fill="#fff6f7" opacity="0.85" />
          </g>
        )}
        {connectionsCount >= 1 && giftCount >= 4 && (
          <g>
            <rect x="99" y="203" width="16" height="13" rx="3" fill="#ff8fa3" />
            <rect x="105.5" y="203" width="3" height="13" fill="#fff6f7" opacity="0.85" />
          </g>
        )}
      </svg>

      <p className="text-xs leading-relaxed max-w-[240px]" style={{ color: 'var(--text-secondary)' }}>
        <span className="font-mono-tabular font-medium" style={{ color: 'var(--text-primary)' }}>
          {giftCount}
        </span>{' '}
        {giftCount === 1 ? 'bloom charm' : 'bloom charms'} grown
        <span aria-hidden="true"> · </span>
        <span className="font-mono-tabular font-medium" style={{ color: 'var(--text-primary)' }}>
          {connectionsCount}
        </span>{' '}
        {connectionsCount === 1 ? 'loved one' : 'loved ones'} in your circle
      </p>

      <button
        type="button"
        onClick={onCraftGift}
        className="mt-4 px-4 py-2 text-sm font-medium rounded-lg border transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
        style={{
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
          backgroundColor: 'var(--bg-elevated)',
        }}
      >
        Grow a Gift Bloom
      </button>
    </div>
  );
}
