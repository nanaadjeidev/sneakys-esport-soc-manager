-- Migration 057: Premium System
-- Adds premium flags to User and University tables

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS is_premium        BOOLEAN     NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS premium_since     TIMESTAMP,
  ADD COLUMN IF NOT EXISTS banner_image_url  VARCHAR(500),
  ADD COLUMN IF NOT EXISTS profile_bg_url    VARCHAR(500),
  ADD COLUMN IF NOT EXISTS accent_color      VARCHAR(50);

ALTER TABLE University
  ADD COLUMN IF NOT EXISTS is_premium       BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS premium_since    TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_university_premium ON University(is_premium DESC, uni_name ASC);
CREATE INDEX IF NOT EXISTS idx_user_premium ON "User"(is_premium);
