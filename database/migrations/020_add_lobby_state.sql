-- Migration: Add lobby_state column to TrialSession table
-- Purpose: Store lobby assignments and match state during active trials for persistence

ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS lobby_state JSONB DEFAULT NULL;

COMMENT ON COLUMN TrialSession.lobby_state IS
  'Stores lobby assignments and match state during active trials. Includes lobbies array, current round, and metadata for persistence across page refreshes.';

-- Add index for performance when querying active trials with lobby state
CREATE INDEX IF NOT EXISTS idx_trial_lobby_state ON TrialSession(trial_session_id)
  WHERE lobby_state IS NOT NULL AND status = 'in_progress';
