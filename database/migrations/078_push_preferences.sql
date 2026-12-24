-- Add push_preferences JSONB column to User for per-type push notification control
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS push_preferences JSONB DEFAULT '{}';

-- Seed all existing users with push enabled for all notification types (opt-out model)
UPDATE "User"
SET push_preferences = COALESCE(push_preferences, '{}'::jsonb) ||
  '{
    "team_invites": true,
    "team_added": true,
    "match_results": true,
    "announcements": true,
    "trial_updates": true,
    "trial_signup_confirmation": true,
    "welfare_ticket_assigned": true,
    "scrim_result": true,
    "report_received": true,
    "committee_position": true,
    "task_assigned": true,
    "event_rsvp_update": true,
    "event_reminder": true
  }'::jsonb;
