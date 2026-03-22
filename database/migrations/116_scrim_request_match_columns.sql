-- Add best_of, confirm_mode, create_discord_channels to scrim_request
-- (these already exist on scrim_match; scrim_request acts as the template when posting to the board)

ALTER TABLE scrim_request
  ADD COLUMN IF NOT EXISTS best_of INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS confirm_mode VARCHAR DEFAULT 'at_end',
  ADD COLUMN IF NOT EXISTS create_discord_channels BOOLEAN DEFAULT TRUE;
