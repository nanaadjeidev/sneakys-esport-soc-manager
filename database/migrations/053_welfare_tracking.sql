-- Migration 053: Welfare Tracking System
-- Creates the welfare_ticket table for committee welfare management

CREATE SEQUENCE IF NOT EXISTS welfare_ticket_ref_seq START 1;

CREATE TABLE IF NOT EXISTS welfare_ticket (
  ticket_id             SERIAL PRIMARY KEY,
  ticket_ref            VARCHAR(20)  NOT NULL CONSTRAINT uq_welfare_ticket_ref UNIQUE,
  uni_id                INTEGER      NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  subject               VARCHAR(200) NOT NULL,
  description           TEXT         NOT NULL,
  category              VARCHAR(30)  NOT NULL CHECK (category IN ('mental_health','conflict','attendance','academic','other')),
  urgency               VARCHAR(10)  NOT NULL DEFAULT 'medium' CHECK (urgency IN ('low','medium','high')),
  status                VARCHAR(20)  NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
  subject_user_id       INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  reporter_id           INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  anonymous_reporter_id INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  is_anonymous          BOOLEAN      NOT NULL DEFAULT FALSE,
  assigned_to           INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  resolved_by           INTEGER      REFERENCES "User"(user_id) ON DELETE SET NULL,
  resolved_at           TIMESTAMP,
  created_at            TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_welfare_ticket_uni    ON welfare_ticket(uni_id);
CREATE INDEX IF NOT EXISTS idx_welfare_ticket_status ON welfare_ticket(status);
