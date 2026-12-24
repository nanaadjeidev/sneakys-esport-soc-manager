-- Allow trials to use channels from a game Discord server instead of the main server.
-- TrialSession stores the guild that was selected at trial-start time.
-- University stores the default guild for the "Default Trial Channels" preset.

ALTER TABLE TrialSession
  ADD COLUMN IF NOT EXISTS discord_guild_id VARCHAR(30);

ALTER TABLE University
  ADD COLUMN IF NOT EXISTS discord_default_guild_id VARCHAR(30);
