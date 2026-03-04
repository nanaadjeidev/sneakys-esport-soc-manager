-- ============================================================================
-- Migration: Add Email Verification Support
-- ============================================================================
-- This migration adds fields to support email verification with codes
-- ============================================================================

-- Add email verification fields
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS email_verification_code VARCHAR(6);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS email_verification_code_expires_at TIMESTAMP;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS pending_university_email VARCHAR(255);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS pending_personal_email VARCHAR(255);

-- Add comments
COMMENT ON COLUMN "User".email_verification_code IS 'Temporary 6-digit verification code sent to email';
COMMENT ON COLUMN "User".email_verification_code_expires_at IS 'When the verification code expires (15 minutes)';
COMMENT ON COLUMN "User".pending_university_email IS 'University email pending verification';
COMMENT ON COLUMN "User".pending_personal_email IS 'Personal email pending verification (optional)';
