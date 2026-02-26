-- Migration 051: Add is_official flag to TrialTemplate and seed official templates

ALTER TABLE TrialTemplate ADD COLUMN IF NOT EXISTS is_official BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_trialtemplate_is_official ON TrialTemplate(is_official);

-- Seed official templates (inserted by platform admin)
DO $$
DECLARE
  admin_id INTEGER;
  valorant_id INTEGER;
  lol_id INTEGER;
  ow_id INTEGER;
  r6_id INTEGER;
  splatoon_id INTEGER;
  cs2_id INTEGER;
BEGIN
  SELECT user_id INTO admin_id FROM "User" WHERE is_platform_admin = TRUE LIMIT 1;

  IF admin_id IS NULL THEN
    RAISE NOTICE 'No platform admin found — skipping official template seed.';
    RETURN;
  END IF;

  SELECT game_id INTO valorant_id FROM Game WHERE LOWER(game_name) LIKE '%valorant%' LIMIT 1;
  SELECT game_id INTO lol_id FROM Game WHERE LOWER(game_name) LIKE '%league%' LIMIT 1;
  SELECT game_id INTO ow_id FROM Game WHERE LOWER(game_name) LIKE '%overwatch%' LIMIT 1;
  SELECT game_id INTO r6_id FROM Game WHERE LOWER(game_name) LIKE '%rainbow%' OR LOWER(game_name) LIKE '%siege%' LIMIT 1;
  SELECT game_id INTO splatoon_id FROM Game WHERE LOWER(game_name) LIKE '%splatoon%' LIMIT 1;
  SELECT game_id INTO cs2_id FROM Game WHERE LOWER(game_name) LIKE '%counter%' OR LOWER(game_name) LIKE '%cs2%' OR LOWER(game_name) = 'cs' LIMIT 1;

  IF valorant_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_official, is_featured, is_active)
    VALUES (
      'Valorant 5v5 Standard',
      'Standard 5-player Valorant team composition with two Duelists, one Controller, one Initiator, and one Sentinel.',
      valorant_id, admin_id,
      '{"Duelist":{"count":2,"displayName":"Duelist"},"Controller":{"count":1,"displayName":"Controller"},"Initiator":{"count":1,"displayName":"Initiator"},"Sentinel":{"count":1,"displayName":"Sentinel"}}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF lol_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_official, is_featured, is_active)
    VALUES (
      'League of Legends 5v5',
      'Standard 5-player LoL team with Top, Jungle, Mid, ADC, and Support.',
      lol_id, admin_id,
      '{"Top":{"count":1,"displayName":"Top"},"Jungle":{"count":1,"displayName":"Jungle"},"Mid":{"count":1,"displayName":"Mid"},"ADC":{"count":1,"displayName":"ADC"},"Support":{"count":1,"displayName":"Support"}}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF ow_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_official, is_featured, is_active)
    VALUES (
      'Overwatch 5v5 Standard',
      'Standard 5-player Overwatch 2 composition: one Tank, two DPS, two Supports.',
      ow_id, admin_id,
      '{"Tank":{"count":1,"displayName":"Tank"},"DPS":{"count":2,"displayName":"DPS"},"Support":{"count":2,"displayName":"Support"}}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF r6_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_official, is_featured, is_active)
    VALUES (
      'Rainbow Six Siege 5v5',
      'Standard 5-player Siege team. All-flex roles for maximum adaptability.',
      r6_id, admin_id,
      '{"Flex":{"count":5,"displayName":"Flex"}}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF splatoon_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_official, is_featured, is_active)
    VALUES (
      'Splatoon 4v4 Standard',
      'Standard 4-player Splatoon team with flexible roles.',
      splatoon_id, admin_id,
      '{"Flex":{"count":4,"displayName":"Flex"}}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF cs2_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_official, is_featured, is_active)
    VALUES (
      'CS2 5v5 Standard',
      'Standard 5-player CS2 team with flexible roles.',
      cs2_id, admin_id,
      '{"Flex":{"count":5,"displayName":"Flex"}}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;
END $$;
