-- ============================================================================
-- Migration: Add captain_id and team_rating to Team table
-- ============================================================================

ALTER TABLE Team ADD COLUMN IF NOT EXISTS captain_id INTEGER;
ALTER TABLE Team ADD COLUMN IF NOT EXISTS team_rating VARCHAR(10);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_team_captain') THEN
    ALTER TABLE Team ADD CONSTRAINT fk_team_captain
      FOREIGN KEY (captain_id) REFERENCES "User"(user_id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_team_captain_id ON Team(captain_id);

COMMENT ON COLUMN Team.captain_id IS 'User ID of the team captain (optional)';
COMMENT ON COLUMN Team.team_rating IS 'Team rating/tier - flexible format: "A", "B", "1", "2", etc. (optional)';
