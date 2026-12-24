-- Add Discord forum channel config to University
ALTER TABLE University
  ADD COLUMN IF NOT EXISTS welfare_forum_channel_id VARCHAR(100);

-- Add Discord thread reference to welfare tickets
ALTER TABLE welfare_ticket
  ADD COLUMN IF NOT EXISTS discord_thread_id VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_welfare_ticket_discord_thread
  ON welfare_ticket(discord_thread_id)
  WHERE discord_thread_id IS NOT NULL;
