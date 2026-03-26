-- Pending committee member invites
-- Allows presidents to pre-register a committee member by Discord username.
-- When the invited user signs in via Discord OAuth, the platform auto-assigns
-- them to their role and removes the pending row.

CREATE TABLE IF NOT EXISTS pending_committee_member (
  id SERIAL PRIMARY KEY,
  uni_id INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  role_id INTEGER NOT NULL REFERENCES committeerole(role_id) ON DELETE CASCADE,
  discord_username TEXT NOT NULL,
  invited_by INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT uq_pending_member UNIQUE(uni_id, discord_username)
);

CREATE INDEX IF NOT EXISTS idx_pending_committee_discord_username
  ON pending_committee_member(LOWER(discord_username));
