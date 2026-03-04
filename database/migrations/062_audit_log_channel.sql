-- Migration 062: Add audit log channel configuration
ALTER TABLE University
  ADD COLUMN IF NOT EXISTS audit_log_channel_id VARCHAR(100);
