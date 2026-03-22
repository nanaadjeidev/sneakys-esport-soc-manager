CREATE TABLE IF NOT EXISTS scrim_dispute (
  dispute_id    SERIAL PRIMARY KEY,
  match_id      INTEGER NOT NULL REFERENCES scrim_match(match_id) ON DELETE CASCADE,
  disputed_by   INTEGER NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  reason        TEXT,
  status        VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_by   INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  resolved_at   TIMESTAMPTZ,
  resolution_note TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scrim_dispute_match ON scrim_dispute(match_id);
CREATE INDEX IF NOT EXISTS idx_scrim_dispute_status ON scrim_dispute(status);
