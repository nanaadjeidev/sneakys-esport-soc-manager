-- Migration 043: Extended profile customisation fields
-- Adds: real_name, show_real_name, graduation_year, course, banner_color, preferred_playstyle

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS real_name          TEXT,
  ADD COLUMN IF NOT EXISTS show_real_name     BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS graduation_year    SMALLINT,
  ADD COLUMN IF NOT EXISTS course             TEXT,
  ADD COLUMN IF NOT EXISTS banner_color       VARCHAR(50),
  ADD COLUMN IF NOT EXISTS preferred_playstyle VARCHAR(30);
