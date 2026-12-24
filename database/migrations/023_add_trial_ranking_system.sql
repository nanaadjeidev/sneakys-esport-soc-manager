-- Migration: Add Trial Ranking System
-- Adds pre-trial ranking, custom role config per trial, and 1-10 decimal rating scale
-- Date: 2026-01-28

-- ============================================================================
-- 1. Add pre_trial_rank to TrialSignup for manual ordering
-- ============================================================================

ALTER TABLE TrialSignup ADD COLUMN IF NOT EXISTS pre_trial_rank INTEGER;

COMMENT ON COLUMN TrialSignup.pre_trial_rank IS 'Manual ranking set during pre-trial phase (lower number = higher priority)';

-- ============================================================================
-- 2. Add custom_role_config to TrialSession for per-trial role customization
-- ============================================================================

ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS custom_role_config JSONB;

COMMENT ON COLUMN TrialSession.custom_role_config IS 'Per-trial role configuration overriding game default. Format: {"RoleName": count}';

-- ============================================================================
-- 3. Change rating from 1-5 integer to 1-10 decimal (NUMERIC)
-- ============================================================================

-- Drop the existing constraint first (if it exists)
ALTER TABLE TrialSignup DROP CONSTRAINT IF EXISTS chk_signup_rating;

-- Change column type to NUMERIC(3,1) to support decimals like 7.5
ALTER TABLE TrialSignup ALTER COLUMN rating TYPE NUMERIC(3,1) USING rating::NUMERIC(3,1);

-- Null out any ratings outside the new 1-10 range (e.g. legacy 0 defaults)
UPDATE TrialSignup SET rating = NULL WHERE rating IS NOT NULL AND (rating < 1 OR rating > 10);

-- Add new constraint for 1-10 range
DO $$ BEGIN
  ALTER TABLE TrialSignup ADD CONSTRAINT chk_signup_rating
    CHECK (rating IS NULL OR (rating >= 1 AND rating <= 10));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- 4. Add index for efficient sorting by pre_trial_rank
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_signup_pre_trial_rank ON TrialSignup(trial_session_id, pre_trial_rank)
  WHERE pre_trial_rank IS NOT NULL;
