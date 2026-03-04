-- ============================================================================
-- Migration: Add Logo URL to University Table
-- ============================================================================

-- Add logo_url field for university logos
ALTER TABLE University ADD COLUMN IF NOT EXISTS logo_url VARCHAR(500);

-- Add comment
COMMENT ON COLUMN University.logo_url IS 'URL to university logo image';
