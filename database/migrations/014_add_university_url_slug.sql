-- Migration: Add URL slug field to University table

ALTER TABLE University ADD COLUMN IF NOT EXISTS url_slug VARCHAR(100);

UPDATE University
SET url_slug = LOWER(REGEXP_REPLACE(REGEXP_REPLACE(uni_name, '[^a-zA-Z0-9]+', '-', 'g'), '(^-|-$)', '', 'g'))
WHERE url_slug IS NULL;

ALTER TABLE University ALTER COLUMN url_slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_university_url_slug ON University(url_slug);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_url_slug_format') THEN
    ALTER TABLE University ADD CONSTRAINT chk_url_slug_format
      CHECK (url_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND LENGTH(url_slug) >= 3 AND LENGTH(url_slug) <= 100);
  END IF;
END $$;
