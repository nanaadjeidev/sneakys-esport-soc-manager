-- Migration 060: Add no-show tracking to trial signups and committee_position notification preference

-- No-show flag on trial signups
ALTER TABLE TrialSignup
  ADD COLUMN IF NOT EXISTS no_show          BOOLEAN   NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS no_show_marked_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS no_show_marked_by INT       REFERENCES "User"(user_id);

-- Index for filtering no-shows out of recommendations
CREATE INDEX IF NOT EXISTS idx_signup_no_show ON TrialSignup(no_show) WHERE no_show = TRUE;

-- Add committee_position notification preference for existing users
UPDATE "User"
SET notification_preferences = notification_preferences ||
  '{"committee_position": true}'::jsonb
WHERE notification_preferences IS NOT NULL;
