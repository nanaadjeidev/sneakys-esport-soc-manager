-- Migration 051b: Member visibility privacy settings
-- Allows users to opt out of public member lists
-- Allows committee to disable/enable the public member list for their university

-- User-level: hide this user from public member lists
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS hide_from_member_list BOOLEAN NOT NULL DEFAULT FALSE;

-- University config-level: committee can disable the public member list entirely
ALTER TABLE universitypageconfig ADD COLUMN IF NOT EXISTS show_public_member_list BOOLEAN NOT NULL DEFAULT TRUE;
