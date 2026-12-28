import type { ModelType } from '../../shared/models';
import { FestivalPreviewThumb } from './FestivalPreviewThumbs';

const LEGACY_THUMB_TYPES = new Set<string>([
  'gift_box',
  'birthday_cake',
  'cupcake',
  'balloon_bouquet',
  'flower_bouquet',
  'trophy',
  'teddy_bear',
  'heart_sculpture',
  'ring_box',
  'perfume_bottle',
  'music_box',
  'photo_frame',
  'book',
  'coffee_mug',
  'tea_set',
  'candle_trio',
  'vinyl_player',
  'camera',
  'guitar',
  'alarm_clock',
  'cushion_pile',
  'campfire',
  'table_lamp',
  'lantern',
  'chair',
  'armchair',
  'desk',
  'regular_tree',
  'succulent_pot',
  'christmas_tree',
  'snow_globe',
  'snowman',
  'wreath',
]);

interface ModelPreviewThumbProps {
  modelType: ModelType;
  color: string;
  secondaryColor?: string;
}

/**
 * Crisp miniature SVG previews for every 3D gift model in the selection dock.
 * Zero GPU/WebGL context overhead; dynamically tinted with each model's primary & accent colors.
 */
export function ModelPreviewThumb({
  modelType,
  color,
  secondaryColor = '#eed49f',
}: ModelPreviewThumbProps) {
  const c = color;
  const s = secondaryColor;

  return (
    <svg
      viewBox="0 0 64 52"
      className="w-full h-12 block"
      aria-hidden="true"
    >
      {/* Subtle grounded shadow ellipse */}
      <ellipse cx="32" cy="46" rx="18" ry="3.5" fill="rgba(0,0,0,0.28)" />

      {modelType === 'gift_box' && (
        <g>
          <rect x="17" y="21" width="30" height="24" rx="2.5" fill={c} />
          <rect x="29" y="21" width="6" height="24" fill={s} />
          <rect x="14" y="16" width="36" height="7" rx="2" fill={c} opacity="0.92" />
          <rect x="29" y="16" width="6" height="7" fill={s} />
          <ellipse cx="26" cy="12" rx="6" ry="3.5" transform="rotate(-20 26 12)" fill="none" stroke={s} strokeWidth="2.8" />
          <ellipse cx="38" cy="12" rx="6" ry="3.5" transform="rotate(20 38 12)" fill="none" stroke={s} strokeWidth="2.8" />
          <circle cx="32" cy="14" r="2.6" fill={s} />
        </g>
      )}

      {modelType === 'birthday_cake' && (
        <g>
          <ellipse cx="32" cy="44" rx="20" ry="3.5" fill="#ede4d8" />
          <rect x="15" y="28" width="34" height="15" rx="3" fill={c} />
          <rect x="20" y="17" width="24" height="13" rx="2.5" fill={c} opacity="0.92" />
          <path d="M15 31 Q20 35 25 31 T35 31 T45 31 T49 31 L49 28 L15 28 Z" fill="#fffdf9" opacity="0.85" />
          <path d="M20 20 Q24 23 28 20 T36 20 T44 20 L44 17 L20 17 Z" fill="#fffdf9" opacity="0.9" />
          <rect x="25" y="10" width="2.6" height="7" rx="1" fill={s} />
          <rect x="31" y="8" width="2.6" height="9" rx="1" fill={s} />
          <rect x="37" y="10" width="2.6" height="7" rx="1" fill={s} />
          <circle cx="26.3" cy="8.5" r="2" fill="#ffe082" />
          <circle cx="32.3" cy="6.5" r="2" fill="#ffe082" />
          <circle cx="38.3" cy="8.5" r="2" fill="#ffe082" />
        </g>
      )}

      {modelType === 'cupcake' && (
        <g>
          <polygon points="21,29 43,29 39,44 25,44" fill={c} opacity="0.88" />
          <line x1="27" y1="29" x2="29" y2="44" stroke="rgba(0,0,0,0.18)" strokeWidth="1.4" />
          <line x1="37" y1="29" x2="35" y2="44" stroke="rgba(0,0,0,0.18)" strokeWidth="1.4" />
          <path d="M18 30 Q18 20 28 19 Q32 12 38 19 Q46 20 46 30 Z" fill="#fff5f7" />
          <path d="M22 25 Q32 21 42 25" fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="32" cy="12" r="3.8" fill={s} />
          <path d="M33 9 Q37 5 39 7" fill="none" stroke="#a6da95" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {modelType === 'balloon_bouquet' && (
        <g>
          <path d="M24 26 Q28 36 32 45" fill="none" stroke="#d8cdc0" strokeWidth="1.1" />
          <path d="M39 24 Q35 35 32 45" fill="none" stroke="#d8cdc0" strokeWidth="1.1" />
          <path d="M32 21 L32 45" fill="none" stroke="#d8cdc0" strokeWidth="1.1" />
          <ellipse cx="23" cy="20" rx="8" ry="10" fill={c} />
          <ellipse cx="40" cy="18" rx="8" ry="10" fill={s} />
          <ellipse cx="32" cy="14" rx="8.5" ry="10.5" fill={c} opacity="0.95" />
          <ellipse cx="29" cy="10" rx="2" ry="3.5" fill="#ffffff" opacity="0.45" />
          <ellipse cx="37" cy="14" rx="1.8" ry="3" fill="#ffffff" opacity="0.38" />
        </g>
      )}

      {modelType === 'flower_bouquet' && (
        <g>
          <polygon points="22,26 42,26 36,45 28,45" fill={s} />
          <path d="M25 27 L39 27" stroke="rgba(0,0,0,0.16)" strokeWidth="2" />
          <ellipse cx="22" cy="23" rx="6" ry="3" transform="rotate(-35 22 23)" fill="#a6da95" />
          <ellipse cx="42" cy="23" rx="6" ry="3" transform="rotate(35 42 23)" fill="#a6da95" />
          <circle cx="24" cy="19" r="5.5" fill={c} />
          <circle cx="40" cy="19" r="5.5" fill={c} opacity="0.9" />
          <circle cx="32" cy="14" r="6" fill={c} />
          <circle cx="32" cy="21" r="5" fill={s} opacity="0.95" />
          <circle cx="32" cy="14" r="2.2" fill="#eed49f" />
        </g>
      )}

      {modelType === 'trophy' && (
        <g>
          <rect x="23" y="39" width="18" height="6" rx="1.5" fill="#5b4335" />
          <rect x="29" y="31" width="6" height="9" fill={s} />
          <path d="M19 11 L45 11 L42 24 Q38 32 32 32 Q26 32 22 24 Z" fill={c} />
          <path d="M20 14 Q12 14 13 21 Q14 26 21 25" fill="none" stroke={s} strokeWidth="2.8" />
          <path d="M44 14 Q52 14 51 21 Q50 26 43 25" fill="none" stroke={s} strokeWidth="2.8" />
          <rect x="25" y="13" width="3" height="12" rx="1.5" fill="#ffffff" opacity="0.35" />
        </g>
      )}

      {modelType === 'teddy_bear' && (
        <g>
          <circle cx="22" cy="13" r="4.8" fill={c} />
          <circle cx="42" cy="13" r="4.8" fill={c} />
          <circle cx="22" cy="13" r="2.5" fill={s} opacity="0.55" />
          <circle cx="42" cy="13" r="2.5" fill={s} opacity="0.55" />
          <ellipse cx="32" cy="34" rx="11" ry="10.5" fill={c} />
          <ellipse cx="32" cy="35" rx="6.5" ry="6.5" fill="#f4dbd6" opacity="0.7" />
          <circle cx="32" cy="19" r="9.5" fill={c} />
          <ellipse cx="32" cy="21.5" rx="4.5" ry="3.4" fill="#f4dbd6" />
          <circle cx="32" cy="20.4" r="1.5" fill="#2b2622" />
          <circle cx="28.3" cy="17.5" r="1.3" fill="#2b2622" />
          <circle cx="35.7" cy="17.5" r="1.3" fill="#2b2622" />
          <polygon points="27,27 32,29 27,31" fill={s} />
          <polygon points="37,27 32,29 37,31" fill={s} />
          <circle cx="24" cy="42" r="4.2" fill={c} />
          <circle cx="40" cy="42" r="4.2" fill={c} />
        </g>
      )}

      {modelType === 'heart_sculpture' && (
        <g>
          <ellipse cx="32" cy="43" rx="12" ry="3.2" fill={s} />
          <rect x="30.2" y="34" width="3.6" height="9" fill={s} />
          <path
            d="M32 36 C16 25 14 14 22 10 C27 7.5 31 11 32 14 C33 11 37 7.5 42 10 C50 14 48 25 32 36 Z"
            fill={c}
          />
          <ellipse cx="23" cy="15" rx="2.5" ry="4" transform="rotate(-25 23 15)" fill="#ffffff" opacity="0.32" />
        </g>
      )}

      {modelType === 'ring_box' && (
        <g>
          <polygon points="18,22 46,22 43,10 21,10" fill={c} opacity="0.92" />
          <rect x="17" y="22" width="30" height="19" rx="3" fill={c} />
          <rect x="19" y="24" width="26" height="8" rx="1.5" fill="#f4dbd6" opacity="0.28" />
          <circle cx="32" cy="24" r="6.5" fill="none" stroke={s} strokeWidth="2.8" />
          <polygon points="32,12 27.5,17 36.5,17" fill="#e6f7ff" />
          <polygon points="32,19 27.5,17 36.5,17" fill="#91d7e3" />
        </g>
      )}

      {modelType === 'perfume_bottle' && (
        <g>
          <rect x="27" y="7" width="10" height="7" rx="1.5" fill={s} />
          <rect x="29" y="14" width="6" height="4" fill="#d8cdc0" />
          <rect x="18" y="18" width="28" height="26" rx="6" fill={c} opacity="0.88" />
          <rect x="24" y="25" width="16" height="11" rx="2" fill="#fffdf9" opacity="0.88" />
          <rect x="21" y="21" width="3.5" height="18" rx="1.7" fill="#ffffff" opacity="0.4" />
        </g>
      )}

      {modelType === 'music_box' && (
        <g>
          <polygon points="15,24 49,24 46,12 18,12" fill={c} opacity="0.85" />
          <rect x="15" y="24" width="34" height="20" rx="2.5" fill={c} />
          <rect x="20" y="28" width="24" height="4" rx="1" fill={s} />
          <circle cx="52" cy="34" r="3.5" fill="none" stroke={s} strokeWidth="2" />
          <line x1="49" y1="34" x2="52" y2="34" stroke={s} strokeWidth="2" />
          <circle cx="32" cy="18" r="2.2" fill="#eed49f" />
          <path d="M34 18 L34 11 L40 13 L40 19" fill="none" stroke="#eed49f" strokeWidth="1.6" />
        </g>
      )}

      {modelType === 'photo_frame' && (
        <g>
          <rect x="14" y="10" width="36" height="33" rx="3" fill={c} />
          <rect x="19" y="15" width="26" height="23" rx="1.5" fill="#d8edf8" />
          <polygon points="19,38 28,25 36,34 40,29 45,38" fill="#a6da95" />
          <circle cx="38" cy="21" r="3.2" fill={s} />
        </g>
      )}

      {modelType === 'book' && (
        <g>
          <polygon points="11,17 32,21 32,42 11,38" fill={c} />
          <polygon points="53,17 32,21 32,42 53,38" fill={c} />
          <polygon points="14,15 31,19 31,38 14,34" fill={s} />
          <polygon points="50,15 33,19 33,38 50,34" fill={s} />
          <line x1="32" y1="19" x2="32" y2="42" stroke="rgba(0,0,0,0.22)" strokeWidth="2" />
        </g>
      )}

      {modelType === 'coffee_mug' && (
        <g>
          <ellipse cx="30" cy="43" rx="18" ry="3.5" fill={s} opacity="0.7" />
          <path d="M41 21 Q51 21 51 29 Q51 36 41 36" fill="none" stroke={c} strokeWidth="4" strokeLinecap="round" />
          <rect x="17" y="17" width="25" height="25" rx="4" fill={c} />
          <ellipse cx="29.5" cy="18.5" rx="11" ry="3" fill="#6b442a" />
          <path d="M25 13 Q23 9 26 6" fill="none" stroke="#f2ebe2" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          <path d="M33 13 Q35 9 32 6" fill="none" stroke="#f2ebe2" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
        </g>
      )}

      {modelType === 'tea_set' && (
        <g>
          <ellipse cx="32" cy="43" rx="24" ry="4" fill={s} />
          <ellipse cx="26" cy="31" rx="11" ry="10" fill={c} />
          <path d="M16 28 Q9 26 10 21" fill="none" stroke={c} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M36 27 Q41 27 40 33" fill="none" stroke={c} strokeWidth="2.4" />
          <circle cx="26" cy="19" r="3" fill={s} />
          <rect x="41" y="33" width="11" height="9" rx="2.5" fill={s} />
          <ellipse cx="46.5" cy="33.5" rx="5" ry="1.6" fill="#6b442a" />
        </g>
      )}

      {modelType === 'candle_trio' && (
        <g>
          <ellipse cx="32" cy="43" rx="22" ry="3.5" fill={s} />
          <rect x="15" y="25" width="10" height="17" rx="1.8" fill={c} />
          <rect x="27" y="16" width="10" height="26" rx="1.8" fill={c} opacity="0.92" />
          <rect x="39" y="29" width="10" height="13" rx="1.8" fill={c} />
          <ellipse cx="20" cy="21" rx="2.3" ry="4" fill="#ffe082" />
          <ellipse cx="32" cy="11.5" rx="2.5" ry="4.5" fill="#ffe082" />
          <ellipse cx="44" cy="24.5" rx="2.2" ry="3.8" fill="#ffe082" />
        </g>
      )}

      {modelType === 'vinyl_player' && (
        <g>
          <rect x="11" y="22" width="42" height="21" rx="3" fill={c} />
          <rect x="14" y="17" width="36" height="8" rx="2" fill={s} />
          <ellipse cx="29" cy="21" rx="11" ry="4" fill="#181926" />
          <ellipse cx="29" cy="21" rx="3.2" ry="1.4" fill={s} />
          <line x1="45" y1="18" x2="36" y2="23" stroke="#d8cdc0" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {modelType === 'camera' && (
        <g>
          <rect x="22" y="13" width="14" height="6" rx="1.5" fill={s} />
          <rect x="40" y="14" width="6" height="4" rx="1" fill="#d8cdc0" />
          <rect x="12" y="18" width="40" height="25" rx="4" fill={c} />
          <circle cx="32" cy="30.5" r="9.5" fill="#232634" stroke="#d8cdc0" strokeWidth="2" />
          <circle cx="32" cy="30.5" r="5.5" fill={s} opacity="0.88" />
          <circle cx="30" cy="28.5" r="1.8" fill="#ffffff" opacity="0.65" />
          <circle cx="44" cy="23" r="1.8" fill="#eed49f" />
        </g>
      )}

      {modelType === 'guitar' && (
        <g>
          <rect x="30" y="8" width="4" height="17" fill="#5b4335" />
          <rect x="28.5" y="5" width="7" height="5" rx="1" fill="#3d2c22" />
          <circle cx="32" cy="25" r="7.5" fill={c} />
          <circle cx="32" cy="35" r="10" fill={c} />
          <circle cx="32" cy="27.5" r="3.4" fill="#1b1917" />
          <rect x="27" y="36" width="10" height="2.4" rx="1" fill={s} />
          <line x1="31" y1="8" x2="31" y2="36" stroke="#ede4d8" strokeWidth="0.7" />
          <line x1="33" y1="8" x2="33" y2="36" stroke="#ede4d8" strokeWidth="0.7" />
        </g>
      )}

      {modelType === 'alarm_clock' && (
        <g>
          <path d="M16 14 A7 7 0 0 1 26 9" fill={s} />
          <path d="M48 14 A7 7 0 0 0 38 9" fill={s} />
          <line x1="23" y1="41" x2="19" y2="45" stroke={s} strokeWidth="2.8" strokeLinecap="round" />
          <line x1="41" y1="41" x2="45" y2="45" stroke={s} strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="32" cy="28" r="14" fill={c} stroke={s} strokeWidth="2.8" />
          <circle cx="32" cy="28" r="10.2" fill="#fffdf9" />
          <line x1="32" y1="28" x2="32" y2="21" stroke="#2b2622" strokeWidth="2" strokeLinecap="round" />
          <line x1="32" y1="28" x2="37.5" y2="30" stroke="#2b2622" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {modelType === 'cushion_pile' && (
        <g>
          <rect x="13" y="25" width="32" height="17" rx="7" fill={c} />
          <rect x="20" y="17" width="31" height="16" rx="7" transform="rotate(-12 35 25)" fill={s} />
          <rect x="18" y="30" width="28" height="13" rx="6" fill={c} opacity="0.95" />
          <circle cx="32" cy="36.5" r="2.2" fill={s} />
        </g>
      )}

      {modelType === 'campfire' && (
        <g>
          <circle cx="20" cy="40" r="4" fill="#8087a2" />
          <circle cx="32" cy="43" r="4" fill="#6d6358" />
          <circle cx="44" cy="40" r="4" fill="#8087a2" />
          <rect x="18" y="33" width="28" height="5" rx="2" transform="rotate(14 32 35)" fill="#6b442a" />
          <rect x="18" y="33" width="28" height="5" rx="2" transform="rotate(-14 32 35)" fill="#593620" />
          <path d="M32 9 Q43 22 39 33 Q32 38 25 33 Q21 22 32 9 Z" fill={c} />
          <path d="M32 17 Q37 25 35 32 Q32 35 29 32 Q27 25 32 17 Z" fill={s} />
        </g>
      )}

      {modelType === 'table_lamp' && (
        <g>
          <ellipse cx="32" cy="43" rx="11" ry="3.2" fill={s} />
          <rect x="30.2" y="25" width="3.6" height="18" fill={s} />
          <polygon points="18,26 46,26 40,10 24,10" fill={c} />
          <ellipse cx="32" cy="26" rx="14" ry="2.2" fill="#ffe4b5" opacity="0.7" />
        </g>
      )}

      {modelType === 'lantern' && (
        <g>
          <path d="M27 11 A5 5 0 0 1 37 11" fill="none" stroke={c} strokeWidth="2.4" />
          <polygon points="20,16 44,16 39,10 25,10" fill={c} />
          <rect x="21" y="16" width="22" height="24" rx="2" fill={s} opacity="0.32" stroke={c} strokeWidth="2.6" />
          <rect x="19" y="40" width="26" height="4.5" rx="1.5" fill={c} />
          <rect x="29" y="27" width="6" height="12" rx="1" fill="#fff5e0" />
          <ellipse cx="32" cy="23.5" rx="2.6" ry="4.2" fill="#ffe082" />
        </g>
      )}

      {modelType === 'chair' && (
        <g>
          <rect x="20" y="9" width="4" height="35" rx="1" fill={c} />
          <rect x="40" y="9" width="4" height="22" rx="1" fill={c} opacity="0.82" />
          <rect x="20" y="12" width="22" height="3.5" rx="1" fill={c} />
          <rect x="20" y="18" width="22" height="3.5" rx="1" fill={c} />
          <rect x="17" y="27" width="30" height="4.5" rx="1.5" fill={c} />
          <rect x="41" y="31" width="4" height="13" rx="1" fill={c} />
        </g>
      )}

      {modelType === 'armchair' && (
        <g>
          <rect x="17" y="11" width="30" height="22" rx="6" fill={c} />
          <rect x="12" y="22" width="8" height="16" rx="3.5" fill={c} opacity="0.9" />
          <rect x="44" y="22" width="8" height="16" rx="3.5" fill={c} opacity="0.9" />
          <rect x="19" y="28" width="26" height="9" rx="3" fill={s} />
          <rect x="17" y="37" width="4" height="7" rx="1" fill="#5b4335" />
          <rect x="43" y="37" width="4" height="7" rx="1" fill="#5b4335" />
        </g>
      )}

      {modelType === 'desk' && (
        <g>
          <rect x="10" y="19" width="44" height="5" rx="1.5" fill={c} />
          <rect x="14" y="24" width="4" height="20" fill={c} opacity="0.85" />
          <rect x="46" y="24" width="4" height="20" fill={c} opacity="0.85" />
          <rect x="33" y="24" width="14" height="10" rx="1.2" fill={c} opacity="0.9" />
          <circle cx="40" cy="29" r="1.4" fill={s} />
          <rect x="17" y="14" width="11" height="5" rx="1" fill={s} />
        </g>
      )}

      {modelType === 'regular_tree' && (
        <g>
          <rect x="29" y="29" width="6" height="16" rx="1.5" fill={s} />
          <circle cx="24" cy="23" r="9.5" fill={c} opacity="0.88" />
          <circle cx="40" cy="23" r="9" fill={c} opacity="0.88" />
          <circle cx="32" cy="16" r="11" fill={c} />
        </g>
      )}

      {modelType === 'succulent_pot' && (
        <g>
          <polygon points="21,29 43,29 39,44 25,44" fill={s} />
          <rect x="19" y="27" width="26" height="4" rx="1.5" fill={s} opacity="0.92" />
          <ellipse cx="22" cy="23" rx="6.5" ry="3.8" transform="rotate(-28 22 23)" fill={c} />
          <ellipse cx="42" cy="23" rx="6.5" ry="3.8" transform="rotate(28 42 23)" fill={c} />
          <ellipse cx="27" cy="18" rx="6" ry="3.5" transform="rotate(-55 27 18)" fill={c} opacity="0.92" />
          <ellipse cx="37" cy="18" rx="6" ry="3.5" transform="rotate(55 37 18)" fill={c} opacity="0.92" />
          <ellipse cx="32" cy="16" rx="3.8" ry="6.5" fill={c} />
        </g>
      )}

      {modelType === 'christmas_tree' && (
        <g>
          <rect x="28.5" y="37" width="7" height="8" rx="1" fill="#6b442a" />
          <polygon points="32,19 14,39 50,39" fill={c} opacity="0.85" />
          <polygon points="32,12 18,30 46,30" fill={c} opacity="0.92" />
          <polygon points="32,7 22,20 42,20" fill={c} />
          <circle cx="27" cy="26" r="2.2" fill={s} />
          <circle cx="37" cy="32" r="2.2" fill={s} />
          <circle cx="24" cy="35" r="2.2" fill="#eed49f" />
          <circle cx="35" cy="19" r="1.9" fill="#eed49f" />
          <polygon points="32,3 33.4,6 36.8,6.3 34.2,8.4 35,11.6 32,9.8 29,11.6 29.8,8.4 27.2,6.3 30.6,6" fill="#eed49f" />
        </g>
      )}

      {modelType === 'snow_globe' && (
        <g>
          <polygon points="21,36 43,36 46,44 18,44" fill={s} />
          <circle cx="32" cy="23" r="15" fill="#d8edf8" opacity="0.34" stroke="#f2ebe2" strokeWidth="1.6" />
          <polygon points="32,16 25,29 39,29" fill={c} />
          <path d="M21 31 Q32 26 43 31 A15 15 0 0 1 21 31 Z" fill="#f2ebe2" />
          <circle cx="26" cy="19" r="1.3" fill="#ffffff" opacity="0.85" />
          <circle cx="37" cy="17" r="1.1" fill="#ffffff" opacity="0.8" />
        </g>
      )}

      {modelType === 'snowman' && (
        <g>
          <circle cx="32" cy="36" r="10" fill={c} />
          <circle cx="32" cy="22" r="7.5" fill={c} />
          <rect x="25" y="13" width="14" height="3" rx="1" fill="#2b2622" />
          <rect x="27" y="6" width="10" height="8" rx="1.2" fill="#2b2622" />
          <rect x="25.5" y="27" width="13" height="3.5" rx="1.5" fill={s} />
          <polygon points="32,21.5 39,23 32,24" fill="#f5a97f" />
          <circle cx="29.5" cy="19.5" r="1.1" fill="#2b2622" />
          <circle cx="34.5" cy="19.5" r="1.1" fill="#2b2622" />
          <circle cx="32" cy="34" r="1.3" fill="#2b2622" />
          <circle cx="32" cy="39" r="1.3" fill="#2b2622" />
        </g>
      )}

      {modelType === 'wreath' && (
        <g>
          <circle cx="32" cy="26" r="14" fill="none" stroke={c} strokeWidth="7" />
          <circle cx="22" cy="19" r="2" fill={s} />
          <circle cx="42" cy="21" r="2" fill={s} />
          <circle cx="26" cy="38" r="2" fill={s} />
          <circle cx="40" cy="35" r="2" fill={s} />
          <ellipse cx="27" cy="12" rx="4.5" ry="2.6" transform="rotate(-22 27 12)" fill={s} />
          <ellipse cx="37" cy="12" rx="4.5" ry="2.6" transform="rotate(22 37 12)" fill={s} />
          <circle cx="32" cy="13" r="2.2" fill={s} />
        </g>
      )}
      {!LEGACY_THUMB_TYPES.has(modelType) && (
        <FestivalPreviewThumb modelType={modelType} c={c} s={s} />
      )}
    </svg>
  );
}
