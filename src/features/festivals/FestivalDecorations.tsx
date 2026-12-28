import type { FestivalPhase, FestivalThemeId } from '../../shared/festivals';
import { useFestival } from '../../contexts/FestivalContext';

const PARTICLE_SEEDS = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  left: `${(i * 7.4 + 4) % 94}%`,
  top: `${(i * 11.7 + 6) % 88}%`,
  delay: `${(i * 0.9) % 7}s`,
  duration: `${8 + (i % 5) * 2.6}s`,
  size: 4 + (i % 4) * 2,
}));

const KITE_SEEDS = [
  { id: 0, left: '10%', top: '16%', color: '#f5925b', tail: '#f7b955', delay: '0s', duration: '18s', scale: 0.95 },
  { id: 1, left: '68%', top: '10%', color: '#1c78b8', tail: '#f5a623', delay: '3.5s', duration: '22s', scale: 0.8 },
  { id: 2, left: '84%', top: '34%', color: '#e06d1f', tail: '#6fc3ee', delay: '6s', duration: '20s', scale: 0.72 },
];

/**
 * Subtle, GPU-accelerated ambient festival atmosphere layered behind content
 * across the entire app (pointer-events-none so it never blocks interactions).
 */
export function FestivalAmbientOverlay({ contained = false }: { contained?: boolean }) {
  const { activeThemeId, activePhase, activeIntensity } = useFestival();

  if (activeThemeId === 'default' || activePhase === 'none' || activeIntensity <= 0) {
    return null;
  }

  // Scale particle count and opacity smoothly by activation phase
  const opacityScale =
    activePhase === 'celebration'
      ? 1
      : activePhase === 'full'
        ? 0.85
        : activePhase === 'emerging'
          ? 0.55
          : activePhase === 'cooldown'
            ? 0.4
            : 0.25;

  const visibleCount =
    activePhase === 'celebration'
      ? 14
      : activePhase === 'full'
        ? 10
        : activePhase === 'emerging'
          ? 6
          : 4;

  const particles = PARTICLE_SEEDS.slice(0, visibleCount);

  return (
    <div
      className={`${contained ? 'absolute' : 'fixed'} inset-0 pointer-events-none overflow-hidden z-[1] festival-ambient-layer`}
      aria-hidden="true"
      style={{ opacity: opacityScale }}
    >
      {/* Christmas Snowfall */}
      {activeThemeId === 'christmas' &&
        particles.map((p) => (
          <span
            key={p.id}
            className="absolute rounded-full bg-white/80 animate-snow"
            style={{
              left: p.left,
              width: `${p.size * 0.7}px`,
              height: `${p.size * 0.7}px`,
              animationDelay: p.delay,
              animationDuration: `${Number(p.duration.replace('s', '')) + 4}s`,
            }}
          />
        ))}

      {/* Diwali Soft Golden Ambient Glow */}
      {activeThemeId === 'diwali' && (
        <>
          <div
            className="absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(212,166,86,0.14), transparent 70%)' }}
          />
          <div
            className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(204,136,88,0.11), transparent 70%)' }}
          />
          {particles.slice(0, 10).map((p) => (
            <span
              key={p.id}
              className="absolute rounded-full animate-festival-float"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size * 0.65}px`,
                height: `${p.size * 0.65}px`,
                backgroundColor: p.id % 2 === 0 ? '#d9a44a' : '#c98552',
                opacity: 0.36,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </>
      )}

      {/* Holi Controlled Gulal Color Motes */}
      {activeThemeId === 'holi' && (
        <>
          <div
            className="absolute -top-20 -left-16 w-80 h-80 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(255,62,138,0.16), transparent 70%)' }}
          />
          <div
            className="absolute top-1/3 -right-24 w-96 h-96 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(46,196,182,0.18), transparent 70%)' }}
          />
          <div
            className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(255,209,102,0.2), transparent 70%)' }}
          />
          {particles.slice(0, 8).map((p) => {
            const colors = ['#ff3e8a', '#2ec4b6', '#ff9f1c', '#8338ec', '#ffd166'];
            return (
              <span
                key={p.id}
                className="absolute rounded-full blur-[1px] animate-festival-float"
                style={{
                  left: p.left,
                  top: p.top,
                  width: `${p.size + 4}px`,
                  height: `${p.size + 4}px`,
                  backgroundColor: colors[p.id % colors.length],
                  opacity: 0.28,
                  animationDelay: p.delay,
                  animationDuration: p.duration,
                }}
              />
            );
          })}
        </>
      )}

      {/* Spring / Onam / Raksha Bandhan / Ganesh Chaturthi / Durga Puja Floating Petals */}
      {(activeThemeId === 'spring' ||
        activeThemeId === 'onam' ||
        activeThemeId === 'raksha_bandhan' ||
        activeThemeId === 'ganesh_chaturthi' ||
        activeThemeId === 'durga_puja') &&
        particles.slice(0, 10).map((p) => {
          const palette =
            activeThemeId === 'spring'
              ? ['#f7d154', '#f4a6c1', '#a8d986']
              : activeThemeId === 'onam'
                ? ['#f0ca59', '#e68a6e', '#97c982']
                : activeThemeId === 'raksha_bandhan'
                  ? ['#e77c9f', '#e6be6c', '#f5c6d3']
                  : activeThemeId === 'ganesh_chaturthi'
                    ? ['#f5922b', '#f2c14e', '#f29cb2']
                    : ['#c92c3e', '#d4a032', '#f2d5cf'];
          return (
            <span
              key={p.id}
              className="absolute rounded-full animate-petal-drift"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size + 2}px`,
                height: `${Math.max(4, p.size * 0.65)}px`,
                backgroundColor: palette[p.id % palette.length],
                opacity: 0.35,
                animationDelay: p.delay,
                animationDuration: `${Number(p.duration.replace('s', '')) + 3}s`,
              }}
            />
          );
        })}

      {/* Navratri Soft Mandala Glow */}
      {activeThemeId === 'navratri' && (
        <>
          <div
            className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(196,120,104,0.11), transparent 68%)' }}
          />
          {particles.slice(0, 8).map((p) => (
            <span
              key={p.id}
              className="absolute rounded-full animate-festival-float"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size * 0.7}px`,
                height: `${p.size * 0.7}px`,
                backgroundColor: p.id % 2 === 0 ? '#cfa052' : '#c47566',
                opacity: 0.3,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </>
      )}

      {/* Eid / Janmashtami / Shivaratri Starlight Twinkle */}
      {(activeThemeId === 'eid' ||
        activeThemeId === 'janmashtami' ||
        activeThemeId === 'shivaratri') && (
        <>
          <div
            className="absolute -top-20 right-10 w-80 h-80 rounded-full blur-3xl"
            style={{
              background:
                activeThemeId === 'eid'
                  ? 'radial-gradient(circle, rgba(232,196,104,0.16), transparent 70%)'
                  : activeThemeId === 'janmashtami'
                    ? 'radial-gradient(circle, rgba(84,198,212,0.18), transparent 70%)'
                    : 'radial-gradient(circle, rgba(142,152,216,0.18), transparent 70%)',
            }}
          />
          {particles.map((p) => (
            <span
              key={p.id}
              className="absolute rounded-full animate-twinkle"
              style={{
                left: p.left,
                top: p.top,
                width: `${Math.max(2.5, p.size * 0.45)}px`,
                height: `${Math.max(2.5, p.size * 0.45)}px`,
                backgroundColor: activeThemeId === 'shivaratri' ? '#dce2ff' : '#f2d388',
                animationDelay: p.delay,
                animationDuration: `${4 + (p.id % 4)}s`,
              }}
            />
          ))}
        </>
      )}

      {/* Makar Sankranti Gently Gliding Kites */}
      {activeThemeId === 'makar_sankranti' &&
        KITE_SEEDS.slice(0, activePhase === 'celebration' || activePhase === 'full' ? 3 : 1).map((kite) => (
          <svg
            key={kite.id}
            width="52"
            height="72"
            viewBox="0 0 52 72"
            className="absolute animate-kite-glide"
            style={{
              left: kite.left,
              top: kite.top,
              transform: `scale(${kite.scale})`,
              opacity: 0.42,
              animationDelay: kite.delay,
              animationDuration: kite.duration,
            }}
          >
            <polygon points="26,4 46,24 26,44 6,24" fill={kite.color} />
            <line x1="26" y1="4" x2="26" y2="44" stroke="#fff8ec" strokeOpacity="0.6" strokeWidth="1" />
            <line x1="6" y1="24" x2="46" y2="24" stroke="#fff8ec" strokeOpacity="0.6" strokeWidth="1" />
            <polygon points="26,44 33,53 19,53" fill={kite.tail} />
            <path d="M26 53 Q 18 62 28 70" stroke={kite.tail} strokeWidth="1.5" fill="none" />
          </svg>
        ))}

      {/* Valentine's Day Sparse Red Hearts & Vertical Confetti */}
      {activeThemeId === 'valentines' && (
        <>
          <div
            className="absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(255,143,163,0.14), transparent 70%)' }}
          />
          <div
            className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(255,183,197,0.16), transparent 70%)' }}
          />
          {Array.from({ length: activePhase === 'celebration' || activePhase === 'full' ? 24 : 14 }, (_, idx) => {
            const colors = ['#e53935', '#d32f2f', '#e61938', '#c62828'];
            const fill = colors[idx % colors.length];
            const isHeart = idx % 2 === 0;
            const left = `${(idx * 4.1 + 2.5) % 95}%`;
            const delay = `${-((idx * 1.15) % 12).toFixed(2)}s`;
            const duration = `${(8.5 + (idx % 5) * 1.4).toFixed(2)}s`;
            const scale = 0.78 + (idx % 3) * 0.14;
            const opacity = 0.72 + (idx % 3) * 0.08;
            return (
              <span
                key={idx}
                className="absolute top-0 animate-vertical-confetti-fall"
                style={{
                  left,
                  animationDelay: delay,
                  animationDuration: duration,
                  ['--confetti-opacity' as string]: opacity,
                }}
              >
                {isHeart ? (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill={fill}
                    style={{
                      transform: `scale(${scale})`,
                    }}
                  >
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                  </svg>
                ) : (
                  <svg
                    width="6"
                    height="20"
                    viewBox="0 0 6 20"
                    fill="none"
                    style={{
                      transform: `scale(${scale})`,
                    }}
                  >
                    <rect x="1" y="1" width="4" height="18" rx="1.5" fill={fill} />
                  </svg>
                )}
              </span>
            );
          })}
        </>
      )}
    </div>
  );
}

/**
 * Custom editorial SVG illustration displayed in the Festival Hero Banner.
 */
export function FestivalArtwork({
  themeId,
  phase = 'celebration',
}: {
  themeId: FestivalThemeId;
  phase?: FestivalPhase;
}) {
  const showPulse = phase === 'celebration' || phase === 'full';

  if (themeId === 'valentines') {
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        {/* Soft blush halo */}
        <circle cx="64" cy="64" r="46" fill="rgba(255,143,163,0.22)" />
        {/* Delicate wavy pink ribbon underneath */}
        <path
          d="M22 76 Q38 64 54 74 T86 72 T112 68"
          stroke="#ff6b81"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
          opacity="0.85"
        />
        {/* Outer soft pink heart glow */}
        <path
          d="M64 102 C64 102 28 79 28 52 C28 38 39 28 51 28 C58 28 62 32 64 36 C66 32 70 28 77 28 C89 28 100 38 100 52 C100 79 64 102 64 102 Z"
          fill="#ff6b81"
          opacity="0.88"
        />
        {/* Inner rich crimson heart */}
        <path
          d="M64 93 C64 93 36 74 36 53 C36 42 44 35 53 35 C59 35 62.5 39 64 42.5 C65.5 39 69 35 75 35 C84 35 92 42 92 53 C92 74 64 93 64 93 Z"
          fill="#f73b49"
        />
        {/* Subtle highlight arc */}
        <path
          d="M46 47 C47 42 52 40 56 41"
          stroke="#ffb7c5"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.7"
        />
        {/* Tiny floating accent heart top-right */}
        <path
          d="M99 42 C99 42 88 35 88 26.5 C88 22.5 91.2 19.5 94.8 19.5 C96.8 19.5 98.2 20.6 99 22 C99.8 20.6 101.2 19.5 103.2 19.5 C106.8 19.5 110 22.5 110 26.5 C110 35 99 42 99 42 Z"
          fill="#f73b49"
          className={showPulse ? 'animate-festival-float' : ''}
        />
        <circle cx="34" cy="40" r="2.6" fill="#ff8fa3" />
      </svg>
    );
  }

  if (themeId === 'christmas') {
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="66" cy="64" r="54" fill="rgba(240,200,105,0.08)" />
        {/* Trunk */}
        <rect x="59" y="96" width="14" height="18" rx="3" fill="#6b442a" />
        {/* Evergreen tiers */}
        <polygon points="66,18 92,52 40,52" fill="#2d7a4f" />
        <polygon points="66,36 100,76 32,76" fill="#236640" />
        <polygon points="66,54 108,98 24,98" fill="#1b5333" />
        {/* Gold star */}
        <polygon
          points="66,8 69.8,17.2 79.6,18 72.1,24.4 74.4,34 66,28.8 57.6,34 59.9,24.4 52.4,18 62.2,17.2"
          fill="#f5cf6e"
          className={showPulse ? 'animate-twinkle' : ''}
        />
        {/* Twinkling ornaments */}
        <circle cx="56" cy="46" r="3.5" fill="#e66c6c" className={showPulse ? 'animate-twinkle' : ''} />
        <circle cx="76" cy="50" r="3" fill="#f5cf6e" />
        <circle cx="48" cy="70" r="3.5" fill="#f5cf6e" className={showPulse ? 'animate-twinkle' : ''} style={{ animationDelay: '0.8s' }} />
        <circle cx="72" cy="68" r="3.5" fill="#e66c6c" />
        <circle cx="88" cy="72" r="2.8" fill="#8bd5ca" />
        <circle cx="42" cy="90" r="3.5" fill="#8bd5ca" />
        <circle cx="66" cy="88" r="4" fill="#f5cf6e" className={showPulse ? 'animate-twinkle' : ''} style={{ animationDelay: '1.4s' }} />
        <circle cx="89" cy="90" r="3.5" fill="#e66c6c" />
        {/* Snow ground */}
        <ellipse cx="66" cy="114" rx="44" ry="5" fill="rgba(244,248,245,0.28)" />
      </svg>
    );
  }

  if (themeId === 'diwali') {
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="66" cy="56" r="46" fill="rgba(245,185,66,0.14)" />
        <circle cx="66" cy="50" r="26" fill="rgba(255,209,102,0.2)" className={showPulse ? 'animate-diya-flicker' : ''} />
        {/* Flame */}
        <path
          d="M66 24 C76 42 78 55 66 64 C54 55 56 42 66 24 Z"
          fill="#ff9f2e"
          className={showPulse ? 'animate-diya-flicker' : ''}
        />
        <path d="M66 36 C71 46 72 54 66 60 C60 54 61 46 66 36 Z" fill="#fff2b2" />
        {/* Terracotta Diya bowl */}
        <path d="M26 70 Q66 56 106 70 Q98 98 66 98 Q34 98 26 70 Z" fill="#c75d2c" />
        <ellipse cx="66" cy="70" rx="40" ry="8" fill="#8f3618" />
        <path d="M36 78 Q66 90 96 78" stroke="#f5b942" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 5" />
        {/* Mini side diyas */}
        <path d="M18 96 Q30 91 42 96 Q39 108 30 108 Q21 108 18 96 Z" fill="#e07a2f" />
        <circle cx="30" cy="87" r="4.5" fill="#ffd166" className={showPulse ? 'animate-diya-flicker' : ''} />
        <path d="M90 96 Q102 91 114 96 Q111 108 102 108 Q93 108 90 96 Z" fill="#e07a2f" />
        <circle cx="102" cy="87" r="4.5" fill="#ffd166" className={showPulse ? 'animate-diya-flicker' : ''} />
      </svg>
    );
  }

  if (themeId === 'holi') {
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="52" cy="54" r="28" fill="#ff3e8a" fillOpacity="0.45" />
        <circle cx="80" cy="50" r="26" fill="#2ec4b6" fillOpacity="0.45" />
        <circle cx="64" cy="78" r="26" fill="#ffd166" fillOpacity="0.55" />
        <circle cx="42" cy="82" r="14" fill="#8338ec" fillOpacity="0.38" />
        <circle cx="92" cy="78" r="16" fill="#ff9f1c" fillOpacity="0.42" />
        <circle cx="66" cy="64" r="6" fill="#ffffff" fillOpacity="0.7" />
        <circle cx="36" cy="36" r="4.5" fill="#ff3e8a" />
        <circle cx="102" cy="36" r="4" fill="#2ec4b6" />
        <circle cx="66" cy="24" r="3.5" fill="#8338ec" />
      </svg>
    );
  }

  if (themeId === 'eid') {
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="66" cy="64" r="48" fill="rgba(232,196,104,0.1)" />
        {/* Crescent moon */}
        <path
          d="M78 26 A36 36 0 1 0 98 88 A28 28 0 1 1 78 26 Z"
          fill="#e8c468"
        />
        {/* Star */}
        <polygon
          points="86,42 88.8,49.2 96.5,49.8 90.6,54.8 92.5,62.4 86,58.2 79.5,62.4 81.4,54.8 75.5,49.8 83.2,49.2"
          fill="#f7e3a1"
          className={showPulse ? 'animate-twinkle' : ''}
        />
        <circle cx="42" cy="32" r="2.5" fill="#f7e3a1" className={showPulse ? 'animate-twinkle' : ''} />
        <circle cx="102" cy="34" r="2" fill="#f7e3a1" />
        <circle cx="34" cy="92" r="2" fill="#67c9aa" />
      </svg>
    );
  }

  if (themeId === 'makar_sankranti') {
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        {/* Sun */}
        <circle cx="94" cy="34" r="18" fill="#f5a623" fillOpacity="0.45" />
        <circle cx="94" cy="34" r="12" fill="#ffd166" />
        {/* Large Kite */}
        <polygon points="56,18 92,50 56,82 20,50" fill="#e06d1f" />
        <polygon points="56,18 92,50 56,50" fill="#f5a623" />
        <polygon points="56,50 56,82 20,50" fill="#1c78b8" />
        <line x1="56" y1="18" x2="56" y2="82" stroke="#fff8ec" strokeWidth="1.5" />
        <line x1="20" y1="50" x2="92" y2="50" stroke="#fff8ec" strokeWidth="1.5" />
        <polygon points="56,82 65,94 47,94" fill="#f7b955" />
        <path d="M56 94 Q 44 106 58 118" stroke="#1c78b8" strokeWidth="2" fill="none" />
      </svg>
    );
  }

  if (themeId === 'janmashtami') {
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        <ellipse cx="66" cy="54" rx="28" ry="38" fill="#2796a8" fillOpacity="0.45" transform="rotate(-12 66 54)" />
        <ellipse cx="66" cy="52" rx="18" ry="26" fill="#8338ec" fillOpacity="0.55" transform="rotate(-12 66 52)" />
        <ellipse cx="67" cy="50" rx="10" ry="14" fill="#f2c14e" transform="rotate(-12 67 50)" />
        <ellipse cx="67" cy="50" rx="5" ry="7" fill="#0e192d" transform="rotate(-12 67 50)" />
        <path d="M62 86 Q 58 106 50 116" stroke="#f2c14e" strokeWidth="3" strokeLinecap="round" fill="none" />
        <circle cx="96" cy="30" r="3" fill="#f2c14e" className={showPulse ? 'animate-twinkle' : ''} />
        <circle cx="34" cy="40" r="2.5" fill="#54c6d4" className={showPulse ? 'animate-twinkle' : ''} />
      </svg>
    );
  }

  if (themeId === 'ganesh_chaturthi' || themeId === 'durga_puja' || themeId === 'onam' || themeId === 'spring' || themeId === 'raksha_bandhan') {
    const outerColor =
      themeId === 'durga_puja'
        ? '#9e192d'
        : themeId === 'ganesh_chaturthi'
          ? '#e05a1e'
          : themeId === 'onam'
            ? '#c9961d'
            : themeId === 'raksha_bandhan'
              ? '#c74c74'
              : '#f4a6c1';
    const innerColor =
      themeId === 'durga_puja'
        ? '#d4a032'
        : themeId === 'ganesh_chaturthi'
          ? '#f5cb6e'
          : themeId === 'onam'
            ? '#3e7a44'
            : themeId === 'raksha_bandhan'
              ? '#e6be6c'
              : '#f7d154';
    return (
      <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="66" cy="64" r="46" fill={innerColor} fillOpacity="0.16" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <ellipse
            key={deg}
            cx="66"
            cy="38"
            rx="12"
            ry="24"
            fill={outerColor}
            fillOpacity="0.72"
            transform={`rotate(${deg} 66 64)`}
          />
        ))}
        {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((deg) => (
          <ellipse
            key={deg}
            cx="66"
            cy="46"
            rx="8"
            ry="16"
            fill={innerColor}
            fillOpacity="0.9"
            transform={`rotate(${deg} 66 64)`}
          />
        ))}
        <circle cx="66" cy="64" r="10" fill="#fffaf2" />
        <circle cx="66" cy="64" r="5" fill={outerColor} />
      </svg>
    );
  }

  // Navratri / Shivaratri / Default radiant crest
  const primary = themeId === 'navratri' ? '#ad433a' : themeId === 'shivaratri' ? '#8e98d8' : '#2c6478';
  const secondary = themeId === 'navratri' ? '#c99746' : themeId === 'shivaratri' ? '#e6b87d' : '#f5a97f';
  return (
    <svg width="132" height="128" viewBox="0 0 132 128" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="66" cy="64" r="46" stroke={primary} strokeOpacity="0.35" strokeWidth="2" strokeDasharray="6 6" />
      <circle cx="66" cy="64" r="32" fill={primary} fillOpacity="0.18" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <polygon
          key={deg}
          points="66,22 76,54 56,54"
          fill={secondary}
          fillOpacity="0.72"
          transform={`rotate(${deg} 66 64)`}
        />
      ))}
      <circle cx="66" cy="64" r="12" fill={secondary} />
      <circle cx="66" cy="64" r="6" fill={primary} />
    </svg>
  );
}
