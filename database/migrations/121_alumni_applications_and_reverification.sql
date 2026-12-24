-- Migration 121: Alumni Applications and Student Reverification
-- Adds: alumni_applications table, needs_reverification flag on User

-- ─── Alumni Applications ─────────────────────────────────────────────────────
-- Stores requests from users to join a university as alumni.
-- Committee members with manage_members permission can approve or reject.

CREATE TABLE IF NOT EXISTS alumni_applications (
  application_id   SERIAL PRIMARY KEY,
  user_id          INT NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  uni_id           INT NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
  status           VARCHAR(20) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'rejected')),
  message          TEXT,
  applied_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_by      INT REFERENCES "User"(user_id) ON DELETE SET NULL,
  reviewed_at      TIMESTAMPTZ,
  review_notes     TEXT
);

-- Only one pending application per user per university at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_alumni_applications_pending
  ON alumni_applications(user_id, uni_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_alumni_applications_uni_status
  ON alumni_applications(uni_id, status);

CREATE INDEX IF NOT EXISTS idx_alumni_applications_user
  ON alumni_applications(user_id);

-- ─── Student Reverification ───────────────────────────────────────────────────
-- When an admin triggers a reverification campaign, all non-alumni students at
-- that university get needs_reverification = TRUE.
-- Completing email verification (existing flow) clears the flag.
-- Admins can then bulk-convert unverified users to alumni.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS needs_reverification BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_user_needs_reverification
  ON "User"(uni_id) WHERE needs_reverification = TRUE;
