-- Migration 072: Committee audit log table
-- Tracks all administrative actions taken by committee members
-- (previously only in unnumbered add_audit_log.sql — not picked up by runner)

CREATE TABLE IF NOT EXISTS committeeauditlog (
  log_id      SERIAL        PRIMARY KEY,
  uni_id      INTEGER       NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  user_id     INTEGER       NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  action_type VARCHAR(50)   NOT NULL,
  target_type VARCHAR(50),
  target_id   INTEGER,
  details     JSONB,
  created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_committee_audit_uni_id      ON committeeauditlog(uni_id);
CREATE INDEX IF NOT EXISTS idx_committee_audit_user_id     ON committeeauditlog(user_id);
CREATE INDEX IF NOT EXISTS idx_committee_audit_action_type ON committeeauditlog(action_type);
CREATE INDEX IF NOT EXISTS idx_committee_audit_created_at  ON committeeauditlog(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_committee_audit_target      ON committeeauditlog(target_type, target_id);
