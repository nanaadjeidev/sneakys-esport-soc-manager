-- Unified activity feed for welfare tickets (notes + audit history)
CREATE TABLE IF NOT EXISTS welfare_ticket_activity (
  activity_id  SERIAL      PRIMARY KEY,
  ticket_id    INTEGER     NOT NULL REFERENCES welfare_ticket(ticket_id) ON DELETE CASCADE,
  user_id      INTEGER     REFERENCES "User"(user_id) ON DELETE SET NULL,
  type         VARCHAR(20) NOT NULL CHECK (type IN ('note', 'status_change', 'assigned')),
  content      TEXT,
  created_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_welfare_activity_ticket ON welfare_ticket_activity(ticket_id);
