import type { ModelType } from '../../shared/models';

export function FestivalPreviewThumb({
  modelType,
  c,
  s,
}: {
  modelType: ModelType;
  c: string;
  s: string;
}) {
  switch (modelType) {
    case 'diya':
      return (
        <g>
          <path d="M14 29 Q32 23 50 29 Q46 43 32 43 Q18 43 14 29 Z" fill={c} />
          <ellipse cx="32" cy="29" rx="18" ry="4.5" fill={s} opacity="0.7" />
          <path d="M32 9 C38 19 38 25 32 28 C26 25 26 19 32 9 Z" fill="#f0b84b" />
          <path d="M32 15 C35 20 35 24 32 26 C29 24 29 20 32 15 Z" fill="#fff4cc" />
        </g>
      );
    case 'diya_thali':
      return (
        <g>
          <ellipse cx="32" cy="36" rx="22" ry="7" fill={s} />
          <ellipse cx="32" cy="35" rx="18" ry="5" fill={c} opacity="0.5" />
          <circle cx="17" cy="33" r="3" fill={c} />
          <circle cx="47" cy="33" r="3" fill={c} />
          <circle cx="24" cy="29" r="3" fill={c} />
          <circle cx="40" cy="29" r="3" fill={c} />
          <circle cx="32" cy="26" r="4" fill={c} />
          <circle cx="17" cy="28" r="2" fill="#f5c962" />
          <circle cx="47" cy="28" r="2" fill="#f5c962" />
          <circle cx="24" cy="24" r="2" fill="#f5c962" />
          <circle cx="40" cy="24" r="2" fill="#f5c962" />
          <circle cx="32" cy="20" r="2.6" fill="#f5c962" />
        </g>
      );
    case 'rangoli':
      return (
        <g>
          <ellipse cx="32" cy="32" rx="21" ry="12" fill="#f7efe0" stroke={c} strokeWidth="2.5" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((d) => (
            <ellipse
              key={d}
              cx="32"
              cy="22"
              rx="3"
              ry="7"
              fill={d % 90 === 0 ? c : s}
              transform={`rotate(${d} 32 32)`}
              opacity="0.88"
            />
          ))}
          <circle cx="32" cy="32" r="5" fill={s} />
        </g>
      );
    case 'kandil':
      return (
        <g>
          <line x1="20" y1="8" x2="20" y2="44" stroke={s} strokeWidth="2.5" />
          <line x1="20" y1="10" x2="36" y2="10" stroke={s} strokeWidth="2.5" />
          <polygon points="36,13 46,24 36,36 26,24" fill={c} />
          <line x1="32" y1="36" x2="32" y2="43" stroke={s} strokeWidth="2" />
          <line x1="36" y1="36" x2="36" y2="45" stroke={s} strokeWidth="2" />
          <line x1="40" y1="36" x2="40" y2="43" stroke={s} strokeWidth="2" />
        </g>
      );
    case 'mithai_box':
      return (
        <g>
          <rect x="14" y="25" width="36" height="17" rx="2.5" fill={c} />
          <polygon points="14,25 18,12 50,12 50,25" fill={c} opacity="0.72" />
          <rect x="14" y="32" width="36" height="4" fill={s} />
          <circle cx="23" cy="27" r="3.5" fill="#f0c15a" />
          <circle cx="32" cy="27" r="3.5" fill="#f7f1e3" />
          <circle cx="41" cy="27" r="3.5" fill="#e8a27a" />
        </g>
      );
    case 'puja_thali':
      return (
        <g>
          <ellipse cx="32" cy="35" rx="22" ry="8" fill={s} />
          <circle cx="23" cy="34" r="4.5" fill="#b83b3b" />
          <circle cx="41" cy="34" r="4.5" fill="#e0a832" />
          <path d="M27 25 Q32 22 37 25 Q35 30 32 30 Q29 30 27 25 Z" fill={c} />
          <path d="M32 14 C35 19 35 22 32 24 C29 22 29 19 32 14 Z" fill="#f5c962" />
        </g>
      );
    case 'kalash':
      return (
        <g>
          <ellipse cx="32" cy="35" rx="13" ry="10" fill={c} />
          <rect x="26" y="21" width="12" height="7" rx="2" fill={c} />
          <ellipse cx="22" cy="18" rx="6" ry="3" transform="rotate(-35 22 18)" fill="#5a8f49" />
          <ellipse cx="42" cy="18" rx="6" ry="3" transform="rotate(35 42 18)" fill="#5a8f49" />
          <circle cx="32" cy="16" r="6" fill="#7a5338" />
          <rect x="19" y="33" width="26" height="3" rx="1.5" fill={s} />
        </g>
      );
    case 'lotus_bloom':
      return (
        <g>
          <ellipse cx="32" cy="40" rx="20" ry="5" fill="#4f8556" />
          <ellipse cx="19" cy="31" rx="8" ry="4" transform="rotate(-25 19 31)" fill={c} />
          <ellipse cx="45" cy="31" rx="8" ry="4" transform="rotate(25 45 31)" fill={c} />
          <ellipse cx="25" cy="24" rx="5.5" ry="10" transform="rotate(-28 25 24)" fill={c} />
          <ellipse cx="39" cy="24" rx="5.5" ry="10" transform="rotate(28 39 24)" fill={c} />
          <ellipse cx="32" cy="22" rx="6" ry="12" fill={s} />
          <circle cx="32" cy="31" r="4.5" fill="#f0c869" />
        </g>
      );
    case 'toran_arch':
      return (
        <g>
          <rect x="12" y="13" width="4" height="32" fill="#7a553d" />
          <rect x="48" y="13" width="4" height="32" fill="#7a553d" />
          <rect x="10" y="11" width="44" height="4" rx="1" fill="#7a553d" />
          {[18, 25, 32, 39, 46].map((x, i) => (
            <circle key={x} cx={x} cy={18 + (i === 2 ? 6 : i === 1 || i === 3 ? 3 : 0)} r="4" fill={i % 2 === 0 ? c : s} />
          ))}
        </g>
      );
    case 'sparkler_pot':
      return (
        <g>
          <polygon points="32,21 20,44 44,44" fill={c} />
          <line x1="25" y1="34" x2="39" y2="34" stroke={s} strokeWidth="3" />
          <circle cx="24" cy="13" r="2.5" fill="#f5c962" />
          <circle cx="32" cy="9" r="3" fill="#f5c962" />
          <circle cx="40" cy="14" r="2.5" fill={s} />
          <circle cx="28" cy="17" r="2" fill={s} />
          <circle cx="36" cy="18" r="2" fill="#f5c962" />
        </g>
      );
    case 'gulal_bowls':
      return (
        <g>
          <ellipse cx="32" cy="40" rx="22" ry="5" fill="#e8dfd1" />
          <polygon points="22,22 14,32 30,32" fill={c} />
          <polygon points="42,22 34,32 50,32" fill={s} />
          <polygon points="32,16 24,26 40,26" fill="#f2b84b" />
          <rect x="14" y="31" width="16" height="8" rx="3" fill="#f7f2ea" />
          <rect x="34" y="31" width="16" height="8" rx="3" fill="#f7f2ea" />
          <rect x="24" y="25" width="16" height="8" rx="3" fill="#f7f2ea" />
        </g>
      );
    case 'pichkari':
      return (
        <g>
          <rect x="14" y="25" width="32" height="9" rx="4" transform="rotate(-12 30 29)" fill={c} />
          <polygon points="46,19 56,21 48,27" fill={s} />
          <circle cx="12" cy="34" r="4.5" fill="none" stroke={s} strokeWidth="2.5" />
          <rect x="14" y="40" width="36" height="4" rx="1.5" fill="#e8dfd1" />
        </g>
      );
    case 'dandiya_sticks':
      return (
        <g>
          <rect x="20" y="40" width="24" height="4" rx="2" fill="#f2e6d8" />
          <line x1="20" y1="10" x2="40" y2="41" stroke={c} strokeWidth="5" strokeLinecap="round" />
          <line x1="44" y1="10" x2="24" y2="41" stroke={s} strokeWidth="5" strokeLinecap="round" />
          <circle cx="20" cy="10" r="3.5" fill="#e8c87a" />
          <circle cx="44" cy="10" r="3.5" fill="#e8c87a" />
        </g>
      );
    case 'dhol_drum':
      return (
        <g>
          <rect x="16" y="18" width="32" height="22" rx="6" fill={c} />
          <ellipse cx="16" cy="29" rx="5" ry="11" fill="#f7efe0" stroke={s} strokeWidth="2.5" />
          <ellipse cx="48" cy="29" rx="5" ry="11" fill="#f7efe0" stroke={s} strokeWidth="2.5" />
          <path d="M21 19 L27 39 L33 19 L39 39 L44 19" stroke={s} strokeWidth="2" fill="none" />
        </g>
      );
    case 'garba_pot':
      return (
        <g>
          <circle cx="32" cy="30" r="14" fill={c} />
          <ellipse cx="32" cy="16" rx="8" ry="3" fill={s} />
          <circle cx="25" cy="28" r="2.2" fill="#ffe09e" />
          <circle cx="32" cy="25" r="2.2" fill="#ffe09e" />
          <circle cx="39" cy="28" r="2.2" fill="#ffe09e" />
          <circle cx="28" cy="35" r="2.2" fill="#ffe09e" />
          <circle cx="36" cy="35" r="2.2" fill="#ffe09e" />
        </g>
      );
    case 'bansuri_flute':
      return (
        <g>
          <rect x="14" y="31" width="36" height="10" rx="3" fill={s} />
          <rect x="9" y="21" width="46" height="6" rx="3" transform="rotate(-6 32 24)" fill={c} />
          {[22, 27, 32, 37, 42].map((x) => (
            <circle key={x} cx={x} cy={24} r="1.4" fill="#2c1d12" />
          ))}
        </g>
      );
    case 'peacock_feather':
      return (
        <g>
          <ellipse cx="32" cy="21" rx="11" ry="14" fill={c} />
          <ellipse cx="32" cy="20" rx="7" ry="9" fill={s} />
          <ellipse cx="32" cy="20" rx="3.5" ry="4.5" fill="#1a2b4c" />
          <line x1="32" y1="34" x2="32" y2="43" stroke="#d4a84f" strokeWidth="2.5" />
          <ellipse cx="32" cy="43" rx="11" ry="3" fill="#d4a84f" />
        </g>
      );
    case 'dahi_handi':
      return (
        <g>
          <circle cx="32" cy="31" r="13" fill={c} />
          <ellipse cx="32" cy="19" rx="9" ry="3.5" fill={s} />
          <path d="M23 19 Q32 10 41 19 Z" fill="#fffaf0" />
          {[23, 29, 35, 41].map((x) => (
            <circle key={x} cx={x} cy="32" r="2.2" fill={s} />
          ))}
        </g>
      );
    case 'jhula_swing':
      return (
        <g>
          <line x1="16" y1="10" x2="12" y2="44" stroke="#7a553d" strokeWidth="2.8" />
          <line x1="48" y1="10" x2="52" y2="44" stroke="#7a553d" strokeWidth="2.8" />
          <rect x="13" y="9" width="38" height="4" rx="1.5" fill="#7a553d" />
          <line x1="22" y1="13" x2="22" y2="32" stroke={s} strokeWidth="1.8" />
          <line x1="42" y1="13" x2="42" y2="32" stroke={s} strokeWidth="1.8" />
          <rect x="19" y="31" width="26" height="6" rx="2" fill={c} />
        </g>
      );
    case 'rakhi_thali':
      return (
        <g>
          <ellipse cx="32" cy="33" rx="22" ry="10" fill={s} />
          <rect x="14" y="31" width="36" height="4" rx="2" fill={c} />
          <circle cx="32" cy="33" r="7" fill={s} stroke="#fff8ec" strokeWidth="1.5" />
          <circle cx="32" cy="33" r="3.5" fill={c} />
        </g>
      );
    case 'crescent_lamp':
      return (
        <g>
          <path d="M38 10 A15 15 0 1 0 43 34 A11 11 0 1 1 38 10 Z" fill={s} />
          <circle cx="39" cy="23" r="6" fill={c} />
          <ellipse cx="32" cy="43" rx="12" ry="3" fill={s} />
        </g>
      );
    case 'fanoos_lantern':
      return (
        <g>
          <polygon points="32,8 42,18 22,18" fill={s} />
          <rect x="23" y="18" width="18" height="20" fill={c} stroke={s} strokeWidth="2.5" />
          <rect x="20" y="38" width="24" height="5" rx="1.5" fill={s} />
          <circle cx="32" cy="6" r="2.2" fill={s} />
        </g>
      );
    case 'dates_platter':
      return (
        <g>
          <ellipse cx="32" cy="39" rx="22" ry="6" fill={s} />
          <ellipse cx="24" cy="34" rx="4" ry="2.6" fill="#593320" />
          <ellipse cx="31" cy="32" rx="4" ry="2.6" fill="#593320" />
          <ellipse cx="28" cy="37" rx="4" ry="2.6" fill="#593320" />
          <rect x="41" y="18" width="8" height="19" rx="3" fill={c} />
        </g>
      );
    case 'star_finial':
      return (
        <g>
          <polygon points="32,7 36,17 47,18 39,25 41,35 32,30 23,35 25,25 17,18 28,17" fill={c} />
          <rect x="30" y="30" width="4" height="11" fill={s} />
          <ellipse cx="32" cy="42" rx="11" ry="3.5" fill={s} />
        </g>
      );
    case 'gingerbread_house':
      return (
        <g>
          <rect x="17" y="24" width="30" height="19" rx="2" fill={c} />
          <polygon points="32,9 12,25 52,25" fill="#fffaf2" stroke={s} strokeWidth="1.5" />
          <rect x="28" y="31" width="8" height="12" rx="2" fill={s} />
          <circle cx="24" cy="20" r="2.5" fill={s} />
          <circle cx="40" cy="20" r="2.5" fill={s} />
        </g>
      );
    case 'stocking':
      return (
        <g>
          <line x1="20" y1="8" x2="20" y2="44" stroke="#d4a84f" strokeWidth="2.5" />
          <rect x="28" y="15" width="12" height="18" rx="3" fill={c} />
          <ellipse cx="39" cy="34" rx="10" ry="6" fill={c} />
          <rect x="26" y="11" width="16" height="7" rx="3" fill={s} />
        </g>
      );
    case 'candy_cane':
      return (
        <g>
          <path d="M27 43 V18 A8 8 0 0 1 43 18" fill="none" stroke={s} strokeWidth="7" strokeLinecap="round" />
          <path d="M27 43 V18 A8 8 0 0 1 43 18" fill="none" stroke={c} strokeWidth="7" strokeDasharray="5 6" strokeLinecap="round" />
        </g>
      );
    case 'sleigh':
      return (
        <g>
          <path d="M14 40 L50 40" stroke={s} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M16 20 L18 35 L46 35 L48 25 Z" fill={c} />
          <rect x="28" y="18" width="12" height="10" rx="2" fill={s} />
        </g>
      );
    case 'patang_kite':
      return (
        <g>
          <polygon points="32,7 48,22 32,37 16,22" fill={c} />
          <line x1="32" y1="7" x2="32" y2="37" stroke="#fff8ec" strokeWidth="1.5" />
          <line x1="16" y1="22" x2="48" y2="22" stroke={s} strokeWidth="2.2" />
          <polygon points="32,37 38,44 26,44" fill={s} />
        </g>
      );
    case 'firki_spool':
      return (
        <g>
          <line x1="10" y1="28" x2="54" y2="28" stroke="#7a553d" strokeWidth="4" strokeLinecap="round" />
          <rect x="20" y="18" width="24" height="20" rx="2" fill={c} />
          <rect x="17" y="14" width="5" height="28" rx="1.5" fill={s} />
          <rect x="42" y="14" width="5" height="28" rx="1.5" fill={s} />
        </g>
      );
    case 'sugarcane_bundle':
      return (
        <g>
          <rect x="23" y="8" width="5" height="36" rx="2" transform="rotate(-6 25 26)" fill={c} />
          <rect x="30" y="7" width="5" height="37" rx="2" fill={c} />
          <rect x="37" y="9" width="5" height="35" rx="2" transform="rotate(6 39 26)" fill={c} />
          <rect x="20" y="25" width="24" height="5" rx="2" fill={s} />
        </g>
      );
    case 'tilgul_bowl':
      return (
        <g>
          <path d="M16 26 H48 L43 42 H21 Z" fill={s} />
          <circle cx="24" cy="23" r="5" fill={c} />
          <circle cx="32" cy="18" r="5" fill={c} />
          <circle cx="40" cy="23" r="5" fill={c} />
        </g>
      );
    case 'pookalam_ring':
      return (
        <g>
          <ellipse cx="32" cy="30" rx="22" ry="12" fill="#3d7d47" />
          <ellipse cx="32" cy="29" rx="17" ry="9" fill={c} />
          <ellipse cx="32" cy="28" rx="11" ry="6" fill={s} />
          <ellipse cx="32" cy="27" rx="5.5" ry="3" fill="#f7f1dc" />
        </g>
      );
    case 'snake_boat':
      return (
        <g>
          <path d="M8 22 Q16 36 32 36 Q48 36 56 26 L52 38 Q32 45 12 38 Z" fill={c} />
          <path d="M10 14 Q13 24 14 31" stroke={s} strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      );
    case 'kasavu_umbrella':
      return (
        <g>
          <line x1="32" y1="22" x2="32" y2="44" stroke="#6e4b3a" strokeWidth="3" />
          <path d="M10 25 A22 16 0 0 1 54 25 Z" fill={c} />
          <line x1="10" y1="25" x2="54" y2="25" stroke={s} strokeWidth="3.5" />
        </g>
      );
    case 'shivling_stand':
      return (
        <g>
          <rect x="24" y="13" width="16" height="22" rx="8" fill={c} />
          <line x1="27" y1="20" x2="37" y2="20" stroke="#f0eadc" strokeWidth="2" />
          <rect x="14" y="32" width="36" height="6" rx="2" fill={s} />
          <ellipse cx="32" cy="40" rx="20" ry="5" fill={s} opacity="0.85" />
        </g>
      );
    case 'damru_drum':
      return (
        <g>
          <polygon points="16,16 32,27 16,38" fill={c} />
          <polygon points="48,16 32,27 48,38" fill={c} />
          <rect x="29.5" y="18" width="5" height="18" rx="2" fill={s} />
        </g>
      );
    case 'trishul_stand':
      return (
        <g>
          <line x1="32" y1="10" x2="32" y2="42" stroke={c} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M20 14 Q20 26 32 26 Q44 26 44 14" fill="none" stroke={c} strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="32" cy="42" rx="12" ry="3.5" fill={s} />
        </g>
      );
    case 'marigold_garland':
      return (
        <g>
          {[14, 19, 25, 32, 39, 45, 50].map((x, i) => {
            const dy = Math.abs(i - 3) * 4;
            return <circle key={x} cx={x} cy={22 + dy} r="4.5" fill={i % 2 === 0 ? c : s} />;
          })}
          <circle cx="32" cy="31" r="3" fill="#d4a84f" />
        </g>
      );
    case 'gift_hamper':
      return (
        <g>
          <rect x="19" y="13" width="13" height="18" rx="2" fill={c} />
          <rect x="31" y="16" width="13" height="15" rx="2" fill={s} />
          <polygon points="13,28 51,28 45,44 19,44" fill="#b38b62" />
          <rect x="12" y="25" width="40" height="4" rx="2" fill="#8f6b47" />
        </g>
      );
    case 'rose_stem':
      return (
        <g>
          <line x1="32" y1="18" x2="32" y2="38" stroke="#3f7d4c" strokeWidth="2.5" />
          <ellipse cx="26" cy="28" rx="5" ry="2.2" transform="rotate(-25 26 28)" fill="#3f7d4c" />
          <polygon points="24,28 40,28 37,44 27,44" fill={s} opacity="0.8" />
          <circle cx="32" cy="17" r="7" fill={c} />
          <circle cx="30" cy="15" r="2.2" fill="#fff5f7" opacity="0.45" />
        </g>
      );
    case 'chocolate_box':
      return (
        <g>
          <path d="M32 42 C32 42 13 31 13 19 C13 13 18 9 23.5 9 C27 9 30 11 32 14 C34 11 37 9 40.5 9 C46 9 51 13 51 19 C51 31 32 42 32 42 Z" fill={c} stroke={s} strokeWidth="2.2" />
          <circle cx="24" cy="21" r="3.5" fill="#4a2518" />
          <circle cx="32" cy="24" r="3.5" fill="#9e2a3b" />
          <circle cx="40" cy="21" r="3.5" fill="#d9a482" />
          <circle cx="28" cy="30" r="3.2" fill="#75412a" />
          <circle cx="36" cy="30" r="3.2" fill="#f2d9c2" />
        </g>
      );
    case 'love_letter':
      return (
        <g>
          <rect x="13" y="16" width="38" height="26" rx="3" fill={c} stroke={s} strokeWidth="1.5" />
          <polyline points="14,17 32,30 50,17" fill="none" stroke={s} strokeWidth="1.5" />
          <path d="M32 34 C32 34 26 30 26 26.5 C26 24.5 27.6 23 29.4 23 C30.6 23 31.5 23.7 32 24.6 C32.5 23.7 33.4 23 34.6 23 C36.4 23 38 24.5 38 26.5 C38 30 32 34 32 34 Z" fill={s} />
        </g>
      );
    case 'champagne_flutes':
      return (
        <g>
          <ellipse cx="32" cy="42" rx="20" ry="3.5" fill={s} />
          <g transform="rotate(-7 25 30)">
            <rect x="20" y="12" width="9" height="16" rx="2" fill="#fff5f7" opacity="0.8" />
            <rect x="21" y="18" width="7" height="9" fill={c} />
            <line x1="24.5" y1="28" x2="24.5" y2="40" stroke={s} strokeWidth="2" />
          </g>
          <g transform="rotate(7 39 30)">
            <rect x="35" y="12" width="9" height="16" rx="2" fill="#fff5f7" opacity="0.8" />
            <rect x="36" y="18" width="7" height="9" fill={c} />
            <line x1="39.5" y1="28" x2="39.5" y2="40" stroke={s} strokeWidth="2" />
          </g>
        </g>
      );
    case 'chocolate_strawberry':
      return (
        <g>
          <ellipse cx="32" cy="39" rx="21" ry="5" fill="#fff5f7" stroke="#ffb7c5" strokeWidth="1.5" />
          {[22, 32, 42].map((x, idx) => (
            <g key={x} transform={`translate(${x}, ${idx === 1 ? 25 : 29})`}>
              <ellipse cx="0" cy="0" rx="6" ry="8" fill={c} />
              <path d="M-5.6 1 Q0 10 5.6 1 L0 9 Z" fill={s} />
              <path d="M-4 -7 L0 -4 L4 -7" stroke="#3f824b" strokeWidth="2" fill="none" />
            </g>
          ))}
        </g>
      );
    case 'heart_balloon':
      return (
        <g>
          <path d="M32 30 Q29 36 32 42" stroke="#d9a452" strokeWidth="1.6" fill="none" />
          <rect x="27" y="40" width="10" height="5" rx="1.5" fill={s} />
          <path d="M32 30 C32 30 18 22 18 14 C18 9.5 21.5 6.5 25.5 6.5 C28.5 6.5 30.8 8 32 10.5 C33.2 8 35.5 6.5 38.5 6.5 C42.5 6.5 46 9.5 46 14 C46 22 32 30 32 30 Z" fill={c} />
        </g>
      );
    case 'macaron_tower':
      return (
        <g>
          <ellipse cx="32" cy="40" rx="19" ry="4" fill="#fff7f8" />
          {[19, 32, 45].map((x, i) => (
            <rect key={x} x={x - 6} y="30" width="12" height="7" rx="3.5" fill={i % 2 === 0 ? c : s} />
          ))}
          {[25, 39].map((x, i) => (
            <rect key={x} x={x - 6} y="22" width="12" height="7" rx="3.5" fill={i % 2 === 0 ? s : c} />
          ))}
          <rect x="26" y="14" width="12" height="7" rx="3.5" fill={c} />
        </g>
      );
    case 'couple_mugs':
      return (
        <g>
          <rect x="11" y="38" width="42" height="5" rx="2" fill="#8c5b4c" />
          <rect x="17" y="21" width="12" height="17" rx="2.5" fill={c} />
          <path d="M17 25 A4 4 0 0 0 17 33" fill="none" stroke={c} strokeWidth="2.4" />
          <rect x="35" y="21" width="12" height="17" rx="2.5" fill={s} />
          <path d="M47 25 A4 4 0 0 1 47 33" fill="none" stroke={s} strokeWidth="2.4" />
          <circle cx="32" cy="14" r="3" fill="#e63950" />
        </g>
      );
    case 'rose_dome':
      return (
        <g>
          <rect x="18" y="38" width="28" height="6" rx="2" fill={s} />
          <path d="M21 38 L21 22 A11 11 0 0 1 43 22 L43 38 Z" fill="#ffeef2" fillOpacity="0.45" stroke="#ffb7c5" strokeWidth="1.5" />
          <line x1="32" y1="22" x2="32" y2="37" stroke="#3b6e45" strokeWidth="2" />
          <circle cx="32" cy="21" r="5.5" fill={c} />
        </g>
      );
    case 'heart_cake':
      return (
        <g>
          <ellipse cx="32" cy="41" rx="21" ry="4" fill="#fff7f8" />
          <rect x="16" y="27" width="32" height="13" rx="4" fill={c} />
          <rect x="21" y="18" width="22" height="10" rx="3" fill={s} />
          <path d="M32 18 C32 18 27 14.5 27 11.5 C27 9.8 28.4 8.5 29.8 8.5 C30.9 8.5 31.6 9.1 32 9.9 C32.4 9.1 33.1 8.5 34.2 8.5 C35.6 8.5 37 9.8 37 11.5 C37 14.5 32 18 32 18 Z" fill="#e63950" />
        </g>
      );
    default:
      return <circle cx="32" cy="28" r="10" fill={c} />;
  }
}
