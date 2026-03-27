-- Migration 132: Fix foreign key constraints that block User deletion
-- All User-referencing FK columns that had no ON DELETE clause default to
-- NO ACTION (i.e. RESTRICT), causing 500 errors when an admin tries to delete
-- a user who has created scrims, applications, etc.
-- Strategy: make NOT NULL creator/recorder columns nullable, then re-add all
-- affected constraints with ON DELETE SET NULL so the user can be deleted and
-- their authorship records are simply nulled out (historical data preserved).

-- ─────────────────────────────────────────────────────────────────────────────
-- scrim_request.created_by  (NOT NULL → nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE scrim_request ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE scrim_request DROP CONSTRAINT IF EXISTS scrim_request_created_by_fkey;
ALTER TABLE scrim_request
  ADD CONSTRAINT scrim_request_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- scrim_match.created_by  (NOT NULL → nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE scrim_match ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE scrim_match DROP CONSTRAINT IF EXISTS scrim_match_created_by_fkey;
ALTER TABLE scrim_match
  ADD CONSTRAINT scrim_match_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- scrim_result.recorded_by  (NOT NULL → nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE scrim_result ALTER COLUMN recorded_by DROP NOT NULL;
ALTER TABLE scrim_result DROP CONSTRAINT IF EXISTS scrim_result_recorded_by_fkey;
ALTER TABLE scrim_result
  ADD CONSTRAINT scrim_result_recorded_by_fkey
  FOREIGN KEY (recorded_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- scrim_result.confirmed_by  (already nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE scrim_result DROP CONSTRAINT IF EXISTS scrim_result_confirmed_by_fkey;
ALTER TABLE scrim_result
  ADD CONSTRAINT scrim_result_confirmed_by_fkey
  FOREIGN KEY (confirmed_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- scrim_application.created_by  (NOT NULL → nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE scrim_application ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE scrim_application DROP CONSTRAINT IF EXISTS scrim_application_created_by_fkey;
ALTER TABLE scrim_application
  ADD CONSTRAINT scrim_application_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- TrialSession.started_by  (nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE TrialSession DROP CONSTRAINT IF EXISTS trialsession_started_by_fkey;
ALTER TABLE TrialSession
  ADD CONSTRAINT trialsession_started_by_fkey
  FOREIGN KEY (started_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- TrialSignup.no_show_marked_by  (nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE TrialSignup DROP CONSTRAINT IF EXISTS trialsignup_no_show_marked_by_fkey;
ALTER TABLE TrialSignup
  ADD CONSTRAINT trialsignup_no_show_marked_by_fkey
  FOREIGN KEY (no_show_marked_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- platform_report.resolved_by  (nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE platform_report DROP CONSTRAINT IF EXISTS platform_report_resolved_by_fkey;
ALTER TABLE platform_report
  ADD CONSTRAINT platform_report_resolved_by_fkey
  FOREIGN KEY (resolved_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- trial_observer_token.created_by  (nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE trial_observer_token DROP CONSTRAINT IF EXISTS trial_observer_token_created_by_fkey;
ALTER TABLE trial_observer_token
  ADD CONSTRAINT trial_observer_token_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- University.discord_linked_by  (nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE University DROP CONSTRAINT IF EXISTS university_discord_linked_by_fkey;
ALTER TABLE University
  ADD CONSTRAINT university_discord_linked_by_fkey
  FOREIGN KEY (discord_linked_by) REFERENCES "User"(user_id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- University.committee_guild_linked_by  (nullable, add ON DELETE SET NULL)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE University DROP CONSTRAINT IF EXISTS university_committee_guild_linked_by_fkey;
ALTER TABLE University
  ADD CONSTRAINT university_committee_guild_linked_by_fkey
  FOREIGN KEY (committee_guild_linked_by) REFERENCES "User"(user_id) ON DELETE SET NULL;
