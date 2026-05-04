-- Welfare subject profiles
-- Allows committee to build a profile on a member (linked or unlinked) across welfare tickets

CREATE TABLE IF NOT EXISTS welfare_subject_profile (
  profile_id    SERIAL PRIMARY KEY,
  uni_id        INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  display_name  VARCHAR(200) NOT NULL,
  linked_user_id INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  notes         TEXT,
  created_by    INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_welfare_subject_profile_uni  ON welfare_subject_profile(uni_id);
CREATE INDEX IF NOT EXISTS idx_welfare_subject_profile_user ON welfare_subject_profile(linked_user_id);

-- Link tickets to a subject profile (separate from subject_user_id which is the auto-resolved platform user)
ALTER TABLE welfare_ticket
  ADD COLUMN IF NOT EXISTS subject_profile_id INTEGER REFERENCES welfare_subject_profile(profile_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_welfare_ticket_profile ON welfare_ticket(subject_profile_id);
