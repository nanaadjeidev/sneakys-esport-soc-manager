-- Migration: Add logo_url column to University table
-- Date: 2026-01-06

-- Add logo_url column
ALTER TABLE University
ADD COLUMN IF NOT EXISTS logo_url VARCHAR(500);

-- Update existing University of Portsmouth record with logo
UPDATE University
SET logo_url = 'https://www.port.ac.uk/assets/img/apple-touch-icon-180x180.png'
WHERE uni_handle = 'portsmouth' AND logo_url IS NULL;

-- Verify the change
SELECT uni_id, uni_name, uni_handle, logo_url FROM University;
