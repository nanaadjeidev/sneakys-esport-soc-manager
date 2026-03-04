-- Migration 065: add optional game_id to team_category
-- Allows per-game categories (e.g. "NSE" scoped to LoL) AND
-- university-wide categories (game_id IS NULL)

-- Drop the existing global unique constraint
ALTER TABLE team_category
  DROP CONSTRAINT IF EXISTS team_category_uni_id_name_key;

-- Add optional game_id
ALTER TABLE team_category
  ADD COLUMN IF NOT EXISTS game_id INT REFERENCES game(game_id) ON DELETE CASCADE;

-- Partial unique indexes: same name can't appear twice within the same scope
CREATE UNIQUE INDEX IF NOT EXISTS uq_team_cat_global
  ON team_category (uni_id, name)
  WHERE game_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_team_cat_game
  ON team_category (uni_id, game_id, name)
  WHERE game_id IS NOT NULL;
