-- 115: Rename discord_channel_id to discord_category_id on scrim_match
--      (the field now stores a Discord category ID that contains all 3 scrim VCs)
ALTER TABLE scrim_match
  RENAME COLUMN discord_channel_id TO discord_category_id;
