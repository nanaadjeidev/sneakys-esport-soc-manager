-- Migration 159: Add per-role Discord sync direction flags to committeerole
-- discord_sync_add: grant site role when Discord role is added (default on)
-- discord_sync_remove: revoke site role when Discord role is removed (default on)
-- President role is always excluded from Discord sync regardless of these flags.

ALTER TABLE committeerole
  ADD COLUMN IF NOT EXISTS discord_sync_add    BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS discord_sync_remove BOOLEAN NOT NULL DEFAULT TRUE;
