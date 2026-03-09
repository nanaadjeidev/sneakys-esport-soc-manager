-- Migration 082: Fix stale custom_role_config on Splatoon trial template 21
-- Uses @> containment guard so this is safe to re-run in any environment.
-- No-op if template_id=21 does not exist or has already been corrected.
UPDATE TrialTemplate
SET custom_role_config = '{"Flex": 4}'::jsonb
WHERE template_id = 21
  AND custom_role_config @> '{"Skirmisher": 1}'::jsonb;
