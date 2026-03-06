-- Add icon_main_url column to GameCharacter table for Splatoon weapons
-- This allows weapons to have a different icon when selected as main

ALTER TABLE GameCharacter
ADD COLUMN IF NOT EXISTS icon_main_url VARCHAR(500);

COMMENT ON COLUMN GameCharacter.icon_main_url IS 'Alternative icon URL shown when this character is selected as main (primarily for Splatoon weapons)';
