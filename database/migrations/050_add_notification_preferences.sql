-- Add notification preferences to User table
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{
    "team_invites": true,
    "match_results": true,
    "announcements": true,
    "trial_updates": true
  }';
