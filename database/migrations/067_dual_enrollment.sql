-- Migration 067: Dual university enrollment
-- Adds secondary_uni_id (admin-granted) and active_uni_id (user-controlled) to User

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS secondary_uni_id INTEGER REFERENCES University(uni_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS active_uni_id    INTEGER REFERENCES University(uni_id) ON DELETE SET NULL;
