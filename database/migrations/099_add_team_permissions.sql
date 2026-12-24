-- Migration: Add Team-Specific Permissions
-- Created: 2026-01-07

-- Add team_id column to rolepermission for team-specific permissions
ALTER TABLE rolepermission ADD COLUMN IF NOT EXISTS team_id INTEGER REFERENCES team(team_id) ON DELETE CASCADE;

-- Drop the old unique constraint and create a new one that includes team_id
ALTER TABLE rolepermission DROP CONSTRAINT IF EXISTS uq_role_permission;
DO $$ BEGIN
  ALTER TABLE rolepermission ADD CONSTRAINT uq_role_permission UNIQUE(role_id, permission_type, game_id, team_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Add index for team-specific permissions
CREATE INDEX IF NOT EXISTS idx_rolepermission_team ON rolepermission(team_id) WHERE team_id IS NOT NULL;

-- Update EditPermissionsModal available permissions list to include team-specific ones
-- New permission types:
-- - 'assign_team_captain' - can assign team captain for specific teams
-- - 'edit_team_name' - can edit team name for specific teams
-- - 'manage_team_roster' - can add/remove players from specific teams
-- - 'delete_team' - can delete specific teams

COMMENT ON COLUMN rolepermission.team_id IS 'For team-specific permissions. NULL means applies to all teams (or not team-related)';
