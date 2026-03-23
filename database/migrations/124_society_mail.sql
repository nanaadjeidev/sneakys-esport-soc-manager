-- Migration 124: Create society_mail table
-- Allows committee-to-committee messaging between universities

CREATE TABLE IF NOT EXISTS society_mail (
  mail_id             SERIAL PRIMARY KEY,
  from_uni_id         INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  to_uni_id           INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  sent_by_user_id     INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  subject             VARCHAR(255) NOT NULL,
  body                TEXT NOT NULL,
  is_read             BOOLEAN NOT NULL DEFAULT FALSE,
  read_at             TIMESTAMP WITH TIME ZONE,
  read_by_user_id     INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  is_archived_sender    BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived_recipient BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_society_mail_to   ON society_mail(to_uni_id);
CREATE INDEX IF NOT EXISTS idx_society_mail_from ON society_mail(from_uni_id);
