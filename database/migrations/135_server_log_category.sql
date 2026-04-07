-- Migration 135: add category column to server_log for structured filtering
-- Categories: discord, http, trial, team, auth, welfare, system, scrim

ALTER TABLE server_log
  ADD COLUMN IF NOT EXISTS category VARCHAR(32);

CREATE INDEX IF NOT EXISTS idx_server_log_category ON server_log (category);
