-- Migration 064: custom team categories per university with per-category rank
CREATE TABLE IF NOT EXISTS team_category (
  category_id   SERIAL PRIMARY KEY,
  uni_id        INT NOT NULL REFERENCES University(uni_id) ON DELETE CASCADE,
  name          VARCHAR(100) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_team_category_name UNIQUE (uni_id, name)
);

ALTER TABLE team
  ADD COLUMN IF NOT EXISTS category_id   INT REFERENCES team_category(category_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS category_rank INT;
