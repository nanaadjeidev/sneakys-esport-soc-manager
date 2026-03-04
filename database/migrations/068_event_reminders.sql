-- 068_event_reminders.sql
-- Scheduled event reminder table + Discord event columns on TrialSession

CREATE TABLE IF NOT EXISTS event_reminder (
  reminder_id  SERIAL PRIMARY KEY,
  event_id     INTEGER NOT NULL REFERENCES universityevent(event_id) ON DELETE CASCADE,
  uni_id       INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  remind_at    TIMESTAMPTZ NOT NULL,
  offset_label VARCHAR(50),
  sent         BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at      TIMESTAMPTZ,
  created_by   INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_reminder_pending ON event_reminder(sent, remind_at) WHERE sent = FALSE;

-- Add Discord scheduled event fields to TrialSession
ALTER TABLE trialsession
  ADD COLUMN IF NOT EXISTS discord_event_id   VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_event_sync BOOLEAN NOT NULL DEFAULT FALSE;
