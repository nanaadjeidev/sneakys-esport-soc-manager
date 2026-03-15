-- Migration 073: Add profile_bg_full_page toggle to User
-- Allows premium users to extend their background image to cover the entire page (including banner)

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS profile_bg_full_page BOOLEAN NOT NULL DEFAULT FALSE;
