-- 111_meeting_management.sql
-- Meeting management tables for committee portal
-- Safe to re-run (IF NOT EXISTS guards throughout)

-- Recurring series descriptor
CREATE TABLE IF NOT EXISTS meeting_series (
  series_id         SERIAL PRIMARY KEY,
  uni_id            INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  title             VARCHAR(200) NOT NULL,
  recurrence        VARCHAR(20) NOT NULL DEFAULT 'once'
                      CHECK (recurrence IN ('once','weekly','biweekly','triweekly')),
  day_of_week       SMALLINT,           -- 0=Sun..6=Sat, populated from first meeting
  time_of_day       TIME,               -- populated from first meeting
  voice_channel_id  VARCHAR(30),        -- Discord voice channel ID
  notify_channel_id VARCHAR(30),        -- Discord text channel for posting notes
  created_by        INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_archived       BOOLEAN NOT NULL DEFAULT FALSE
);

-- Individual meeting instances
CREATE TABLE IF NOT EXISTS meeting (
  meeting_id        SERIAL PRIMARY KEY,
  series_id         INTEGER REFERENCES meeting_series(series_id) ON DELETE SET NULL,
  uni_id            INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  title             VARCHAR(200) NOT NULL,
  scheduled_at      TIMESTAMPTZ NOT NULL,
  ended_at          TIMESTAMPTZ,
  status            VARCHAR(20) NOT NULL DEFAULT 'upcoming'
                      CHECK (status IN ('upcoming','in_progress','completed','cancelled')),
  voice_channel_id  VARCHAR(30),
  notify_channel_id VARCHAR(30),
  notes             TEXT,               -- markdown meeting notes
  notes_posted      BOOLEAN NOT NULL DEFAULT FALSE,
  created_by        INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meeting_uni_status
  ON meeting(uni_id, status, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_meeting_series
  ON meeting(series_id) WHERE series_id IS NOT NULL;

-- Invitees + attendance tracking
CREATE TABLE IF NOT EXISTS meeting_invitee (
  invitee_id  SERIAL PRIMARY KEY,
  meeting_id  INTEGER NOT NULL REFERENCES meeting(meeting_id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  attendance  VARCHAR(20) NOT NULL DEFAULT 'pending'
                CHECK (attendance IN ('pending','present','apology','absent')),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (meeting_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_meeting_invitee_user
  ON meeting_invitee(user_id);

-- Scheduled reminders per meeting
CREATE TABLE IF NOT EXISTS meeting_reminder (
  reminder_id  SERIAL PRIMARY KEY,
  meeting_id   INTEGER NOT NULL REFERENCES meeting(meeting_id) ON DELETE CASCADE,
  uni_id       INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  remind_at    TIMESTAMPTZ NOT NULL,
  offset_label VARCHAR(50),            -- e.g. '1 hour before'
  sent         BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Partial index so cron only scans unsent rows
CREATE INDEX IF NOT EXISTS idx_meeting_reminder_due
  ON meeting_reminder(sent, remind_at) WHERE sent = FALSE;
