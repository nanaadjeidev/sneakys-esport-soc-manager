-- Migration: Add URL slug field to University table
-- This allows universities to have custom URLs like /university/university-of-portsmouth
-- Date: 2026-01-07

-- Add url_slug column to University table
ALTER TABLE University ADD COLUMN url_slug VARCHAR(100);

-- Generate default slugs from existing university names
-- Converts to lowercase and replaces non-alphanumeric characters with hyphens
UPDATE University
SET url_slug = LOWER(REGEXP_REPLACE(REGEXP_REPLACE(uni_name, '[^a-zA-Z0-9]+', '-', 'g'), '(^-|-$)', '', 'g'))
WHERE url_slug IS NULL;

-- Make url_slug required and unique
ALTER TABLE University ALTER COLUMN url_slug SET NOT NULL;
CREATE UNIQUE INDEX idx_university_url_slug ON University(url_slug);

-- Add check constraint to ensure url_slug follows the format rules:
-- - Lowercase alphanumeric characters and hyphens only
-- - Cannot start or end with hyphen
-- - 3-100 characters
ALTER TABLE University ADD CONSTRAINT chk_url_slug_format
CHECK (url_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND LENGTH(url_slug) >= 3 AND LENGTH(url_slug) <= 100);
