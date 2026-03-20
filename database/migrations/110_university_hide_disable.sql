-- 110_university_hide_disable.sql
-- Add hide/disable flags to university
-- is_hidden: university is excluded from scrim searches and the universities listing
-- is_disabled: committee portal is blocked, member dashboard is blocked, public page is offline (410)

ALTER TABLE university
  ADD COLUMN IF NOT EXISTS is_hidden  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_disabled boolean NOT NULL DEFAULT false;
