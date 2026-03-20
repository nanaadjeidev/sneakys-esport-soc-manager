-- Migration 113: Platform support server configuration and membership tracking

-- Platform-wide config table (one row, upserted by key)
CREATE TABLE IF NOT EXISTS platform_config (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Support server membership tracking (populated by the Discord bot)
CREATE TABLE IF NOT EXISTS support_server_member (
  discord_id TEXT PRIMARY KEY,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Per-university role ID in the support server
ALTER TABLE university
  ADD COLUMN IF NOT EXISTS support_server_role_id TEXT;
