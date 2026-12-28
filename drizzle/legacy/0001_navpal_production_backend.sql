-- Additive migration for NavPal production backend.
-- Safe to run repeatedly on existing databases (uses IF NOT EXISTS).
-- Preserves all existing users, occasions, connections, checkins, and gifts IDs.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS username_key text,
  ADD COLUMN IF NOT EXISTS profile_image_url text,
  ADD COLUMN IF NOT EXISTS password_salt text,
  ADD COLUMN IF NOT EXISTS auth_provider text NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS external_auth_id text,
  ADD COLUMN IF NOT EXISTS preferred_region text NOT NULL DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS birthday_visibility text NOT NULL DEFAULT 'connections',
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS last_login_at timestamp;

CREATE UNIQUE INDEX IF NOT EXISTS users_username_key_uidx ON users (username_key) WHERE username_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_email_idx ON users (email);
CREATE INDEX IF NOT EXISTS users_birthday_idx ON users (birthday);
CREATE INDEX IF NOT EXISTS users_status_idx ON users (account_status);

ALTER TABLE connections
  ADD COLUMN IF NOT EXISTS connected_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_registered_user boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'accepted',
  ADD COLUMN IF NOT EXISTS accepted_at timestamp,
  ADD COLUMN IF NOT EXISTS updated_at timestamp NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS connections_user_idx ON connections (user_id);
CREATE INDEX IF NOT EXISTS connections_connected_user_idx ON connections (connected_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS connections_user_pair_uidx ON connections (user_id, connected_user_id) WHERE connected_user_id IS NOT NULL;

ALTER TABLE gifts
  ADD COLUMN IF NOT EXISTS recipient_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS asset_meta_json jsonb,
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS sent_at timestamp,
  ADD COLUMN IF NOT EXISTS delivered_at timestamp,
  ADD COLUMN IF NOT EXISTS opened_at timestamp;

CREATE INDEX IF NOT EXISTS gifts_user_idx ON gifts (user_id);
CREATE INDEX IF NOT EXISTS gifts_recipient_user_idx ON gifts (recipient_user_id);
CREATE INDEX IF NOT EXISTS gifts_status_idx ON gifts (status);

CREATE TABLE IF NOT EXISTS user_sessions (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  refresh_token_hash text UNIQUE,
  ip_address text,
  user_agent text,
  expires_at timestamp NOT NULL,
  revoked_at timestamp,
  last_used_at timestamp NOT NULL DEFAULT now(),
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_sessions_user_idx ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS user_sessions_expires_idx ON user_sessions (expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamp NOT NULL,
  used_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_reset_user_idx ON password_reset_tokens (user_id);

CREATE TABLE IF NOT EXISTS login_history (
  id serial PRIMARY KEY,
  user_id integer REFERENCES users(id) ON DELETE SET NULL,
  identifier text NOT NULL DEFAULT '',
  auth_method text NOT NULL DEFAULT 'password',
  status text NOT NULL,
  ip_address text,
  user_agent text,
  failure_reason text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_history_user_idx ON login_history (user_id);
CREATE INDEX IF NOT EXISTS login_history_created_idx ON login_history (created_at);

CREATE TABLE IF NOT EXISTS user_preferences (
  id serial PRIMARY KEY,
  user_id integer NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  preferred_festival_region text NOT NULL DEFAULT 'all',
  preferred_language text NOT NULL DEFAULT 'en',
  quiet_hours_start text,
  quiet_hours_end text,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS relationship_preferences (
  id serial PRIMARY KEY,
  user_id integer NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  allow_search_by_email boolean NOT NULL DEFAULT true,
  allow_search_by_name boolean NOT NULL DEFAULT true,
  default_checkin_cadence_days integer NOT NULL DEFAULT 7,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS connection_requests (
  id serial PRIMARY KEY,
  sender_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  responded_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT conn_req_no_self_check CHECK (sender_user_id <> recipient_user_id)
);
CREATE INDEX IF NOT EXISTS conn_req_recipient_status_idx ON connection_requests (recipient_user_id, status);
CREATE INDEX IF NOT EXISTS conn_req_sender_status_idx ON connection_requests (sender_user_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS conn_req_pending_pair_uidx ON connection_requests (sender_user_id, recipient_user_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS blocked_users (
  id serial PRIMARY KEY,
  blocker_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  created_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT blocked_users_no_self_check CHECK (blocker_user_id <> blocked_user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS blocked_users_pair_uidx ON blocked_users (blocker_user_id, blocked_user_id);

CREATE TABLE IF NOT EXISTS important_dates (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connection_id integer REFERENCES connections(id) ON DELETE SET NULL,
  title text NOT NULL,
  event_type text NOT NULL DEFAULT 'custom',
  event_date text NOT NULL,
  is_recurring boolean NOT NULL DEFAULT true,
  reminder_days jsonb NOT NULL DEFAULT '[7,3,1,0]'::jsonb,
  notes text NOT NULL DEFAULT '',
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS important_dates_user_idx ON important_dates (user_id);

CREATE TABLE IF NOT EXISTS festival_events (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  theme_id text NOT NULL,
  start_date text NOT NULL,
  end_date text NOT NULL,
  region text NOT NULL DEFAULT 'all',
  regions_json jsonb NOT NULL DEFAULT '["all"]'::jsonb,
  is_lunar boolean NOT NULL DEFAULT false,
  lunar_info text,
  description text NOT NULL DEFAULT '',
  greeting text NOT NULL DEFAULT '',
  badge_label text NOT NULL DEFAULT '',
  priority integer NOT NULL DEFAULT 10,
  source text NOT NULL DEFAULT 'curated_panchang',
  is_active boolean NOT NULL DEFAULT true,
  synced_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS festival_events_date_idx ON festival_events (start_date, end_date);
CREATE INDEX IF NOT EXISTS festival_events_theme_idx ON festival_events (theme_id);

CREATE TABLE IF NOT EXISTS festival_sync_logs (
  id serial PRIMARY KEY,
  source text NOT NULL,
  status text NOT NULL,
  events_count integer NOT NULL DEFAULT 0,
  error_message text,
  started_at timestamp NOT NULL DEFAULT now(),
  completed_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gift_recipients (
  id serial PRIMARY KEY,
  gift_id integer NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  recipient_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  contact_id integer REFERENCES connections(id) ON DELETE SET NULL,
  delivery_status text NOT NULL DEFAULT 'pending',
  sent_at timestamp,
  delivered_at timestamp,
  opened_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gift_recipients_gift_idx ON gift_recipients (gift_id);
CREATE INDEX IF NOT EXISTS gift_recipients_user_idx ON gift_recipients (recipient_user_id);

CREATE TABLE IF NOT EXISTS notifications (
  id serial PRIMARY KEY,
  recipient_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  related_entity_type text,
  related_entity_id text,
  idempotency_key text NOT NULL UNIQUE,
  scheduled_for timestamp NOT NULL DEFAULT now(),
  sent_at timestamp,
  read_at timestamp,
  delivery_status text NOT NULL DEFAULT 'pending',
  retry_count integer NOT NULL DEFAULT 0,
  last_error text,
  metadata_json jsonb,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_recipient_created_idx ON notifications (recipient_user_id, created_at);
CREATE INDEX IF NOT EXISTS notifications_delivery_idx ON notifications (delivery_status, scheduled_for);

CREATE TABLE IF NOT EXISTS notification_preferences (
  id serial PRIMARY KEY,
  user_id integer NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  birthday_enabled boolean NOT NULL DEFAULT true,
  birthday_intervals_json jsonb NOT NULL DEFAULT '[7,3,1,0]'::jsonb,
  festival_enabled boolean NOT NULL DEFAULT true,
  festival_intervals_json jsonb NOT NULL DEFAULT '[7,3,1,0]'::jsonb,
  gift_enabled boolean NOT NULL DEFAULT true,
  connection_enabled boolean NOT NULL DEFAULT true,
  important_date_enabled boolean NOT NULL DEFAULT true,
  checkin_enabled boolean NOT NULL DEFAULT true,
  push_enabled boolean NOT NULL DEFAULT true,
  in_app_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS device_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text NOT NULL DEFAULT 'web',
  user_agent text,
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamp NOT NULL DEFAULT now(),
  revoked_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS device_tokens_user_active_idx ON device_tokens (user_id, is_active);

CREATE TABLE IF NOT EXISTS audit_logs (
  id serial PRIMARY KEY,
  actor_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  ip_address text,
  user_agent text,
  metadata_json jsonb,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs (created_at);

CREATE INDEX IF NOT EXISTS checkins_user_date_idx ON checkins (user_id, checkin_date);
CREATE INDEX IF NOT EXISTS checkins_connection_idx ON checkins (connection_id, created_at);
