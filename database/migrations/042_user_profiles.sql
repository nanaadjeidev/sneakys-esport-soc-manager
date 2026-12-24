-- Add profile fields to User table
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '{}';

-- Per-game user profile (self-reported rank, role, main characters)
CREATE TABLE IF NOT EXISTS user_game_profile (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  game_id      INTEGER NOT NULL REFERENCES game(game_id) ON DELETE CASCADE,
  rank_label   VARCHAR(100),
  role_label   VARCHAR(100),
  main_character_ids JSONB DEFAULT '[]',
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_user_game_profile UNIQUE(user_id, game_id)
);

CREATE INDEX IF NOT EXISTS idx_user_game_profile_user ON user_game_profile(user_id);
