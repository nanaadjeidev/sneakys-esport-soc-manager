-- ============================================================================
-- Migration: Create Session Table for Express Sessions
-- ============================================================================
-- This migration creates the session table required by connect-pg-simple
-- to store Express session data in PostgreSQL.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "session" (
  "sid" varchar NOT NULL COLLATE "default",
  "sess" json NOT NULL,
  "expire" timestamp(6) NOT NULL,
  CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
) WITH (OIDS=FALSE);

-- Create an index on the expire column for efficient cleanup of expired sessions
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");

COMMENT ON TABLE "session" IS 'Express session storage for user authentication';
