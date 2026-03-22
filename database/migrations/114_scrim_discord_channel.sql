-- 114: Add discord_channel_id to scrim_match for support server scrim channels
ALTER TABLE scrim_match
  ADD COLUMN IF NOT EXISTS discord_channel_id VARCHAR(25);
