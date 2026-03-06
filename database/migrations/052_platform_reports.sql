-- Migration 052: Platform Reports System
-- Creates the platform_report table for flagging universities, teams, user profiles, and templates

CREATE TABLE IF NOT EXISTS platform_report (
  report_id       SERIAL PRIMARY KEY,
  report_type     VARCHAR(30)  NOT NULL CHECK (report_type IN ('uni_page','team','user_profile','template')),
  target_id       INTEGER      NOT NULL,
  reported_by     INTEGER      NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  reason          VARCHAR(50)  NOT NULL CHECK (reason IN ('harassment','spam','inappropriate_content','impersonation','other')),
  description     TEXT,
  status          VARCHAR(20)  NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  resolved_by     INTEGER      REFERENCES "User"(user_id),
  resolved_at     TIMESTAMP,
  resolution_note TEXT,
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_platform_report_unique UNIQUE (report_type, target_id, reported_by)
);

CREATE INDEX IF NOT EXISTS idx_platform_report_status  ON platform_report(status);
CREATE INDEX IF NOT EXISTS idx_platform_report_created ON platform_report(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_report_type    ON platform_report(report_type);
