-- ============================================================================
-- Migration: Add Discord Token Storage
-- ============================================================================
-- This migration adds fields to store Discord OAuth tokens for ongoing API access
-- ============================================================================

-- Add token fields to User table
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS discord_access_token TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS discord_refresh_token TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS discord_token_expires_at TIMESTAMP;

-- Add comments for new fields
COMMENT ON COLUMN "User".discord_access_token IS 'Discord OAuth access token for API calls';
COMMENT ON COLUMN "User".discord_refresh_token IS 'Discord OAuth refresh token to get new access tokens';
COMMENT ON COLUMN "User".discord_token_expires_at IS 'When the current access token expires';
