-- Migration 070: server_log table for application-level logging
-- Stores warn/error entries from Winston so admins can view them in the panel.

CREATE TABLE IF NOT EXISTS server_log (
  id         SERIAL PRIMARY KEY,
  level      VARCHAR(10)  NOT NULL,
  message    TEXT         NOT NULL,
  meta       JSONB,
  created_at TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_server_log_created ON server_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_server_log_level   ON server_log (level);

