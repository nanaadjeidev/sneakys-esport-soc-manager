-- 134: Support server upgrades
--   • game.discord_role_id         — per-game ping role in the support server
--   • scrim_request.discord_announcement_message_id — ID of the board announcement message

ALTER TABLE game
  ADD COLUMN IF NOT EXISTS discord_role_id TEXT;

ALTER TABLE scrim_request
  ADD COLUMN IF NOT EXISTS discord_announcement_message_id TEXT;
