-- Migration 073: Add role assignment support to committee tasks
-- Allows tasks to be assigned to entire roles, not just individual users
-- (previously only in unnumbered add_task_role_assignment.sql — not picked up by runner)

ALTER TABLE committeetask ADD COLUMN IF NOT EXISTS assigned_to_role INTEGER;

DO $$ BEGIN
  ALTER TABLE committeetask
    ADD CONSTRAINT fk_task_assigned_role
      FOREIGN KEY (assigned_to_role) REFERENCES committeerole(role_id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE committeetask
    ADD CONSTRAINT chk_task_assignment CHECK (
      (assigned_to IS NOT NULL AND assigned_to_role IS NULL) OR
      (assigned_to IS NULL     AND assigned_to_role IS NOT NULL) OR
      (assigned_to IS NULL     AND assigned_to_role IS NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_task_assigned_role ON committeetask(assigned_to_role);
