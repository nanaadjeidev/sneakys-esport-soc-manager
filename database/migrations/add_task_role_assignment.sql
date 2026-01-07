-- Migration: Add role assignment support to tasks
-- Allows tasks to be assigned to entire roles, not just individual users

-- Add assigned_to_role column to committeetask table
ALTER TABLE committeetask ADD COLUMN assigned_to_role INTEGER;

-- Add foreign key constraint
ALTER TABLE committeetask
ADD CONSTRAINT fk_task_assigned_role
    FOREIGN KEY (assigned_to_role)
    REFERENCES committeerole(role_id)
    ON DELETE SET NULL;

-- Add check constraint to ensure task is assigned to either a user OR a role, not both
ALTER TABLE committeetask
ADD CONSTRAINT chk_task_assignment
    CHECK (
        (assigned_to IS NOT NULL AND assigned_to_role IS NULL) OR
        (assigned_to IS NULL AND assigned_to_role IS NOT NULL) OR
        (assigned_to IS NULL AND assigned_to_role IS NULL)
    );

-- Add index for role-based task queries
CREATE INDEX idx_task_assigned_role ON committeetask(assigned_to_role);

COMMENT ON COLUMN committeetask.assigned_to_role IS 'Role this task is assigned to (mutually exclusive with assigned_to)';
