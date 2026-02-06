-- Migration: Add lobby_count to TrialSession
-- Allows configuring the number of lobbies before starting a trial
-- Date: 2026-02-06

-- Add lobby_count column with default of 3
ALTER TABLE TrialSession ADD COLUMN lobby_count INTEGER DEFAULT 3;

-- Add constraint to ensure reasonable lobby count (1-8)
ALTER TABLE TrialSession ADD CONSTRAINT chk_lobby_count
    CHECK (lobby_count IS NULL OR (lobby_count >= 1 AND lobby_count <= 8));

COMMENT ON COLUMN TrialSession.lobby_count IS 'Number of lobbies for this trial session (1-8)';
