-- Migration 046: Scrim Applications and Result Confirmation
-- Adds application-based flow for board posts, and result confirmation step

-- Applications: teams apply to board posts; poster accepts one
CREATE TABLE IF NOT EXISTS scrim_application (
  application_id SERIAL PRIMARY KEY,
  request_id     INTEGER NOT NULL REFERENCES scrim_request(request_id) ON DELETE CASCADE,
  team_id        INTEGER NOT NULL REFERENCES team(team_id) ON DELETE CASCADE,
  message        TEXT,
  status         VARCHAR(20) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','accepted','declined')),
  created_by     INTEGER NOT NULL REFERENCES "User"(user_id),
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_scrim_application UNIQUE (request_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_scrim_application_request ON scrim_application(request_id);
CREATE INDEX IF NOT EXISTS idx_scrim_application_team    ON scrim_application(team_id);

-- Result confirmation fields: submitter records result, opponent confirms
ALTER TABLE scrim_result
  ADD COLUMN IF NOT EXISTS result_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (result_status IN ('pending','confirmed','disputed'));

ALTER TABLE scrim_result
  ADD COLUMN IF NOT EXISTS confirmed_by INTEGER REFERENCES "User"(user_id);

ALTER TABLE scrim_result
  ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP;
