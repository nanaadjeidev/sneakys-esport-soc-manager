-- Migration 140: Per-game Discord servers for societies
--
-- Societies often run separate Discord servers for each game (e.g. a
-- dedicated Valorant server, a CS2 server, etc.).  This migration adds:
--
--   uni_game_discord_server  — one row per (uni, game) pair; stores the
--                              guild that serves as that game's Discord hub.
--
--   team.scrim_channel_id    — a text channel in the game's Discord server
--                              used as a scrim-request / scrim-board channel.
--
--   team.discord_role_guild_id — the guild that discord_role_id was pulled
--                                from (NULL = main server, for backward compat).

-- ── Game Discord Server table ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS uni_game_discord_server (
  id           SERIAL PRIMARY KEY,
  uni_id       INTEGER      NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  game_id      INTEGER      NOT NULL REFERENCES game(game_id)      ON DELETE CASCADE,
  guild_id     VARCHAR(30)  NOT NULL,
  guild_name   VARCHAR(200),
  guild_icon   VARCHAR(100),
  linked_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
  linked_by    INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  UNIQUE (uni_id, game_id)
);

COMMENT ON TABLE uni_game_discord_server IS
  'Per-game Discord servers linked by a society. One server per (university, game) pair.';

-- ── Team additions ─────────────────────────────────────────────────────────
ALTER TABLE team
  ADD COLUMN IF NOT EXISTS scrim_channel_id      VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_role_guild_id VARCHAR(30);

COMMENT ON COLUMN team.scrim_channel_id IS
  'Discord channel ID in the game server used for scrim requests / scrim board.';

COMMENT ON COLUMN team.discord_role_guild_id IS
  'Which guild the discord_role_id was pulled from. NULL means the main linked server.';
