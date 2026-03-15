-- Migration: Add player_role to TeamUser table
-- This allows assigning positions/roles to players (e.g., Tank, DPS, Support, etc.)

ALTER TABLE teamuser ADD COLUMN IF NOT EXISTS player_role VARCHAR(50);

COMMENT ON COLUMN teamuser.player_role IS 'Optional role/position for this player on the team (e.g., Tank, DPS, Support, Mid, Jungle, etc.)';
