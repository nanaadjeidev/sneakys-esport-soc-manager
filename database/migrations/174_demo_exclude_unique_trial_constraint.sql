-- Migration 174: Exclude demo sessions from the one-active-trial-per-game constraint.
-- The original index was created before demo sessions existed. Demo trials must be
-- allowed to co-exist with a live real trial for the same game.

DROP INDEX IF EXISTS idx_one_active_trial_per_game;

CREATE UNIQUE INDEX idx_one_active_trial_per_game
  ON TrialSession (uni_id, game_id)
  WHERE status != 'closed'
    AND (is_demo IS NULL OR is_demo = FALSE);
