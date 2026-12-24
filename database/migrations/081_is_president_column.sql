-- Migration 081: Add is_president boolean column to committeerole (SEC-03)
-- Auto-seeds is_president=TRUE for any role currently named 'president' (case-insensitive)

ALTER TABLE committeerole
  ADD COLUMN IF NOT EXISTS is_president BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE committeerole
SET is_president = TRUE
WHERE LOWER(role_name) = 'president';