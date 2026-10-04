-- Allow committee members to add Discord server members to trials without a platform account.
-- Manual signups may have only a Discord identity, so email becomes optional.

ALTER TABLE TrialSignup ADD COLUMN IF NOT EXISTS discord_user_id VARCHAR(32);

ALTER TABLE TrialSignup ALTER COLUMN player_email DROP NOT NULL;

ALTER TABLE TrialSignup DROP CONSTRAINT IF EXISTS chk_signup_email;
ALTER TABLE TrialSignup ADD CONSTRAINT chk_signup_email
  CHECK (player_email IS NULL OR player_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

ALTER TABLE TrialSignup DROP CONSTRAINT IF EXISTS chk_signup_contact;
ALTER TABLE TrialSignup ADD CONSTRAINT chk_signup_contact
  CHECK (player_email IS NOT NULL OR discord_user_id IS NOT NULL OR discord_username IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS uq_signup_discord_user_per_trial
  ON TrialSignup(trial_session_id, discord_user_id)
  WHERE discord_user_id IS NOT NULL;
