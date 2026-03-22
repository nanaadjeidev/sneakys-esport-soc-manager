-- Migration 122: Add hide_members_only_from_alumni to universitypageconfig
-- Controls whether alumni can see the members-only tab on university pages.

ALTER TABLE universitypageconfig
  ADD COLUMN IF NOT EXISTS hide_members_only_from_alumni BOOLEAN NOT NULL DEFAULT FALSE;
