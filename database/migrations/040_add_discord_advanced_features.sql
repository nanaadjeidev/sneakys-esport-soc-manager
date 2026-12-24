-- Add Discord advanced features: verified role, announcement channels,
-- committee role mapping, event linking, hidden message list

-- University: verified role + announcement channel list
ALTER TABLE university
  ADD COLUMN IF NOT EXISTS discord_verified_role_id        VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_announcement_channel_ids JSONB DEFAULT '[]';

-- CommitteeRole: map to a Discord role for bidirectional sync
ALTER TABLE committeerole
  ADD COLUMN IF NOT EXISTS discord_role_id VARCHAR(30);

-- UniversityEvent: link to / sync with a Discord scheduled event
ALTER TABLE universityevent
  ADD COLUMN IF NOT EXISTS discord_event_id   VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_event_sync BOOLEAN DEFAULT FALSE;

-- Hide specific announcement messages from the public page
CREATE TABLE IF NOT EXISTS discord_hidden_message (
  id         SERIAL PRIMARY KEY,
  uni_id     INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  channel_id VARCHAR(30) NOT NULL,
  message_id VARCHAR(30) NOT NULL,
  hidden_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_discord_hidden_message UNIQUE(uni_id, message_id)
);
