-- Migration 063: add logo_url and description to team table
ALTER TABLE team
  ADD COLUMN IF NOT EXISTS logo_url    TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT;
