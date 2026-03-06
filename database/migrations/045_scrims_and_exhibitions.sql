-- Migration 045: Scrims and Exhibition Matches
-- Creates tables for practice matches (scrims) and formal exhibition matches between university teams

-- Board posts: open requests seeking opponents
CREATE TABLE IF NOT EXISTS scrim_request (
  request_id   SERIAL PRIMARY KEY,
  team_id      INTEGER NOT NULL REFERENCES team(team_id) ON DELETE CASCADE,
  uni_id       INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  game_id      INTEGER NOT NULL REFERENCES game(game_id),
  match_type   VARCHAR(20) NOT NULL CHECK (match_type IN ('scrim','exhibition')),
  message      TEXT,
  scheduled_at TIMESTAMP,
  status       VARCHAR(20) NOT NULL DEFAULT 'open'
               CHECK (status IN ('open','accepted','cancelled')),
  created_by   INTEGER NOT NULL REFERENCES "User"(user_id),
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Actual matches: from board acceptance OR direct invite
CREATE TABLE IF NOT EXISTS scrim_match (
  match_id            SERIAL PRIMARY KEY,
  challenger_team_id  INTEGER NOT NULL REFERENCES team(team_id) ON DELETE CASCADE,
  challenged_team_id  INTEGER NOT NULL REFERENCES team(team_id) ON DELETE CASCADE,
  game_id             INTEGER NOT NULL REFERENCES game(game_id),
  match_type          VARCHAR(20) NOT NULL CHECK (match_type IN ('scrim','exhibition')),
  scheduled_at        TIMESTAMP,
  status              VARCHAR(20) NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','accepted','declined','completed','cancelled')),
  notes               TEXT,
  request_id          INTEGER REFERENCES scrim_request(request_id) ON DELETE SET NULL,
  created_by          INTEGER NOT NULL REFERENCES "User"(user_id),
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Results for completed matches
CREATE TABLE IF NOT EXISTS scrim_result (
  result_id      SERIAL PRIMARY KEY,
  match_id       INTEGER NOT NULL REFERENCES scrim_match(match_id) ON DELETE CASCADE,
  winner_team_id INTEGER REFERENCES team(team_id) ON DELETE SET NULL,
  score          VARCHAR(50),
  notes          TEXT,
  recorded_by    INTEGER NOT NULL REFERENCES "User"(user_id),
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scrim_request_game    ON scrim_request(game_id);
CREATE INDEX IF NOT EXISTS idx_scrim_request_status  ON scrim_request(status);
CREATE INDEX IF NOT EXISTS idx_scrim_match_challenger ON scrim_match(challenger_team_id);
CREATE INDEX IF NOT EXISTS idx_scrim_match_challenged ON scrim_match(challenged_team_id);
CREATE INDEX IF NOT EXISTS idx_scrim_result_match    ON scrim_result(match_id);
