-- ============================================================================
-- Migration: Add society_name field to University table
-- ============================================================================

ALTER TABLE University
ADD COLUMN IF NOT EXISTS society_name VARCHAR(255);

UPDATE University
SET society_name = 'University of Portsmouth Esports Society'
WHERE email_domain = 'myport.ac.uk' AND society_name IS NULL;

COMMENT ON COLUMN University.society_name IS 'Full name of the esports society (e.g., "University of Portsmouth Esports Society")';
