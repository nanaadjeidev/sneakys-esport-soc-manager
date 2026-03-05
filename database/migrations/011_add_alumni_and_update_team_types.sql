-- ============================================================================
-- Migration: Add is_alumni to User and update Team types to Alumni/Student
-- ============================================================================
-- This migration:
-- - Adds is_alumni boolean field to User table
-- - Updates Team.team_type to use 'student' or 'alumni' only
-- - Sets default team_type to 'student' for existing teams
-- ============================================================================

-- Add is_alumni column to User table if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'User' AND column_name = 'is_alumni'
  ) THEN
    ALTER TABLE "User" ADD COLUMN is_alumni BOOLEAN DEFAULT FALSE NOT NULL;
  END IF;
END $$;

-- Add comment
COMMENT ON COLUMN "User".is_alumni IS 'Whether the user is an alumni (graduated student)';

-- Create index for alumni lookups if it doesn't exist
CREATE INDEX IF NOT EXISTS idx_user_is_alumni ON "User"(is_alumni);

-- Drop ALL existing check constraints on team_type
ALTER TABLE Team DROP CONSTRAINT IF EXISTS team_team_type_check;
ALTER TABLE Team DROP CONSTRAINT IF EXISTS chk_team_type;

-- Update existing team_type values to 'student'
-- (Will be recalculated based on members later if needed)
UPDATE Team
SET team_type = 'student'
WHERE team_type IN ('trial', 'main', 'academy', 'casual', 'other');

-- Add new check constraint for team_type
DO $$ BEGIN
  ALTER TABLE Team ADD CONSTRAINT team_team_type_check
    CHECK (team_type IN ('student', 'alumni'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Update comment
COMMENT ON COLUMN Team.team_type IS 'Team type: student (all students) or alumni (contains at least one alumni member)';
