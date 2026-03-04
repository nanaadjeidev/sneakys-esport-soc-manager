-- Add Discord integration columns to University table
ALTER TABLE University
  ADD COLUMN IF NOT EXISTS discord_guild_id VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_default_category_id VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_staging_voice_id VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_announcements_channel_id VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_linked_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS discord_linked_by INTEGER REFERENCES "User"(user_id);

CREATE INDEX IF NOT EXISTS idx_university_discord_guild ON University(discord_guild_id)
  WHERE discord_guild_id IS NOT NULL;

-- Add per-trial Discord overrides to TrialSession table
ALTER TABLE TrialSession
  ADD COLUMN IF NOT EXISTS discord_category_id VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_staging_voice_id VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_announcements_channel_id VARCHAR(30);
