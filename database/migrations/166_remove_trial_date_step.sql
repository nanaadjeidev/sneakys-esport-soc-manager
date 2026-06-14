-- Remove the "Set the trial date" step from trials.creating — no such field exists
UPDATE help_topics
SET steps = (
  SELECT jsonb_agg(step ORDER BY idx)
  FROM jsonb_array_elements(steps) WITH ORDINALITY AS t(step, idx)
  WHERE step->>'title' != 'Set the trial date'
)
WHERE slug = 'trials.creating';
