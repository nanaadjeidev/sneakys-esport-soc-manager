-- Migration 082: Add initial_seeding to TrialSignup
--
-- Problem: TrialSignup.rating is overwritten with TrueSkill scores (0-100) during
-- an active trial. This means the committee's original 1-10 seeding is lost once
-- the first round completes. The pre-trial page needs to display the seeding, not
-- the live TrueSkill rating.
--
-- Solution: Add initial_seeding to permanently store the committee's 1-10 seeding.
-- The rating column continues to be updated by TrueSkill; initial_seeding is set
-- once (by committee) and never overwritten by the trial engine.

ALTER TABLE TrialSignup ADD COLUMN IF NOT EXISTS initial_seeding NUMERIC(3,1);

DO $$ BEGIN
  ALTER TABLE TrialSignup ADD CONSTRAINT chk_signup_initial_seeding
    CHECK (initial_seeding IS NULL OR (initial_seeding >= 1 AND initial_seeding <= 10));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Backfill from rating for signups that have not gone through TrueSkill yet
-- (role_ratings IS NULL means no rounds have been processed; rating <= 10 means
-- it is still the original 1-10 seeding, not a 0-100 TrueSkill value)
UPDATE TrialSignup
SET initial_seeding = rating
WHERE initial_seeding IS NULL
  AND rating IS NOT NULL
  AND rating >= 1
  AND rating <= 10
  AND role_ratings IS NULL;

COMMENT ON COLUMN TrialSignup.initial_seeding IS
  'Committee-assigned 1-10 seeding set before the trial starts. Never overwritten by TrueSkill calculations.';
