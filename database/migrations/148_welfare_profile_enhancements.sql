-- Welfare profile enhancements: real name, student ID, aliases/alt accounts, pending username for unregistered subjects
ALTER TABLE welfare_subject_profile
  ADD COLUMN IF NOT EXISTS real_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS student_id VARCHAR(50),
  ADD COLUMN IF NOT EXISTS aliases TEXT,
  ADD COLUMN IF NOT EXISTS pending_linked_username VARCHAR(100);
