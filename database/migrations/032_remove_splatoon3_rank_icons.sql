-- Migration: Remove Splatoon 3 rank icons (use text display with Splatoon font)
-- Splatoon 3 doesn't need rank icons - it uses text-based ranks with special styling

UPDATE GameRank
SET icon_url = NULL
WHERE game_id = (SELECT game_id FROM Game WHERE game_name = 'Splatoon 3');
