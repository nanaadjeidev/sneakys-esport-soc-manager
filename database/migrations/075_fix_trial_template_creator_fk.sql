-- Migration 075: Fix TrialTemplate creator FK to RESTRICT instead of SET NULL
-- created_by is NOT NULL so SET NULL would cause a constraint violation on user deletion.
-- RESTRICT prevents deleting users who own templates (safer, intentional).

ALTER TABLE TrialTemplate DROP CONSTRAINT IF EXISTS fk_template_creator;

DO $$ BEGIN
  ALTER TABLE TrialTemplate
    ADD CONSTRAINT fk_template_creator
      FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
