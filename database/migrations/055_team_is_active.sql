-- Migration 055: Add is_active flag to team table
ALTER TABLE team ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS idx_team_is_active ON team(is_active);
