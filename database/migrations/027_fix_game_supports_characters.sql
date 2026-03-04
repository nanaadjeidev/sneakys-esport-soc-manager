-- Migration: Fix supports_characters for games without unique characters
-- CS2 and Rocket League don't have selectable characters/agents

UPDATE Game SET supports_characters = FALSE WHERE game_name = 'Counter-Strike 2';
UPDATE Game SET supports_characters = FALSE WHERE game_name = 'Rocket League';

-- Also set team sizes if not already set
UPDATE Game SET team_size = 5 WHERE game_name = 'Counter-Strike 2' AND team_size IS NULL;
UPDATE Game SET team_size = 3 WHERE game_name = 'Rocket League' AND team_size IS NULL;
