import { relations } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export interface SceneObjectJson {
  instanceId: string;
  modelType: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  secondaryColor?: string;
  shapeStyle?: 'classic' | 'rounded' | 'tall' | 'wide' | 'faceted';
}

export interface GiftBoundsJson {
  width: number;
  height: number;
  depth: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  padding: number;
  baseShape?: 'round' | 'rectangle' | 'square' | 'triangle' | 'hexagon';
  baseSize?: number;
  baseColor?: string;
  baseTopColor?: string;
  snowSeed?: number;
  snowDepth?: number;
  direction?: 'sent' | 'received';
  senderName?: string;
  season?: 'Holidays' | 'Winter' | 'Spring' | 'Summer' | 'Autumn' | 'Year-Round';
  year?: number;
}

export interface AssetMetadataJson {
  storageProvider?: string;
  bucket?: string;
  objectKey?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
}

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().default(''),
    emailVerified: boolean('email_verified').notNull().default(false),
    usernameKey: text('username_key').unique(),
    displayName: text('display_name').notNull().default(''),
    bioNote: text('bio_note').notNull().default(''),
    profileImageUrl: text('profile_image_url'),
    avatarHue: text('avatar_hue').notNull().default('mauve'),
    preferredTheme: text('preferred_theme').notNull().default('macchiato'),
    warmthPoints: integer('warmth_points').notNull().default(0),
    currentStreak: integer('current_streak').notNull().default(0),
    longestStreak: integer('longest_streak').notNull().default(0),
    graceDaysUsed: integer('grace_days_used').notNull().default(0),
    lastMeaningfulDate: text('last_meaningful_date'),
    passwordHash: text('password_hash'),
    passwordSalt: text('password_salt'),
    authProvider: text('auth_provider').notNull().default('local'),
    externalAuthId: text('external_auth_id'),
    location: text('location').notNull().default(''),
    preferredRegion: text('preferred_region').notNull().default('all'),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    gender: text('gender').notNull().default(''),
    age: integer('age'),
    birthday: text('birthday'),
    birthdayVisibility: text('birthday_visibility').notNull().default('connections'),
    accountStatus: text('account_status').notNull().default('active'),
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_email_idx').on(table.email),
    index('users_birthday_idx').on(table.birthday),
    index('users_status_idx').on(table.accountStatus),
  ],
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    refreshTokenHash: text('refresh_token_hash').unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    lastUsedAt: timestamp('last_used_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('user_sessions_user_idx').on(table.userId),
    index('user_sessions_expires_idx').on(table.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('password_reset_user_idx').on(table.userId)],
);

export const loginHistory = pgTable(
  'login_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    identifier: text('identifier').notNull().default(''),
    authMethod: text('auth_method').notNull().default('password'),
    status: text('status').notNull(), // success | failed | logout
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('login_history_user_idx').on(table.userId),
    index('login_history_created_idx').on(table.createdAt),
  ],
);

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  preferredFestivalRegion: text('preferred_festival_region').notNull().default('all'),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  quietHoursStart: text('quiet_hours_start'),
  quietHoursEnd: text('quiet_hours_end'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const relationshipPreferences = pgTable('relationship_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  allowSearchByEmail: boolean('allow_search_by_email').notNull().default(true),
  allowSearchByName: boolean('allow_search_by_name').notNull().default(true),
  defaultCheckinCadenceDays: integer('default_checkin_cadence_days').notNull().default(7),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const occasions = pgTable('occasions', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  themeKey: text('theme_key').notNull().default('winter_cozy'),
  defaultWrappingColor: text('default_wrapping_color').notNull().default('#c6a0f6'),
  defaultRibbonColor: text('default_ribbon_color').notNull().default('#f5a97f'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

// Emails / phones / Google accounts linked to one user. Only `verified` identities are trusted for matching.
export const userIdentities = pgTable(
  'user_identities',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // email | phone | google
    value: text('value').notNull(), // normalized email / E.164-ish phone / google sub
    verified: boolean('verified').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('user_identities_user_idx').on(table.userId),
    // A verified identity belongs to exactly one account.
    uniqueIndex('user_identities_verified_uidx')
      .on(table.type, table.value)
      .where(sql`${table.verified} = true`),
    uniqueIndex('user_identities_user_value_uidx').on(table.userId, table.type, table.value),
  ],
);

// Files sent via "Send Custom Gift" (demo: stored in Postgres, capped at 4 MB to fit Vercel's request limit).
export const sharedFiles = pgTable(
  'shared_files',
  {
    id: serial('id').primaryKey(),
    senderUserId: integer('sender_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    connectionId: integer('connection_id').references(() => connections.id, { onDelete: 'set null' }),
    recipientUserId: integer('recipient_user_id').references(() => users.id, { onDelete: 'set null' }),
    recipientEmail: text('recipient_email'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull().default('application/octet-stream'),
    fileSize: integer('file_size').notNull(),
    note: text('note').notNull().default(''),
    data: bytea('data').notNull(),
    downloadedAt: timestamp('downloaded_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('shared_files_sender_idx').on(table.senderUserId),
    index('shared_files_recipient_idx').on(table.recipientUserId),
    index('shared_files_recipient_email_idx').on(table.recipientEmail),
  ],
);

export const connections = pgTable(
  'connections',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    connectedUserId: integer('connected_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    isRegisteredUser: boolean('is_registered_user').notNull().default(false),
    status: text('status').notNull().default('accepted'),
    acceptedAt: timestamp('accepted_at'),
    name: text('name').notNull(),
    relationship: text('relationship').notNull().default('Friend'),
    avatarColor: text('avatar_color').notNull().default('peach'),
    specialDate: text('special_date'),
    specialLabel: text('special_label'),
    checkinCadenceDays: integer('checkin_cadence_days').notNull().default(7),
    notes: text('notes').notNull().default(''),
    email: text('email'),
    phone: text('phone'),
    isFavorite: boolean('is_favorite').notNull().default(false),
    lastCheckinAt: timestamp('last_checkin_at'),
    reminderSnoozedUntil: timestamp('reminder_snoozed_until'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('connections_user_idx').on(table.userId),
    index('connections_connected_user_idx').on(table.connectedUserId),
    uniqueIndex('connections_user_pair_uidx')
      .on(table.userId, table.connectedUserId)
      .where(sql`${table.connectedUserId} IS NOT NULL`),
    check('connections_no_self_check', sql`${table.connectedUserId} IS NULL OR ${table.connectedUserId} <> ${table.userId}`),
  ],
);

export const connectionRequests = pgTable(
  'connection_requests',
  {
    id: serial('id').primaryKey(),
    senderUserId: integer('sender_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    recipientUserId: integer('recipient_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    message: text('message').notNull().default(''),
    status: text('status').notNull().default('pending'), // pending | accepted | rejected | cancelled
    respondedAt: timestamp('responded_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('conn_req_recipient_status_idx').on(table.recipientUserId, table.status),
    index('conn_req_sender_status_idx').on(table.senderUserId, table.status),
    uniqueIndex('conn_req_pending_pair_uidx')
      .on(table.senderUserId, table.recipientUserId)
      .where(sql`${table.status} = 'pending'`),
    check('conn_req_no_self_check', sql`${table.senderUserId} <> ${table.recipientUserId}`),
  ],
);

export const blockedUsers = pgTable(
  'blocked_users',
  {
    id: serial('id').primaryKey(),
    blockerUserId: integer('blocker_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    blockedUserId: integer('blocked_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('blocked_users_pair_uidx').on(table.blockerUserId, table.blockedUserId),
    check('blocked_users_no_self_check', sql`${table.blockerUserId} <> ${table.blockedUserId}`),
  ],
);

export const importantDates = pgTable(
  'important_dates',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    connectionId: integer('connection_id').references(() => connections.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    eventType: text('event_type').notNull().default('custom'), // birthday | anniversary | wedding | milestone | custom
    eventDate: text('event_date').notNull(), // YYYY-MM-DD or MM-DD
    isRecurring: boolean('is_recurring').notNull().default(true),
    reminderDays: jsonb('reminder_days').$type<number[]>().notNull().default([7, 3, 1, 0]),
    notes: text('notes').notNull().default(''),
    isEnabled: boolean('is_enabled').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('important_dates_user_idx').on(table.userId)],
);

export const festivalEvents = pgTable(
  'festival_events',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    themeId: text('theme_id').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    region: text('region').notNull().default('all'),
    regionsJson: jsonb('regions_json').$type<string[]>().notNull().default(['all']),
    isLunar: boolean('is_lunar').notNull().default(false),
    lunarInfo: text('lunar_info'),
    description: text('description').notNull().default(''),
    greeting: text('greeting').notNull().default(''),
    badgeLabel: text('badge_label').notNull().default(''),
    priority: integer('priority').notNull().default(10),
    source: text('source').notNull().default('curated_panchang'),
    isActive: boolean('is_active').notNull().default(true),
    syncedAt: timestamp('synced_at').defaultNow().notNull(),
  },
  (table) => [
    index('festival_events_date_idx').on(table.startDate, table.endDate),
    index('festival_events_theme_idx').on(table.themeId),
  ],
);

export const festivalSyncLogs = pgTable('festival_sync_logs', {
  id: serial('id').primaryKey(),
  source: text('source').notNull(),
  status: text('status').notNull(), // success | fallback | error
  eventsCount: integer('events_count').notNull().default(0),
  errorMessage: text('error_message'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

export const checkins = pgTable(
  'checkins',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    connectionId: integer('connection_id')
      .references(() => connections.id, { onDelete: 'cascade' })
      .notNull(),
    activityType: text('activity_type').notNull(),
    note: text('note').notNull().default(''),
    pointsAwarded: integer('points_awarded').notNull().default(0),
    checkinDate: text('checkin_date').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('checkins_user_date_idx').on(table.userId, table.checkinDate),
    index('checkins_connection_idx').on(table.connectionId, table.createdAt),
  ],
);

export const gifts = pgTable(
  'gifts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    recipientUserId: integer('recipient_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    connectionId: integer('connection_id').references(() => connections.id, {
      onDelete: 'set null',
    }),
    // Set when the gift was addressed to an email with no account yet; claimed on that email's verified sign-in.
    recipientEmail: text('recipient_email'),
    occasionId: integer('occasion_id').references(() => occasions.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    message: text('message').notNull().default(''),
    wrappingColor: text('wrapping_color').notNull().default('#c6a0f6'),
    ribbonColor: text('ribbon_color').notNull().default('#f5a97f'),
    paddingLevel: text('padding_level').notNull().default('cozy'),
    sceneJson: jsonb('scene_json').$type<SceneObjectJson[]>().notNull(),
    boundsJson: jsonb('bounds_json').$type<GiftBoundsJson>(),
    assetMetaJson: jsonb('asset_meta_json').$type<AssetMetadataJson[]>(),
    visibility: text('visibility').notNull().default('private'), // private | recipient | shared
    status: text('status').notNull().default('wrapped'), // draft | wrapped | sent | delivered | opened | archived
    sentAt: timestamp('sent_at'),
    deliveredAt: timestamp('delivered_at'),
    openedAt: timestamp('opened_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('gifts_user_idx').on(table.userId),
    index('gifts_recipient_user_idx').on(table.recipientUserId),
    index('gifts_status_idx').on(table.status),
  ],
);

export const giftRecipients = pgTable(
  'gift_recipients',
  {
    id: serial('id').primaryKey(),
    giftId: integer('gift_id')
      .references(() => gifts.id, { onDelete: 'cascade' })
      .notNull(),
    recipientUserId: integer('recipient_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    contactId: integer('contact_id').references(() => connections.id, {
      onDelete: 'set null',
    }),
    deliveryStatus: text('delivery_status').notNull().default('pending'), // pending | sent | delivered | opened
    sentAt: timestamp('sent_at'),
    deliveredAt: timestamp('delivered_at'),
    openedAt: timestamp('opened_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('gift_recipients_gift_idx').on(table.giftId),
    index('gift_recipients_user_idx').on(table.recipientUserId),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientUserId: integer('recipient_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    senderUserId: integer('sender_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    type: text('type').notNull(), // birthday | festival | gift_received | gift_opened | connection_request | connection_accepted | important_date | checkin
    title: text('title').notNull(),
    message: text('message').notNull(),
    relatedEntityType: text('related_entity_type'),
    relatedEntityId: text('related_entity_id'),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    scheduledFor: timestamp('scheduled_for').defaultNow().notNull(),
    sentAt: timestamp('sent_at'),
    readAt: timestamp('read_at'),
    deliveryStatus: text('delivery_status').notNull().default('pending'), // pending | sent | failed | in_app_only
    retryCount: integer('retry_count').notNull().default(0),
    lastError: text('last_error'),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_recipient_created_idx').on(table.recipientUserId, table.createdAt),
    index('notifications_delivery_idx').on(table.deliveryStatus, table.scheduledFor),
  ],
);

export const notificationPreferences = pgTable('notification_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  birthdayEnabled: boolean('birthday_enabled').notNull().default(true),
  birthdayIntervalsJson: jsonb('birthday_intervals_json').$type<number[]>().notNull().default([7, 3, 1, 0]),
  festivalEnabled: boolean('festival_enabled').notNull().default(true),
  festivalIntervalsJson: jsonb('festival_intervals_json').$type<number[]>().notNull().default([7, 3, 1, 0]),
  giftEnabled: boolean('gift_enabled').notNull().default(true),
  connectionEnabled: boolean('connection_enabled').notNull().default(true),
  importantDateEnabled: boolean('important_date_enabled').notNull().default(true),
  checkinEnabled: boolean('checkin_enabled').notNull().default(true),
  pushEnabled: boolean('push_enabled').notNull().default(true),
  inAppEnabled: boolean('in_app_enabled').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const deviceTokens = pgTable(
  'device_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    token: text('token').notNull().unique(),
    platform: text('platform').notNull().default('web'), // web | android | ios
    userAgent: text('user_agent'),
    isActive: boolean('is_active').notNull().default(true),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('device_tokens_user_active_idx').on(table.userId, table.isActive)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorUserId),
    index('audit_logs_created_idx').on(table.createdAt),
  ],
);

export const usersRelations = relations(users, ({ many, one }) => ({
  connections: many(connections),
  checkins: many(checkins),
  gifts: many(gifts),
  sessions: many(userSessions),
  importantDates: many(importantDates),
  notifications: many(notifications),
  deviceTokens: many(deviceTokens),
  preferences: one(userPreferences),
  notificationPreferences: one(notificationPreferences),
  relationshipPreferences: one(relationshipPreferences),
}));

export const connectionsRelations = relations(connections, ({ one, many }) => ({
  owner: one(users, { fields: [connections.userId], references: [users.id] }),
  connectedUser: one(users, {
    fields: [connections.connectedUserId],
    references: [users.id],
  }),
  checkins: many(checkins),
  gifts: many(gifts),
}));

export const checkinsRelations = relations(checkins, ({ one }) => ({
  owner: one(users, { fields: [checkins.userId], references: [users.id] }),
  connection: one(connections, {
    fields: [checkins.connectionId],
    references: [connections.id],
  }),
}));

export const giftsRelations = relations(gifts, ({ one, many }) => ({
  owner: one(users, { fields: [gifts.userId], references: [users.id] }),
  recipient: one(connections, {
    fields: [gifts.connectionId],
    references: [connections.id],
  }),
  recipientUser: one(users, {
    fields: [gifts.recipientUserId],
    references: [users.id],
  }),
  occasion: one(occasions, {
    fields: [gifts.occasionId],
    references: [occasions.id],
  }),
  deliveries: many(giftRecipients),
}));
