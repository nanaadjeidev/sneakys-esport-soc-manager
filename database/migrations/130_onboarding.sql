-- Migration 130: President Discord auto-assign + setup walkthrough tracking
ALTER TABLE University
  ADD COLUMN IF NOT EXISTS president_discord_id VARCHAR(50) NULL,
  ADD COLUMN IF NOT EXISTS setup_walkthrough_completed BOOLEAN NOT NULL DEFAULT FALSE;
