-- Migration 126: add mail_notification_channel_id to university
-- Stores the Discord channel ID where incoming society mail notifications are posted.
ALTER TABLE university
  ADD COLUMN IF NOT EXISTS mail_notification_channel_id VARCHAR(100);
