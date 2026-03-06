-- Migration: Add Game Configuration Fields
-- Adds team_size, role_config, and supports_characters to Game table
-- Date: 2026-01-28

-- Add new columns to Game table
ALTER TABLE Game ADD COLUMN IF NOT EXISTS team_size INTEGER DEFAULT 5;
ALTER TABLE Game ADD COLUMN IF NOT EXISTS role_config JSONB DEFAULT '{}';
ALTER TABLE Game ADD COLUMN IF NOT EXISTS supports_characters BOOLEAN DEFAULT TRUE;

-- Update existing games with appropriate configurations

-- Valorant: 5 players, has agents
UPDATE Game SET
    team_size = 5,
    role_config = '{"Duelist": 2, "Controller": 1, "Sentinel": 1, "Initiator": 1}',
    supports_characters = TRUE
WHERE game_name = 'Valorant';

-- Splatoon 3: 4 players, has weapons
UPDATE Game SET
    team_size = 4,
    role_config = '{"Slayer": 2, "Support": 1, "Anchor": 1}',
    supports_characters = TRUE
WHERE game_name = 'Splatoon 3';

-- Overwatch 2: 5 players, has heroes (1 tank, 2 dps, 2 support)
UPDATE Game SET
    team_size = 5,
    role_config = '{"Tank": 1, "Damage": 2, "Support": 2}',
    supports_characters = TRUE
WHERE game_name = 'Overwatch 2';

-- League of Legends: 5 players, has champions
UPDATE Game SET
    team_size = 5,
    role_config = '{"Top": 1, "Jungle": 1, "Mid": 1, "ADC": 1, "Support": 1}',
    supports_characters = TRUE
WHERE game_name = 'League of Legends';

-- Rainbow Six Siege: 5 players, has operators
UPDATE Game SET
    team_size = 5,
    role_config = '{"Entry": 1, "Support": 2, "Flex": 2}',
    supports_characters = TRUE
WHERE game_name = 'Rainbow Six Siege';

-- Add comments
COMMENT ON COLUMN Game.team_size IS 'Number of players per team for this game';
COMMENT ON COLUMN Game.role_config IS 'JSON object mapping role names to required counts per team';
COMMENT ON COLUMN Game.supports_characters IS 'Whether this game has selectable characters/agents/heroes';
