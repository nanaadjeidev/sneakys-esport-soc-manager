-- Add discord_preferences JSONB column to User for per-type Discord DM notification control
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS discord_preferences JSONB DEFAULT '{}';
