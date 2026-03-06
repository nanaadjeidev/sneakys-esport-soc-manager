-- Migration 072: Add character_role_mappings to TrialSession
-- Allows per-session override of character-to-role mappings independent of the template

ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS character_role_mappings JSONB;

COMMENT ON COLUMN TrialSession.character_role_mappings IS 'Per-session character-to-role mappings; overrides template mappings when set';
