-- Migration 127: Platform Changelog
-- Stores versioned changelog entries posted by platform admins.
-- On publish, all active users receive an in-app notification.

CREATE TABLE IF NOT EXISTS platform_changelog (
  changelog_id  SERIAL PRIMARY KEY,
  version       VARCHAR(50)  NOT NULL,
  title         VARCHAR(200) NOT NULL,
  content       TEXT         NOT NULL,
  published_by  INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_changelog_created ON platform_changelog (created_at DESC);
