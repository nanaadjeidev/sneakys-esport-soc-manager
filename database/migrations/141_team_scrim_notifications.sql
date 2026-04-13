-- Migration 141: Scrim notification config per team
--
-- Adds a JSONB config column to team that controls which types of scrim
-- notifications the bot should post in the team's scrim channel.
--
--   open_requests     — post when the team is broadcasting an open scrim request
--   incoming_challenges — post when another team directly challenges this team

ALTER TABLE team
  ADD COLUMN IF NOT EXISTS scrim_notifications JSONB
    NOT NULL DEFAULT '{"open_requests": true, "incoming_challenges": true}'::jsonb;

COMMENT ON COLUMN team.scrim_notifications IS
  'Notification flags for the scrim channel. Keys: open_requests, incoming_challenges.';
