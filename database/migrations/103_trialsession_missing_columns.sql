-- Migration 083: Add missing columns to TrialSession
-- metric_weight: weighting for metric scores in TrueSkill seeding (0-100)
-- current_round: tracks the current round number for the live trial organiser

ALTER TABLE TrialSession
  ADD COLUMN IF NOT EXISTS metric_weight INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS current_round INTEGER DEFAULT 1;

COMMENT ON COLUMN TrialSession.metric_weight IS 'Weight (0-100) given to custom metric scores when computing TrueSkill seeding';
COMMENT ON COLUMN TrialSession.current_round IS 'Current round number for an in-progress trial organiser';
