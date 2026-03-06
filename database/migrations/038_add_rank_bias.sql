-- rank_bias: 0 = pure trial performance, 100 = pure in-game rank, default 0 (no bias)
ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS rank_bias INTEGER NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE TrialSession ADD CONSTRAINT chk_rank_bias CHECK (rank_bias >= 0 AND rank_bias <= 100);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
