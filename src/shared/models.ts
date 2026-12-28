export type ThemeMode = 'macchiato' | 'latte';

export type ActivityType = 'message' | 'call' | 'visit' | 'occasion' | 'gift' | 'file';

export type PaddingLevel = 'snug' | 'cozy' | 'generous';

export type BaseShape = 'round' | 'rectangle' | 'square' | 'triangle' | 'hexagon';

export type ObjectShapeStyle = 'classic' | 'rounded' | 'tall' | 'wide' | 'faceted';

export type GiftDirection = 'sent' | 'received';

export type GiftSeason = 'Holidays' | 'Winter' | 'Spring' | 'Summer' | 'Autumn' | 'Year-Round';

export const GIFT_SEASON_OPTIONS: GiftSeason[] = [
  'Holidays',
  'Winter',
  'Spring',
  'Summer',
  'Autumn',
  'Year-Round',
];

export const BASE_SHAPE_OPTIONS: Array<{ value: BaseShape; label: string; hint: string }> = [
  { value: 'round', label: 'Round', hint: 'Classic circular plinth' },
  { value: 'rectangle', label: 'Rectangle', hint: 'Wide tabletop stage' },
  { value: 'square', label: 'Square', hint: 'Balanced showcase tile' },
  { value: 'triangle', label: 'Triangle', hint: 'Sculpted corner plinth' },
  { value: 'hexagon', label: 'Hexagon', hint: 'Faceted gallery island' },
];

export const OBJECT_SHAPE_OPTIONS: Array<{ value: ObjectShapeStyle; label: string }> = [
  { value: 'classic', label: 'Classic' },
  { value: 'rounded', label: 'Soft' },
  { value: 'tall', label: 'Tall' },
  { value: 'wide', label: 'Wide' },
  { value: 'faceted', label: 'Faceted' },
];

export const PADDING_VALUES: Record<PaddingLevel, number> = {
  snug: 0.25,
  cozy: 0.55,
  generous: 0.9,
};

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  bioNote: string;
  avatarHue: string;
  preferredTheme: ThemeMode;
  warmthPoints: number;
  currentStreak: number;
  longestStreak: number;
  graceDaysUsed: number;
  lastMeaningfulDate: string | null;
  location?: string;
  gender?: string;
  age?: number | null;
  birthday?: string | null;
  createdAt: string;
}

export interface OccasionItem {
  id: number;
  slug: string;
  name: string;
  description: string;
  themeKey: string;
  defaultWrappingColor: string;
  defaultRibbonColor: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ConnectionItem {
  id: number;
  name: string;
  relationship: string;
  avatarColor: string;
  specialDate: string | null;
  specialLabel: string | null;
  checkinCadenceDays: number;
  notes: string;
  email?: string | null;
  phone?: string | null;
  isFavorite?: boolean;
  connectedUsername?: string | null;
  lastCheckinAt: string | null;
  reminderSnoozedUntil: string | null;
  createdAt: string;
  checkinCount?: number;
  giftCount?: number;
}

export interface CheckinItem {
  id: number;
  connectionId: number;
  connectionName?: string;
  activityType: ActivityType;
  note: string;
  pointsAwarded: number;
  checkinDate: string;
  createdAt: string;
}

export interface GentleReminder {
  connectionId: number;
  connectionName: string;
  relationship: string;
  avatarColor: string;
  daysSinceLast: number | null;
  message: string;
  kind: 'occasion' | 'checkin' | 'welcome';
  specialLabel?: string | null;
}

export interface DioramaObjectData {
  instanceId: string;
  modelType: ModelType;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  secondaryColor?: string;
  shapeStyle?: ObjectShapeStyle;
}

export interface GiftBoundsData {
  width: number;
  height: number;
  depth: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  padding: number;
  baseShape?: BaseShape;
  baseSize?: number;
  baseColor?: string;
  baseTopColor?: string;
  snowSeed?: number;
  snowDepth?: number;
  direction?: GiftDirection;
  senderName?: string;
  /** Free-text gift reason when the "Custom" reason was chosen instead of a listed occasion. */
  customReason?: string;
  season?: GiftSeason;
  year?: number;
}

export function inferSeasonFromMonth(monthIndex: number): GiftSeason {
  if (monthIndex === 11) return 'Holidays';
  if (monthIndex === 0 || monthIndex === 1) return 'Winter';
  if (monthIndex >= 2 && monthIndex <= 4) return 'Spring';
  if (monthIndex >= 5 && monthIndex <= 7) return 'Summer';
  return 'Autumn';
}

export function getGiftSeasonAndYear(gift: {
  createdAt: string;
  occasionName?: string | null;
  boundsJson?: GiftBoundsData | null;
}): { season: GiftSeason; year: number; label: string } {
  const created = new Date(gift.createdAt);
  const fallbackYear = Number.isNaN(created.getTime()) ? new Date().getFullYear() : created.getFullYear();
  const fallbackMonth = Number.isNaN(created.getTime()) ? new Date().getMonth() : created.getMonth();

  const year = gift.boundsJson?.year ?? fallbackYear;
  let season: GiftSeason | undefined = gift.boundsJson?.season;

  if (!season && gift.occasionName) {
    const occ = gift.occasionName.toLowerCase();
    if (occ.includes('christmas') || occ.includes('holiday') || occ.includes('new year')) {
      season = 'Holidays';
    } else if (occ.includes('winter')) {
      season = 'Winter';
    } else if (occ.includes('spring') || occ.includes('easter')) {
      season = 'Spring';
    } else if (occ.includes('summer')) {
      season = 'Summer';
    } else if (occ.includes('autumn') || occ.includes('fall') || occ.includes('thanksgiving')) {
      season = 'Autumn';
    }
  }

  const resolvedSeason = season ?? inferSeasonFromMonth(fallbackMonth);
  const label = resolvedSeason === 'Year-Round' ? `Year-Round ${year}` : `${resolvedSeason} ${year}`;
  return { season: resolvedSeason, year, label };
}

export function isReceivedGift(gift: { boundsJson?: GiftBoundsData | null }): boolean {
  return gift.boundsJson?.direction === 'received';
}

export interface GiftItem {
  id: number;
  connectionId: number | null;
  connectionName?: string | null;
  occasionId: number | null;
  occasionName?: string | null;
  title: string;
  message: string;
  wrappingColor: string;
  ribbonColor: string;
  paddingLevel: PaddingLevel;
  sceneJson: DioramaObjectData[];
  boundsJson: GiftBoundsData | null;
  status: 'draft' | 'wrapped' | 'unwrapped_preview';
  /** Present only on gifts someone else sent you (read-only for you). */
  senderUserId?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardPayload {
  profile: UserProfile;
  stats: {
    connectionsCount: number;
    checkinsThisWeek: number;
    giftsCraftedCount: number;
    giftsWithRecipientsCount: number;
  };
  reminders: GentleReminder[];
  recentCheckins: CheckinItem[];
  connectionsPreview: ConnectionItem[];
  occasions: OccasionItem[];
}

export type ModelCategory =
  | 'celebration'
  | 'keepsake'
  | 'cozy'
  | 'furniture'
  | 'nature'
  | 'festive';

export const ALL_MODEL_TYPES = [
  'christmas_tree',
  'regular_tree',
  'gift_box',
  'snowman',
  'wreath',
  'chair',
  'armchair',
  'desk',
  'campfire',
  'book',
  'table_lamp',
  'lantern',
  'birthday_cake',
  'cupcake',
  'balloon_bouquet',
  'flower_bouquet',
  'teddy_bear',
  'heart_sculpture',
  'snow_globe',
  'trophy',
  'photo_frame',
  'music_box',
  'ring_box',
  'perfume_bottle',
  'coffee_mug',
  'tea_set',
  'succulent_pot',
  'vinyl_player',
  'camera',
  'guitar',
  'candle_trio',
  'alarm_clock',
  'cushion_pile',
  // Festival & Indian Calendar models (40)
  'diya',
  'diya_thali',
  'rangoli',
  'kandil',
  'mithai_box',
  'puja_thali',
  'kalash',
  'lotus_bloom',
  'toran_arch',
  'sparkler_pot',
  'gulal_bowls',
  'pichkari',
  'dandiya_sticks',
  'dhol_drum',
  'garba_pot',
  'bansuri_flute',
  'peacock_feather',
  'dahi_handi',
  'jhula_swing',
  'rakhi_thali',
  'crescent_lamp',
  'fanoos_lantern',
  'dates_platter',
  'star_finial',
  'gingerbread_house',
  'stocking',
  'candy_cane',
  'sleigh',
  'patang_kite',
  'firki_spool',
  'sugarcane_bundle',
  'tilgul_bowl',
  'pookalam_ring',
  'snake_boat',
  'kasavu_umbrella',
  'shivling_stand',
  'damru_drum',
  'trishul_stand',
  'marigold_garland',
  'gift_hamper',
  // Valentine's Day models (10)
  'rose_stem',
  'chocolate_box',
  'love_letter',
  'champagne_flutes',
  'chocolate_strawberry',
  'heart_balloon',
  'macaron_tower',
  'couple_mugs',
  'rose_dome',
  'heart_cake',
] as const;

export type ModelType = (typeof ALL_MODEL_TYPES)[number];

export interface ModelCatalogItem {
  type: ModelType;
  name: string;
  category: ModelCategory;
  description: string;
  defaultColor: string;
  defaultSecondaryColor?: string;
  defaultScale: number;
  minScale: number;
  maxScale: number;
  occasionTags: string[];
}

export const MODEL_CATALOG: ModelCatalogItem[] = [
  // Celebration & Birthday
  {
    type: 'gift_box',
    name: 'Gift Box',
    category: 'celebration',
    description: 'Ribbon-wrapped parcel with bow and crisp lid bevel',
    defaultColor: '#c6a0f6',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.4,
    maxScale: 2.2,
    occasionTags: ['all'],
  },
  {
    type: 'birthday_cake',
    name: 'Birthday Cake',
    category: 'celebration',
    description: 'Two-tier frosted cake with glowing candles',
    defaultColor: '#f5bde6',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['birthday', 'celebration'],
  },
  {
    type: 'cupcake',
    name: 'Cupcake',
    category: 'celebration',
    description: 'Swirled frosting cupcake with cherry & wrapper',
    defaultColor: '#f0c6c6',
    defaultSecondaryColor: '#ed8796',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['birthday', 'celebration'],
  },
  {
    type: 'balloon_bouquet',
    name: 'Balloons',
    category: 'celebration',
    description: 'Cluster of floating pastel balloons on ribbons',
    defaultColor: '#7dc4e4',
    defaultSecondaryColor: '#f5bde6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['birthday', 'celebration', 'new_year'],
  },
  {
    type: 'flower_bouquet',
    name: 'Flower Bouquet',
    category: 'celebration',
    description: 'Wrapped bouquet of blooming pastel roses & stems',
    defaultColor: '#ed8796',
    defaultSecondaryColor: '#f4dbd6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['anniversary', 'birthday', 'all'],
  },
  {
    type: 'trophy',
    name: 'Keepsake Trophy',
    category: 'celebration',
    description: 'Golden metallic cup on a stepped plinth',
    defaultColor: '#eed49f',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['celebration', 'all'],
  },

  // Love & Keepsakes
  {
    type: 'teddy_bear',
    name: 'Teddy Bear',
    category: 'keepsake',
    description: 'Plush seated bear with bow tie & cozy ears',
    defaultColor: '#f5a97f',
    defaultSecondaryColor: '#ed8796',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['birthday', 'anniversary', 'all'],
  },
  {
    type: 'heart_sculpture',
    name: 'Heart Keepsake',
    category: 'keepsake',
    description: 'Extruded heart sculpture on a brass stand',
    defaultColor: '#ed8796',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['anniversary', 'all'],
  },
  {
    type: 'ring_box',
    name: 'Ring Box',
    category: 'keepsake',
    description: 'Open velvet keepsake box with solitaire ring',
    defaultColor: '#c6a0f6',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['anniversary'],
  },
  {
    type: 'perfume_bottle',
    name: 'Perfume Bottle',
    category: 'keepsake',
    description: 'Faceted tinted glass flacon with gold cap',
    defaultColor: '#f5bde6',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['birthday', 'anniversary'],
  },
  {
    type: 'music_box',
    name: 'Music Box',
    category: 'keepsake',
    description: 'Open wooden melody box with golden wind key',
    defaultColor: '#ee99a0',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },
  {
    type: 'photo_frame',
    name: 'Photo Frame',
    category: 'keepsake',
    description: 'Tabletop wooden frame holding a landscape print',
    defaultColor: '#8aadf4',
    defaultSecondaryColor: '#f4dbd6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['all'],
  },
  {
    type: 'book',
    name: 'Storybook',
    category: 'keepsake',
    description: 'Open hardcover keepsake book with layered pages',
    defaultColor: '#8aadf4',
    defaultSecondaryColor: '#f4dbd6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['all'],
  },

  // Cozy & Lifestyle Gifts
  {
    type: 'coffee_mug',
    name: 'Coffee Mug',
    category: 'cozy',
    description: 'Ceramic mug filled with warm brew on coaster',
    defaultColor: '#f4dbd6',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.4,
    occasionTags: ['all'],
  },
  {
    type: 'tea_set',
    name: 'Tea Set',
    category: 'cozy',
    description: 'Teapot and teacup arranged on a serving tray',
    defaultColor: '#8bd5ca',
    defaultSecondaryColor: '#f4dbd6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },
  {
    type: 'candle_trio',
    name: 'Candle Trio',
    category: 'cozy',
    description: 'Three pillar candles glowing on a ceramic dish',
    defaultColor: '#eed49f',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['all'],
  },
  {
    type: 'vinyl_player',
    name: 'Record Player',
    category: 'cozy',
    description: 'Vintage turntable with vinyl disc and tonearm',
    defaultColor: '#b7bdf8',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['birthday', 'all'],
  },
  {
    type: 'camera',
    name: 'Vintage Camera',
    category: 'cozy',
    description: 'Retro rangefinder camera with glass lens & dial',
    defaultColor: '#8087a2',
    defaultSecondaryColor: '#7dc4e4',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['all'],
  },
  {
    type: 'guitar',
    name: 'Acoustic Guitar',
    category: 'cozy',
    description: 'Classic wooden guitar resting on a floor stand',
    defaultColor: '#f5a97f',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },
  {
    type: 'alarm_clock',
    name: 'Desk Clock',
    category: 'cozy',
    description: 'Twin-bell tabletop clock with brass dial ring',
    defaultColor: '#91d7e3',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['all'],
  },
  {
    type: 'cushion_pile',
    name: 'Throw Pillows',
    category: 'cozy',
    description: 'Layered soft plush cushions in pastel tones',
    defaultColor: '#c6a0f6',
    defaultSecondaryColor: '#f4dbd6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['all'],
  },
  {
    type: 'campfire',
    name: 'Campfire',
    category: 'cozy',
    description: 'River stones, crossed logs & glowing flames',
    defaultColor: '#f5a97f',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all', 'winter'],
  },
  {
    type: 'table_lamp',
    name: 'Warm Lamp',
    category: 'cozy',
    description: 'Brass-base reading lamp with glowing shade',
    defaultColor: '#eed49f',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },
  {
    type: 'lantern',
    name: 'Glass Lantern',
    category: 'cozy',
    description: 'Framed glass candle lantern casting soft warmth',
    defaultColor: '#7dc4e4',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all', 'winter'],
  },

  // Furniture
  {
    type: 'chair',
    name: 'Wooden Chair',
    category: 'furniture',
    description: 'Slatted timber dining chair with tapered legs',
    defaultColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },
  {
    type: 'armchair',
    name: 'Cozy Armchair',
    category: 'furniture',
    description: 'Plush reading chair with armrests & throw pillow',
    defaultColor: '#b7bdf8',
    defaultSecondaryColor: '#f4dbd6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },
  {
    type: 'desk',
    name: 'Study Desk',
    category: 'furniture',
    description: 'Writing table with drawer, brass pull & notebook',
    defaultColor: '#ee99a0',
    defaultSecondaryColor: '#eed49f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },

  // Nature
  {
    type: 'regular_tree',
    name: 'Meadow Tree',
    category: 'nature',
    description: 'Sculpted leafy canopy on a tapered bark trunk',
    defaultColor: '#a6da95',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['all'],
  },
  {
    type: 'succulent_pot',
    name: 'Potted Plant',
    category: 'nature',
    description: 'Layered rosette succulent in a ceramic pot',
    defaultColor: '#a6da95',
    defaultSecondaryColor: '#f5a97f',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['all'],
  },

  // Festive & Winter
  {
    type: 'christmas_tree',
    name: 'Christmas Tree',
    category: 'festive',
    description: 'Layered evergreen with star topper & ornaments',
    defaultColor: '#a6da95',
    defaultSecondaryColor: '#ed8796',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['christmas', 'winter'],
  },
  {
    type: 'snow_globe',
    name: 'Snow Globe',
    category: 'festive',
    description: 'Glass dome cradling a miniature pine & snow drift',
    defaultColor: '#a6da95',
    defaultSecondaryColor: '#c6a0f6',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.2,
    occasionTags: ['christmas', 'winter', 'all'],
  },
  {
    type: 'snowman',
    name: 'Snowman',
    category: 'festive',
    description: 'Scarfed snow friend with hat, carrot nose & twigs',
    defaultColor: '#cad3f5',
    defaultSecondaryColor: '#ed8796',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['christmas', 'winter'],
  },
  {
    type: 'wreath',
    name: 'Festive Wreath',
    category: 'festive',
    description: 'Standing holly wreath with ribbon bow & berries',
    defaultColor: '#8bd5ca',
    defaultSecondaryColor: '#ed8796',
    defaultScale: 1,
    minScale: 0.45,
    maxScale: 2.0,
    occasionTags: ['christmas'],
  },
];

export const RELATIONSHIP_OPTIONS = [
  'Friend',
  'Family',
  'Partner',
  'Relative',
  'Mentor',
  'Colleague',
];

export const ACTIVITY_OPTIONS: {
  value: ActivityType;
  label: string;
  basePoints: number;
  hint: string;
}[] = [
  { value: 'message', label: 'Sent a message', basePoints: 10, hint: 'A thoughtful check-in text or voice note' },
  { value: 'call', label: 'Had a call', basePoints: 18, hint: 'Caught up over a voice or video call' },
  { value: 'visit', label: 'Spent time together', basePoints: 25, hint: 'Shared coffee, a meal, or a walk in person' },
  { value: 'occasion', label: 'Celebrated an occasion', basePoints: 22, hint: 'Remembered a birthday, holiday, or milestone' },
  { value: 'file', label: 'Sent a custom gift', basePoints: 35, hint: 'Share a photo, PDF, note, audio clip, or keepsake file' },
  { value: 'gift', label: 'Crafted a 3D gift', basePoints: 20, hint: 'Made a personalized diorama keepsake' },
];

export interface AccountIdentity {
  id: number;
  type: 'email' | 'phone' | 'google';
  value: string;
  verified: boolean;
}

export interface AccountInfo {
  username: string | null;
  displayName: string;
  hasPassword: boolean;
  identities: AccountIdentity[];
}

export interface ReceivedFile {
  id: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  note: string;
  senderName: string;
  createdAt: string;
  downloadedAt: string | null;
}

export interface SentFile {
  id: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  note: string;
  createdAt: string;
  downloadedAt: string | null;
  delivered: boolean;
  recipientEmail: string | null;
  recipientName: string | null;
}
