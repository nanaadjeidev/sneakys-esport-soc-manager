-- Migration 139: Team pending invites + ensure discord_role_id on team
--
-- Adds:
--   team_pending_invite  — stores Discord usernames pre-invited to a team;
--                          rows are consumed on login, same pattern as
--                          pending_committee_member.
--   discord_role_id      — already added via earlier migration (safe guard).

-- Ensure discord_role_id exists on team (idempotent)
ALTER TABLE team
  ADD COLUMN IF NOT EXISTS discord_role_id VARCHAR(30);

-- Pending team invite table
CREATE TABLE IF NOT EXISTS team_pending_invite (
  id            SERIAL PRIMARY KEY,
  team_id       INTEGER NOT NULL REFERENCES team(team_id) ON DELETE CASCADE,
  discord_username VARCHAR(100) NOT NULL,
  invited_by    INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  invited_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (team_id, discord_username)
);

COMMENT ON TABLE team_pending_invite IS
  'Discord usernames pre-invited to a team. Consumed automatically on sign-up/login.';
