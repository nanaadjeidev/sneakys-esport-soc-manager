-- Migration 171: Server-side demo trial sessions
-- Adds three columns to TrialSession to support configurable multi-user demo sessions.
-- Demo sessions share all infrastructure with real trials but store synthetic players
-- and auto-expire after 24 hours.

ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS demo_expires_at TIMESTAMPTZ;
ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS demo_players JSONB;

CREATE INDEX IF NOT EXISTS idx_trial_session_is_demo ON TrialSession (is_demo, uni_id);
