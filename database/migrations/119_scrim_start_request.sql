-- 119: Add start-request handshake columns to scrim_match
-- Channels are now only created after both captains mutually confirm "start".

ALTER TABLE scrim_match
  ADD COLUMN IF NOT EXISTS start_requested_at      TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS start_request_expires_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS start_requested_by       INTEGER     REFERENCES "User"(user_id) ON DELETE SET NULL;

-- Backfill notification_preferences with the new scrim_start_request key
UPDATE "User"
SET notification_preferences = COALESCE(notification_preferences, '{}'::jsonb) ||
  '{"scrim_start_request": true}'::jsonb
WHERE notification_preferences IS NOT NULL;
