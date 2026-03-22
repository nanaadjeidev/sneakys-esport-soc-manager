-- Migration 104: Create TrialLobbyState and trial_match_history tables
--
-- These tables were introduced during the committee monolith split (bdf6c5a)
-- but migrations were never written. The original monolith stored this data
-- inside TrialSession.lobby_state JSONB.

-- TrialLobbyState: stores current lobby positions, round, and metric data
-- for the live trial organiser. One row per trial session (upserted).
CREATE TABLE IF NOT EXISTS TrialLobbyState (
  trial_session_id  INTEGER PRIMARY KEY REFERENCES TrialSession(trial_session_id) ON DELETE CASCADE,
  lobbies           JSONB    NOT NULL DEFAULT '[]',
  current_round     INTEGER  NOT NULL DEFAULT 1,
  editable_final_teams JSONB DEFAULT '[]',
  metric_scores     JSONB    DEFAULT '{}',
  metrics_config    JSONB    DEFAULT '[]',
  metric_weight     INTEGER  DEFAULT 0,
  round_notes       JSONB    DEFAULT '{}',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- trial_match_history: simplified per-match result records written after each round
CREATE TABLE IF NOT EXISTS trial_match_history (
  id                SERIAL PRIMARY KEY,
  trial_session_id  INTEGER NOT NULL REFERENCES TrialSession(trial_session_id) ON DELETE CASCADE,
  round_number      INTEGER NOT NULL,
  team_a_ids        INTEGER[],
  team_b_ids        INTEGER[],
  winner_team       VARCHAR(10),
  lobby_index       INTEGER,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_trial_match_history_session
  ON trial_match_history(trial_session_id);
