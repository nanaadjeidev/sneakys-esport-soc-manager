-- database/migrations/102_backup_file.sql
-- Migration to create the backup_file table for the Database Backup System

CREATE TABLE IF NOT EXISTS backup_file (
  id                   SERIAL PRIMARY KEY,
  filename             TEXT NOT NULL,
  file_path            TEXT NOT NULL,
  file_size_bytes      BIGINT,
  type                 TEXT NOT NULL CHECK (type IN ('auto', 'manual')),
  status               TEXT NOT NULL DEFAULT 'in_progress'
                         CHECK (status IN ('in_progress', 'completed', 'failed')),
  error_message        TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at         TIMESTAMPTZ,
  triggered_by_user_id INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  pg_dump_version      TEXT,
  database_name        TEXT
);

CREATE INDEX IF NOT EXISTS idx_backup_file_created_at ON backup_file (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_backup_file_type_status ON backup_file (type, status);
