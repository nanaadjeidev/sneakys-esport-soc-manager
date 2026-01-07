-- ============================================================================
-- Migration: Add society_name field to University table
-- ============================================================================
-- This migration adds a society_name field to store the full name of the
-- esports society (e.g., "University of Portsmouth Esports Society")
-- ============================================================================

-- Add society_name column
ALTER TABLE University
ADD COLUMN society_name VARCHAR(255);

-- Update existing Portsmouth university with society name
UPDATE University
SET society_name = 'University of Portsmouth Esports Society'
WHERE email_domain = 'myport.ac.uk';

-- Add comment
COMMENT ON COLUMN University.society_name IS 'Full name of the esports society (e.g., "University of Portsmouth Esports Society")';
