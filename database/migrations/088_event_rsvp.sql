-- 067_event_rsvp.sql
-- RSVP table for university events

CREATE TABLE IF NOT EXISTS event_rsvp (
  rsvp_id    SERIAL PRIMARY KEY,
  event_id   INTEGER NOT NULL REFERENCES universityevent(event_id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  status     VARCHAR(20) NOT NULL DEFAULT 'going',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_rsvp   UNIQUE (event_id, user_id),
  CONSTRAINT chk_rsvp_status CHECK (status IN ('going', 'tentative'))
  -- 'not_going' deliberately excluded: organisers only need to know who is attending
);

CREATE INDEX IF NOT EXISTS idx_event_rsvp_event ON event_rsvp(event_id);
CREATE INDEX IF NOT EXISTS idx_event_rsvp_user  ON event_rsvp(user_id);
