-- Update existing trials to use multiselect_characters field type
-- This script updates the 'main_characters' field in custom_fields to use the new character selector

-- Update all TrialSession records that have a main_characters custom field
UPDATE TrialSession
SET custom_fields = (
  SELECT jsonb_agg(
    CASE
      WHEN field->>'field_id' = 'main_characters'
      THEN jsonb_set(
        jsonb_set(field, '{type}', '"multiselect_characters"'),
        '{required}', 'true'
      )
      ELSE field
    END
  )
  FROM jsonb_array_elements(custom_fields) AS field
)
WHERE custom_fields IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(custom_fields) AS field
    WHERE field->>'field_id' = 'main_characters'
  );

-- Verify the update
SELECT
  trial_session_id,
  title,
  game_id,
  custom_fields
FROM TrialSession
WHERE custom_fields::text LIKE '%multiselect_characters%';
