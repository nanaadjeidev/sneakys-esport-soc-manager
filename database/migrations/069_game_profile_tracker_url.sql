-- Add tracker_url to user_game_profile for proof-of-rank links (tracker.gg etc.)
ALTER TABLE user_game_profile
  ADD COLUMN IF NOT EXISTS tracker_url TEXT;
