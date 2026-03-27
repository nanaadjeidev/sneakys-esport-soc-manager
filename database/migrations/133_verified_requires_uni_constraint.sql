-- Migration 133: Add constraint ensuring verified users always have a university
-- Uses NOT VALID so existing rows are not scanned (only future writes are enforced).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_verified_requires_uni'
  ) THEN
    ALTER TABLE "User"
      ADD CONSTRAINT chk_verified_requires_uni
      CHECK (NOT verified OR uni_id IS NOT NULL) NOT VALID;
  END IF;
END
$$;
