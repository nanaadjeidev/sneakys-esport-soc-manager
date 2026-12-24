-- Add new notification preference keys for team_added and task_assigned
UPDATE "User"
SET notification_preferences = COALESCE(notification_preferences, '{}'::jsonb) ||
  '{"team_added": true, "task_assigned": true}'::jsonb;
