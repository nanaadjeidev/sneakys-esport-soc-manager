ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS max_rounds INTEGER;
ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS match_mode VARCHAR(50);
DO $$ BEGIN
  ALTER TABLE TrialSession ADD CONSTRAINT chk_max_rounds
      CHECK (max_rounds IS NULL OR (max_rounds >= 1 AND max_rounds <= 100));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
