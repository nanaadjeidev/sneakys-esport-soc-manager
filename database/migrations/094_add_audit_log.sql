-- Migration: Add audit log table for committee actions
-- Tracks all administrative actions taken by committee members

CREATE TABLE IF NOT EXISTS CommitteeAuditLog (
    log_id SERIAL PRIMARY KEY,
    uni_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    action_type VARCHAR(50) NOT NULL,
    target_type VARCHAR(50),
    target_id INTEGER,
    details JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_audit_uni
        FOREIGN KEY (uni_id)
        REFERENCES University(uni_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_audit_user
        FOREIGN KEY (user_id)
        REFERENCES "User"(user_id)
        ON DELETE CASCADE
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_audit_uni_id ON CommitteeAuditLog(uni_id);
CREATE INDEX IF NOT EXISTS idx_audit_user_id ON CommitteeAuditLog(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action_type ON CommitteeAuditLog(action_type);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON CommitteeAuditLog(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_target ON CommitteeAuditLog(target_type, target_id);

COMMENT ON TABLE CommitteeAuditLog IS 'Audit log of all committee administrative actions';
COMMENT ON COLUMN CommitteeAuditLog.action_type IS 'Type of action: add_member, remove_member, assign_role, add_permission, etc.';
COMMENT ON COLUMN CommitteeAuditLog.target_type IS 'What was affected: user, role, team, permission, etc.';
COMMENT ON COLUMN CommitteeAuditLog.target_id IS 'ID of the affected entity';
COMMENT ON COLUMN CommitteeAuditLog.details IS 'JSON object with additional context about the action';
