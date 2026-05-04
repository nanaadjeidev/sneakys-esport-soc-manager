-- Add discord_guild_id to welfare_ticket so thread links point to the correct server
-- The welfare forum can be in either the main guild or the committee guild.
ALTER TABLE welfare_ticket
  ADD COLUMN IF NOT EXISTS discord_guild_id TEXT;
