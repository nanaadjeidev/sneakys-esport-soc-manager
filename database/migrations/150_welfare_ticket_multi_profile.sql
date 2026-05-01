-- Migration 150: Replace welfare_ticket.subject_profile_id scalar FK
-- with a welfare_ticket_profile junction table (many-to-many).

CREATE TABLE IF NOT EXISTS welfare_ticket_profile (
  ticket_id  INTEGER NOT NULL REFERENCES welfare_ticket(ticket_id)          ON DELETE CASCADE,
  profile_id INTEGER NOT NULL REFERENCES welfare_subject_profile(profile_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ticket_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_wtp_ticket  ON welfare_ticket_profile(ticket_id);
CREATE INDEX IF NOT EXISTS idx_wtp_profile ON welfare_ticket_profile(profile_id);

-- Migrate existing single-profile links into the junction table
INSERT INTO welfare_ticket_profile (ticket_id, profile_id)
SELECT ticket_id, subject_profile_id
FROM welfare_ticket
WHERE subject_profile_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- Remove the now-redundant column
ALTER TABLE welfare_ticket DROP COLUMN IF EXISTS subject_profile_id;
