-- 118: Per-game result tracking for scrim/exhibition matches
-- Used by confirm_mode='per_game' and overall score calculation.

CREATE TABLE IF NOT EXISTS scrim_game (
  game_id          SERIAL PRIMARY KEY,
  match_id         INTEGER      NOT NULL REFERENCES scrim_match(match_id) ON DELETE CASCADE,
  game_number      INTEGER      NOT NULL,
  winner_team_id   INTEGER      REFERENCES team(team_id) ON DELETE SET NULL,
  status           VARCHAR(20)  NOT NULL DEFAULT 'pending',
  submitted_by     INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  submitted_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  confirmed_by     INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  confirmed_at     TIMESTAMPTZ,
  notes            TEXT,
  UNIQUE (match_id, game_number)
);

CREATE INDEX IF NOT EXISTS idx_scrim_game_match_id ON scrim_game(match_id);
