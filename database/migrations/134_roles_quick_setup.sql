-- Migration 134: Add roles_quick_setup_dismissed flag to University
-- Tracks whether the president has dismissed the quick role setup wizard

ALTER TABLE University
  ADD COLUMN IF NOT EXISTS roles_quick_setup_dismissed BOOLEAN NOT NULL DEFAULT FALSE;
