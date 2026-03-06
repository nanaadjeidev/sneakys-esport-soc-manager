-- Migration 034: Add per-role TrueSkill ratings and upgrade rating scale to 1-100
-- Stores Bayesian mu/sigma per role as JSONB
-- Shape: {"RoleName": {"mu": 50.0, "sigma": 16.67, "matchesInRole": 0}}

-- 1. Add role_ratings JSONB column
ALTER TABLE TrialSignup ADD COLUMN IF NOT EXISTS role_ratings JSONB DEFAULT NULL;

-- 2. Widen rating column from NUMERIC(3,1) to NUMERIC(4,1) for the 1-100 scale
ALTER TABLE TrialSignup ALTER COLUMN rating TYPE NUMERIC(4,1);

-- 3. Drop old constraint BEFORE scaling data (old constraint was 0-10)
ALTER TABLE TrialSignup DROP CONSTRAINT IF EXISTS chk_signup_rating;

-- 4. Scale existing ratings from 0-10 to 0-100
UPDATE TrialSignup SET rating = rating * 10 WHERE rating IS NOT NULL AND rating <= 10;

-- 5. Add new constraint for the 0-100 range
DO $$ BEGIN
  ALTER TABLE TrialSignup ADD CONSTRAINT chk_signup_rating
    CHECK (rating IS NULL OR (rating >= 0 AND rating <= 100));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
