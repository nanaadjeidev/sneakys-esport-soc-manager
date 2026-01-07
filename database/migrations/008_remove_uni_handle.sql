-- ============================================================================
-- Migration: Remove uni_handle from University table
-- ============================================================================
-- uni_handle was used as a URL-friendly identifier but is no longer needed
-- This migration removes the column and associated constraints/indexes
-- ============================================================================

-- Drop the index on uni_handle
DROP INDEX IF EXISTS idx_university_handle;

-- Drop the unique constraint on uni_handle (it's part of the column definition)
-- and remove the column
ALTER TABLE University DROP COLUMN IF EXISTS uni_handle;
