-- Migration 142: Society mail blocks
--
-- Allows a university to block another university from sending them
-- society mail messages and/or suppress Discord notifications from them.
--
--   block_messages      — reject incoming mail outright (sender receives a
--                         generic error; they are not told they are blocked)
--   block_notifications — suppress the Discord channel notification even if
--                         the message is still delivered to the inbox

CREATE TABLE IF NOT EXISTS society_mail_blocks (
  blocker_uni_id   INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  blocked_uni_id   INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  block_messages   BOOLEAN NOT NULL DEFAULT TRUE,
  block_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_uni_id, blocked_uni_id),
  CHECK (blocker_uni_id != blocked_uni_id)
);

COMMENT ON TABLE society_mail_blocks IS
  'Per-university block list for society mail. blocker blocks blocked.';
COMMENT ON COLUMN society_mail_blocks.block_messages IS
  'If true, messages from blocked_uni_id to blocker_uni_id are silently rejected.';
COMMENT ON COLUMN society_mail_blocks.block_notifications IS
  'If true, Discord notifications are suppressed for messages from blocked_uni_id.';
