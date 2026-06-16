-- Migration 183: Attach screenshots for the applicant details and
-- preference-only slots help steps.

-- ── trials.signups ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = jsonb_set(
  steps,
  '{3,image_url}', '"/public/help-screenshots/applicant-details.png"'
) WHERE slug = 'trials.signups' AND steps->3->>'image_url' IS NULL;

-- ── trials.roles ──────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = jsonb_set(
  steps,
  '{1,image_url}', '"/public/help-screenshots/preference-only-slots.png"'
) WHERE slug = 'trials.roles' AND steps->1->>'image_url' IS NULL;
