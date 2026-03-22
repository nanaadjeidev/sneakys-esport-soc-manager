-- 112_meeting_manual_attendees.sql
-- Adds free-text manual attendees to meeting (untracked guests)
ALTER TABLE meeting
  ADD COLUMN IF NOT EXISTS manual_attendees TEXT[] NOT NULL DEFAULT '{}';
