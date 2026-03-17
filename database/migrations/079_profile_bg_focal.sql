-- 079_profile_bg_focal.sql
-- Add focal point fields for profile background image.
-- Allows users to set which part of their bg image is centred on desktop/mobile.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS profile_bg_focal_x SMALLINT NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS profile_bg_focal_y SMALLINT NOT NULL DEFAULT 50;
