-- Migration 054: Expand notification preference keys
-- Adds new notification types to the default preferences and backfills existing users

-- Backfill existing users with the new notification preference keys (only where prefs exist)
UPDATE "User"
SET notification_preferences = notification_preferences ||
  '{
    "trial_signup_confirmation": true,
    "welfare_ticket_assigned": true,
    "scrim_result": true,
    "report_received": true
  }'::jsonb
WHERE notification_preferences IS NOT NULL;
