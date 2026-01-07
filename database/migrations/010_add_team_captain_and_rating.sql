-- ============================================================================
-- Migration: Add captain_id and team_rating to Team table
-- ============================================================================
-- This migration adds:
-- - captain_id: Foreign key to User table for team captain
-- - team_rating: Flexible rating field (e.g., "A", "B", "1", "2", etc.)
-- ============================================================================

-- Add captain_id column with foreign key constraint
ALTER TABLE Team
ADD COLUMN captain_id INTEGER,
ADD CONSTRAINT fk_team_captain
    FOREIGN KEY (captain_id)
    REFERENCES "User"(user_id)
    ON DELETE SET NULL;  -- If captain is deleted, set to null

-- Add team_rating column (optional, flexible format)
ALTER TABLE Team
ADD COLUMN team_rating VARCHAR(10);

-- Create index for captain lookups
CREATE INDEX idx_team_captain_id ON Team(captain_id);

-- Add comments
COMMENT ON COLUMN Team.captain_id IS 'User ID of the team captain (optional)';
COMMENT ON COLUMN Team.team_rating IS 'Team rating/tier - flexible format: "A", "B", "1", "2", etc. (optional)';
