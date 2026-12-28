export interface CatppuccinSwatch {
  key: string;
  name: string;
  hex: string;
}

/**
 * Official Catppuccin Macchiato accent palette (used for 3D objects, avatars, and wrapping)
 * Source: https://catppuccin.com/palette/
 */
export const MACCHIATO_SWATCHES: CatppuccinSwatch[] = [
  { key: 'rosewater', name: 'Rosewater', hex: '#f4dbd6' },
  { key: 'flamingo', name: 'Flamingo', hex: '#f0c6c6' },
  { key: 'pink', name: 'Pink', hex: '#f5bde6' },
  { key: 'mauve', name: 'Mauve', hex: '#c6a0f6' },
  { key: 'red', name: 'Red', hex: '#ed8796' },
  { key: 'maroon', name: 'Maroon', hex: '#ee99a0' },
  { key: 'peach', name: 'Peach', hex: '#f5a97f' },
  { key: 'yellow', name: 'Yellow', hex: '#eed49f' },
  { key: 'green', name: 'Green', hex: '#a6da95' },
  { key: 'teal', name: 'Teal', hex: '#8bd5ca' },
  { key: 'sky', name: 'Sky', hex: '#91d7e3' },
  { key: 'sapphire', name: 'Sapphire', hex: '#7dc4e4' },
  { key: 'blue', name: 'Blue', hex: '#8aadf4' },
  { key: 'lavender', name: 'Lavender', hex: '#b7bdf8' },
];

export const MACCHIATO_NEUTRAL_SWATCHES: CatppuccinSwatch[] = [
  { key: 'ivory', name: 'Warm Ivory', hex: '#ede4d8' },
  { key: 'stone', name: 'Soft Stone', hex: '#c8bfb3' },
  { key: 'taupe', name: 'Sandstone', hex: '#9e8f80' },
  { key: 'walnut', name: 'Walnut', hex: '#6b5344' },
  { key: 'espresso', name: 'Espresso', hex: '#3d332d' },
];

export const ALL_OBJECT_SWATCHES: CatppuccinSwatch[] = [
  ...MACCHIATO_SWATCHES,
  ...MACCHIATO_NEUTRAL_SWATCHES,
];

export const MACCHIATO_HEX: Record<string, string> = Object.fromEntries(
  ALL_OBJECT_SWATCHES.map((s) => [s.key, s.hex]),
);

export const LATTE_ACCENT_HEX: Record<string, string> = {
  rosewater: '#f2d5cf',
  flamingo: '#eebebe',
  pink: '#f4b8e4',
  mauve: '#ca9ee6',
  red: '#e78284',
  maroon: '#ea999c',
  peach: '#ef9f76',
  yellow: '#e5c890',
  green: '#a6d189',
  teal: '#81c8be',
  sky: '#99d1db',
  sapphire: '#85c1dc',
  blue: '#8caaee',
  lavender: '#babbf1',
};

export interface OccasionStudioPalette {
  slug: string;
  label: string;
  swatch: string;
  baseTopColor: string;
  baseSideColor: string;
  wrappingColor: string;
  ribbonColor: string;
  darkBackdrop: string;
  lightBackdrop: string;
  rimLightColor: string;
  hemiSkyDark: string;
  hemiGroundDark: string;
}

export const OCCASION_STUDIO_PALETTES: OccasionStudioPalette[] = [
  {
    slug: 'custom',
    label: 'Misty Cozy',
    swatch: '#8aadf4',
    baseTopColor: '#eef4f7',
    baseSideColor: '#566f7d',
    wrappingColor: '#c6a0f6',
    ribbonColor: '#f5bde6',
    darkBackdrop: '#c8d9df',
    lightBackdrop: '#292c3c',
    rimLightColor: '#8aadf4',
    hemiSkyDark: '#f0f5f8',
    hemiGroundDark: '#8fa4b0',
  },
  {
    slug: 'birthday',
    label: 'Celebration',
    swatch: '#f5bde6',
    baseTopColor: '#f2f6f9',
    baseSideColor: '#6f7c99',
    wrappingColor: '#9c7eb8',
    ribbonColor: '#eed49f',
    darkBackdrop: '#dce2ec',
    lightBackdrop: '#312c40',
    rimLightColor: '#f5bde6',
    hemiSkyDark: '#f2f5fa',
    hemiGroundDark: '#a3adbd',
  },
  {
    slug: 'anniversary',
    label: 'Romantic Rose',
    swatch: '#ed8796',
    baseTopColor: '#f7f2f2',
    baseSideColor: '#8d6672',
    wrappingColor: '#b05b6d',
    ribbonColor: '#f4dbd6',
    darkBackdrop: '#e1dee2',
    lightBackdrop: '#342c39',
    rimLightColor: '#f0c6c6',
    hemiSkyDark: '#f7f4f5',
    hemiGroundDark: '#ab9fa5',
  },
  {
    slug: 'christmas',
    label: 'Winter Pine',
    swatch: '#a6da95',
    baseTopColor: '#f0f5f3',
    baseSideColor: '#506f63',
    wrappingColor: '#3f785c',
    ribbonColor: '#ed8796',
    darkBackdrop: '#d5e3e0',
    lightBackdrop: '#253338',
    rimLightColor: '#a6da95',
    hemiSkyDark: '#eef6f4',
    hemiGroundDark: '#95aca4',
  },
  {
    slug: 'new_year',
    label: 'Midnight Gold',
    swatch: '#eed49f',
    baseTopColor: '#f2f5f7',
    baseSideColor: '#55657d',
    wrappingColor: '#3e5370',
    ribbonColor: '#eed49f',
    darkBackdrop: '#d3dee8',
    lightBackdrop: '#262b40',
    rimLightColor: '#eed49f',
    hemiSkyDark: '#f0f5fa',
    hemiGroundDark: '#96a5b5',
  },
  {
    slug: 'diwali',
    label: 'Soft Diwali',
    swatch: '#c4882b',
    baseTopColor: '#fbf5e9',
    baseSideColor: '#9c7853',
    wrappingColor: '#b37422',
    ribbonColor: '#efd49b',
    darkBackdrop: '#efe4d2',
    lightBackdrop: '#3a2c20',
    rimLightColor: '#e5be7c',
    hemiSkyDark: '#fff9ef',
    hemiGroundDark: '#c4b196',
  },
  {
    slug: 'holi',
    label: 'Holi Gulal',
    swatch: '#d62872',
    baseTopColor: '#fbf4f8',
    baseSideColor: '#8d5d7e',
    wrappingColor: '#c81d77',
    ribbonColor: '#2ec4b6',
    darkBackdrop: '#f0e3ec',
    lightBackdrop: '#33223a',
    rimLightColor: '#ff7eb3',
    hemiSkyDark: '#fff7fb',
    hemiGroundDark: '#c2b0be',
  },
  {
    slug: 'navratri',
    label: 'Light Navratri',
    swatch: '#ad433a',
    baseTopColor: '#fbf5f2',
    baseSideColor: '#9e6b62',
    wrappingColor: '#ad433a',
    ribbonColor: '#e8cb92',
    darkBackdrop: '#efe3de',
    lightBackdrop: '#382522',
    rimLightColor: '#e0a682',
    hemiSkyDark: '#fff8f5',
    hemiGroundDark: '#c2aaa2',
  },
  {
    slug: 'durga_puja',
    label: 'Durga Puja',
    swatch: '#9e192d',
    baseTopColor: '#fbf4ea',
    baseSideColor: '#8a4f4a',
    wrappingColor: '#9e192d',
    ribbonColor: '#d4a032',
    darkBackdrop: '#efe2d2',
    lightBackdrop: '#331d1f',
    rimLightColor: '#e2b969',
    hemiSkyDark: '#fff8ef',
    hemiGroundDark: '#bfa99a',
  },
  {
    slug: 'ganesh_chaturthi',
    label: 'Ganeshotsav',
    swatch: '#d95d1e',
    baseTopColor: '#fcf5e8',
    baseSideColor: '#a66b43',
    wrappingColor: '#c85014',
    ribbonColor: '#f2c14e',
    darkBackdrop: '#f2e4ce',
    lightBackdrop: '#382418',
    rimLightColor: '#f5a85f',
    hemiSkyDark: '#fff9f0',
    hemiGroundDark: '#c4ad95',
  },
  {
    slug: 'janmashtami',
    label: 'Peacock Night',
    swatch: '#2796a8',
    baseTopColor: '#eef4fa',
    baseSideColor: '#36688a',
    wrappingColor: '#1a659e',
    ribbonColor: '#f2c14e',
    darkBackdrop: '#cfe0ee',
    lightBackdrop: '#14233d',
    rimLightColor: '#54c6d4',
    hemiSkyDark: '#e9f3fa',
    hemiGroundDark: '#7c9cb8',
  },
  {
    slug: 'raksha_bandhan',
    label: 'Rose Rakhi',
    swatch: '#c74c74',
    baseTopColor: '#fcf4f6',
    baseSideColor: '#a36b7e',
    wrappingColor: '#be436b',
    ribbonColor: '#ecd088',
    darkBackdrop: '#f0dfe4',
    lightBackdrop: '#38222a',
    rimLightColor: '#f3a3be',
    hemiSkyDark: '#fff8fa',
    hemiGroundDark: '#c4a9b2',
  },
  {
    slug: 'eid',
    label: 'Emerald Eid',
    swatch: '#1c8c69',
    baseTopColor: '#f2f7f4',
    baseSideColor: '#3d7060',
    wrappingColor: '#1b7f60',
    ribbonColor: '#e8c468',
    darkBackdrop: '#d5e5de',
    lightBackdrop: '#123028',
    rimLightColor: '#e8c468',
    hemiSkyDark: '#f0f7f4',
    hemiGroundDark: '#87a89c',
  },
  {
    slug: 'makar_sankranti',
    label: 'Sky Sankranti',
    swatch: '#1c78b8',
    baseTopColor: '#f2f8fd',
    baseSideColor: '#5382a6',
    wrappingColor: '#1c78b8',
    ribbonColor: '#f5a623',
    darkBackdrop: '#d5e7f5',
    lightBackdrop: '#1e3247',
    rimLightColor: '#f7b955',
    hemiSkyDark: '#f2f8fe',
    hemiGroundDark: '#92aec4',
  },
  {
    slug: 'onam',
    label: 'Kasavu Onam',
    swatch: '#2f6e3c',
    baseTopColor: '#fbf7eb',
    baseSideColor: '#6f8255',
    wrappingColor: '#2f6e3c',
    ribbonColor: '#f0ca59',
    darkBackdrop: '#ece5d0',
    lightBackdrop: '#27301e',
    rimLightColor: '#f0ca59',
    hemiSkyDark: '#fffdf4',
    hemiGroundDark: '#b2b093',
  },
  {
    slug: 'spring',
    label: 'Spring Blossom',
    swatch: '#4f8f3b',
    baseTopColor: '#f5faef',
    baseSideColor: '#6b8f5c',
    wrappingColor: '#3d7d2e',
    ribbonColor: '#f4a6c1',
    darkBackdrop: '#dde9d3',
    lightBackdrop: '#243322',
    rimLightColor: '#f7d154',
    hemiSkyDark: '#f6fcf0',
    hemiGroundDark: '#9cb28f',
  },
  {
    slug: 'shivaratri',
    label: 'Indigo Night',
    swatch: '#8e98d8',
    baseTopColor: '#eef0fa',
    baseSideColor: '#4c5482',
    wrappingColor: '#3d457a',
    ribbonColor: '#e6b87d',
    darkBackdrop: '#d4daf0',
    lightBackdrop: '#181c36',
    rimLightColor: '#8e98d8',
    hemiSkyDark: '#eef1fc',
    hemiGroundDark: '#878fb5',
  },
  {
    slug: 'valentines',
    label: "Valentine's Day",
    swatch: '#ff2e88',
    baseTopColor: '#fff0f5',
    baseSideColor: '#c2185b',
    wrappingColor: '#c2185b',
    ribbonColor: '#ffd4e6',
    darkBackdrop: '#ffa6c9',
    lightBackdrop: '#ff8fb8',
    rimLightColor: '#ff2e88',
    hemiSkyDark: '#fff5f8',
    hemiGroundDark: '#d97fa3',
  },
];

export function getOccasionPalette(slug?: string | null): OccasionStudioPalette {
  if (!slug) return OCCASION_STUDIO_PALETTES[0];
  return (
    OCCASION_STUDIO_PALETTES.find((p) => p.slug === slug) ??
    OCCASION_STUDIO_PALETTES[0]
  );
}

export function getAvatarHex(colorKey: string, theme: 'macchiato' | 'latte'): string {
  if (colorKey.startsWith('#')) return colorKey;
  if (theme === 'latte') return LATTE_ACCENT_HEX[colorKey] ?? '#ef9f76';
  return MACCHIATO_HEX[colorKey] ?? '#f5a97f';
}
