-- 117: Add best_of, confirm_mode, create_discord_channels to scrim_match
-- These columns exist on scrim_request (template) but were missing from scrim_match (actual match).

ALTER TABLE scrim_match
  ADD COLUMN IF NOT EXISTS best_of               INTEGER        DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS confirm_mode          VARCHAR(20)    NOT NULL DEFAULT 'at_end',
  ADD COLUMN IF NOT EXISTS create_discord_channels BOOLEAN      NOT NULL DEFAULT TRUE;
