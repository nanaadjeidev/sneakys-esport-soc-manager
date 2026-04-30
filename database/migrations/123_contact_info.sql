-- Migration 123: Add contact_info JSONB to universitypageconfig
-- Stores structured contact methods for a society (email, discord, etc.)

ALTER TABLE universitypageconfig
  ADD COLUMN IF NOT EXISTS contact_info JSONB NOT NULL DEFAULT '{}';
