-- Add custom fields support for trials
-- This allows game managers to define custom questions for their trials

-- Add custom_fields to TrialSession to store field definitions
ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS custom_fields JSONB DEFAULT '[]';

COMMENT ON COLUMN TrialSession.custom_fields IS 'Array of custom field definitions for this trial. Each field has: {field_id, label, type, required, options}';

-- Add custom_responses to TrialSignup to store custom field answers
ALTER TABLE TrialSignup ADD COLUMN IF NOT EXISTS custom_responses JSONB DEFAULT '{}';

COMMENT ON COLUMN TrialSignup.custom_responses IS 'Object mapping field_id to response value for custom fields';

-- Example custom_fields structure:
-- [
--   {
--     "field_id": "weapon_preference",
--     "label": "Preferred Weapon Type",
--     "type": "select",
--     "required": true,
--     "options": ["Shooter", "Roller", "Charger", "Splatling", "Blaster", "Brella", "Slosher", "Dualie"]
--   },
--   {
--     "field_id": "playstyle",
--     "label": "Describe your playstyle",
--     "type": "textarea",
--     "required": false
--   }
-- ]

-- Example custom_responses structure:
-- {
--   "weapon_preference": "Charger",
--   "playstyle": "I prefer to play a support/anchor role from the backline"
-- }
