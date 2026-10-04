-- Update trials.templates help topic:
-- Step 2 (index 1): clarify where the Use Template button lives (community + official cards)
-- Step 4 (index 3): clarify that edit/delete only works on templates you created

UPDATE help_topics
SET steps = jsonb_set(
  steps,
  '{1}',
  steps->1
    || jsonb_build_object(
        'description',
        E'Click **Use Template** on any card in the community or official template grids. The system will switch you to the **Trials** tab and open the Create Trial form with the game pre-selected and the template''s role configuration and sign-up questions already filled in. You can still adjust any field before clicking **Create**.'
    ),
  true
)
WHERE slug = 'trials.templates';

UPDATE help_topics
SET steps = jsonb_set(
  steps,
  '{3}',
  steps->3
    || jsonb_build_object(
        'description',
        E'From the **Templates** tab you can favourite any community template to find it quickly later. The **Edit** and **Delete** buttons only appear on templates you created yourself. Official templates published by the platform cannot be edited or deleted; use **Save as My Template** on an official card to create your own editable copy.'
    ),
  true
)
WHERE slug = 'trials.templates';
