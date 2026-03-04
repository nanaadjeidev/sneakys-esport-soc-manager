-- Migration 058: Premium features — game spotlight, trial observer tokens, team Discord role sync

-- User spotlight: pin one game with a custom headline on profile
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS spotlight_game_id  INT REFERENCES Game(game_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS spotlight_headline VARCHAR(200);

-- Trial observer tokens: read-only access link for coaches / spectators
CREATE TABLE IF NOT EXISTS trial_observer_token (
  token_id   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id INT          NOT NULL REFERENCES TrialSession(trial_session_id) ON DELETE CASCADE,
  label      VARCHAR(100),
  created_by INT          REFERENCES "User"(user_id),
  created_at TIMESTAMP    NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMP,
  is_revoked BOOLEAN      NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_observer_token_session ON trial_observer_token(session_id);

-- Team Discord role sync: store the Discord role ID to sync team membership
ALTER TABLE Team
  ADD COLUMN IF NOT EXISTS discord_role_id VARCHAR(100);
