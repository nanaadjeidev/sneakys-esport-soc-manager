-- Migration 073: Add lobby_mode flag to TrialSession
-- Lobby mode: each operator manages a whole lobby instead of a per-team claim

ALTER TABLE TrialSession
  ADD COLUMN IF NOT EXISTS lobby_mode BOOLEAN NOT NULL DEFAULT FALSE;
