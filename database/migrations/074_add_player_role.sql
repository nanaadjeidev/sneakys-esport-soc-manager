-- Migration 074: Add player_role to teamuser
-- Allows assigning positions/roles to players (e.g. Tank, DPS, Support)
-- (previously only in unnumbered add_player_role.sql — not picked up by runner)

ALTER TABLE teamuser ADD COLUMN IF NOT EXISTS player_role VARCHAR(50);
