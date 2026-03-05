-- ============================================================================
-- Migration: Add is_casual, is_active, trial_session_id to Team table
-- ============================================================================
-- is_casual: orthogonal to student/alumni (can have casual student teams, casual alumni teams)
-- is_active: soft-delete for teams replaced by trial results
-- trial_session_id: trace which trial created this team
-- ============================================================================

ALTER TABLE Team ADD COLUMN IF NOT EXISTS is_casual BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE Team ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE Team ADD COLUMN IF NOT EXISTS trial_session_id INTEGER;
DO $$ BEGIN
  ALTER TABLE Team ADD CONSTRAINT fk_team_trial
      FOREIGN KEY (trial_session_id) REFERENCES TrialSession(trial_session_id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Replace unique constraint: only enforce uniqueness among active teams
ALTER TABLE Team DROP CONSTRAINT IF EXISTS uq_team_name_per_uni_game;
CREATE UNIQUE INDEX IF NOT EXISTS uq_team_name_per_uni_game_active
    ON Team(uni_id, game_id, team_name) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_team_active ON Team(uni_id, game_id) WHERE is_active = TRUE;

COMMENT ON COLUMN Team.is_casual IS 'Whether this is a casual/non-competitive team';
COMMENT ON COLUMN Team.is_active IS 'Soft-delete: FALSE for teams replaced by trial results';
COMMENT ON COLUMN Team.trial_session_id IS 'Which trial session created this team (NULL if manually created)';
