-- 066_notifications.sql
-- In-app notification table + event notification preference keys

CREATE TABLE IF NOT EXISTS notification (
  notification_id   SERIAL PRIMARY KEY,
  user_id           INTEGER NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  uni_id            INTEGER REFERENCES university(uni_id) ON DELETE CASCADE,
  notification_type VARCHAR(60) NOT NULL,
  title             VARCHAR(200) NOT NULL,
  body              TEXT NOT NULL,
  link_url          VARCHAR(500),
  is_read           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_user ON notification(user_id, is_read, created_at DESC);

-- Extend existing notification_preferences with event keys
UPDATE "User"
SET notification_preferences = COALESCE(notification_preferences, '{}'::jsonb) ||
  '{"event_rsvp_update": true, "event_reminder": true}'::jsonb;
