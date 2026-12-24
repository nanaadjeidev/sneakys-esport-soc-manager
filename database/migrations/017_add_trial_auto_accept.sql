-- Add auto_accept option to trials
-- When enabled, all signups are automatically accepted instead of pending review

ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS auto_accept BOOLEAN DEFAULT false;

COMMENT ON COLUMN TrialSession.auto_accept IS 'If true, signups are automatically accepted. If false, signups require manual approval.';
