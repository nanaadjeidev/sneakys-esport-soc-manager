-- Migration 125: add reply_to_mail_id to society_mail for thread tracking
ALTER TABLE society_mail
  ADD COLUMN IF NOT EXISTS reply_to_mail_id INTEGER REFERENCES society_mail(mail_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_society_mail_reply_to ON society_mail(reply_to_mail_id);
