-- Add a separate committee Discord server link
-- Used for welfare channels and other committee-only Discord features
ALTER TABLE University
  ADD COLUMN IF NOT EXISTS committee_guild_id VARCHAR(30),
  ADD COLUMN IF NOT EXISTS committee_guild_linked_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS committee_guild_linked_by INTEGER REFERENCES "User"(user_id);

CREATE INDEX IF NOT EXISTS idx_university_committee_guild
  ON University(committee_guild_id)
  WHERE committee_guild_id IS NOT NULL;
