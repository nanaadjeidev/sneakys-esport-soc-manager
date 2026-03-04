-- Migration 006: Add Platform Admin Support
-- Date: 2026-01-06
-- Description: Adds platform admin role, university manager tracking, and audit logging

-- ============================================================================
-- Add Platform Admin Flag to User Table
-- ============================================================================
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN DEFAULT FALSE;

-- Create index for fast admin queries
CREATE INDEX IF NOT EXISTS idx_user_platform_admin ON "User"(is_platform_admin) WHERE is_platform_admin = TRUE;

COMMENT ON COLUMN "User".is_platform_admin IS 'Platform-wide super admin with full system access';

-- ============================================================================
-- Create UniversityManager Table (for future university-specific managers)
-- ============================================================================
CREATE TABLE IF NOT EXISTS UniversityManager (
    manager_id INTEGER NOT NULL,
    uni_id INTEGER NOT NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by INTEGER,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    -- Foreign Keys
    CONSTRAINT fk_manager_user
        FOREIGN KEY (manager_id)
        REFERENCES "User"(user_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_manager_university
        FOREIGN KEY (uni_id)
        REFERENCES University(uni_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_manager_assigned_by
        FOREIGN KEY (assigned_by)
        REFERENCES "User"(user_id)
        ON DELETE SET NULL,

    -- Primary Key: Historical tracking of manager assignments
    PRIMARY KEY (manager_id, uni_id, assigned_at)
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_univ_manager_active ON UniversityManager(manager_id, uni_id) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_univ_manager_uni ON UniversityManager(uni_id) WHERE is_active = TRUE;

COMMENT ON TABLE UniversityManager IS 'Tracks university-specific manager assignments with historical record';
COMMENT ON COLUMN UniversityManager.assigned_by IS 'Platform admin who assigned this manager';

-- ============================================================================
-- Create AdminAuditLog Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS AdminAuditLog (
    log_id SERIAL PRIMARY KEY,
    admin_user_id INTEGER,
    action_type VARCHAR(100) NOT NULL,
    target_user_id INTEGER,
    target_uni_id INTEGER,
    action_details JSONB,
    ip_address VARCHAR(50),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_audit_admin
        FOREIGN KEY (admin_user_id)
        REFERENCES "User"(user_id)
        ON DELETE SET NULL,

    CONSTRAINT fk_audit_target_user
        FOREIGN KEY (target_user_id)
        REFERENCES "User"(user_id)
        ON DELETE SET NULL,

    CONSTRAINT fk_audit_target_uni
        FOREIGN KEY (target_uni_id)
        REFERENCES University(uni_id)
        ON DELETE SET NULL
);

-- Indexes for querying audit logs
CREATE INDEX IF NOT EXISTS idx_audit_admin ON AdminAuditLog(admin_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action_type ON AdminAuditLog(action_type);
CREATE INDEX IF NOT EXISTS idx_audit_created ON AdminAuditLog(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_target_user ON AdminAuditLog(target_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_target_uni ON AdminAuditLog(target_uni_id);

COMMENT ON TABLE AdminAuditLog IS 'Comprehensive audit log of all admin actions for security and compliance';
COMMENT ON COLUMN AdminAuditLog.action_type IS 'Type of action (e.g., add_university, promote_admin, demote_president)';
COMMENT ON COLUMN AdminAuditLog.action_details IS 'Flexible JSONB field for action-specific metadata';

-- ============================================================================
-- Verification Query
-- ============================================================================
SELECT 'Migration 006 completed successfully' as status;
SELECT COUNT(*) as admin_count FROM "User" WHERE is_platform_admin = TRUE;
