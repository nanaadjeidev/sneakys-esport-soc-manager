-- Link tasks to the meeting they were created from (action items)
ALTER TABLE committeetask
  ADD COLUMN IF NOT EXISTS meeting_id INTEGER REFERENCES meeting(meeting_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_committeetask_meeting_id ON committeetask(meeting_id);
