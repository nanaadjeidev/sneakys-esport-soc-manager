-- Migration 059: Add focal point fields for banner images
-- universitypageconfig: page-level hero image focal point
ALTER TABLE universitypageconfig
  ADD COLUMN IF NOT EXISTS hero_focal_x SMALLINT NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS hero_focal_y SMALLINT NOT NULL DEFAULT 50;

-- User: profile banner image focal point (premium feature)
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS banner_focal_x SMALLINT NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS banner_focal_y SMALLINT NOT NULL DEFAULT 50;
