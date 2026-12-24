-- Migration 184: Fix the "Open the Pre-Trial page" step, which described
-- the wrong button (Organise on the Trials tab), and attach screenshots for
-- the corrected step plus the custom metrics panel.

-- ── trials.pre-trial ──────────────────────────────────────────────────────────
UPDATE help_topics SET steps = jsonb_set(jsonb_set(
  steps,
  '{0}', '{
    "title": "Open the Pre-Trial page",
    "description": "On the trial''s signups page, click **Pre-Trial Setup**. This button is only shown while the trial is still open for sign-ups.",
    "screenshot_caption": "Pre-Trial Setup button on the trial signups page",
    "image_url": "/public/help-screenshots/pretrial-setup.png"
  }'::jsonb),
  '{5,image_url}', '"/public/help-screenshots/custom-metrics-panel.png"'
) WHERE slug = 'trials.pre-trial' AND steps->0->>'image_url' IS NULL;

-- ── trials.algorithm ──────────────────────────────────────────────────────────
UPDATE help_topics SET steps = jsonb_set(
  steps,
  '{3,image_url}', '"/public/help-screenshots/custom-metrics-panel.png"'
) WHERE slug = 'trials.algorithm' AND steps->3->>'image_url' IS NULL;
