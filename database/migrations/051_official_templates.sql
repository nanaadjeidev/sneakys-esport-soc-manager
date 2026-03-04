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
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, custom_fields, settings, is_official, is_featured, is_active)
    VALUES (
      'Valorant 5v5 Standard',
      'Standard 5-player Valorant team: two Duelists, one Controller, one Initiator, one Sentinel. Includes rank, agent pool, and performance metric tracking.',
      valorant_id, admin_id,
      '{"Duelist":{"count":2,"displayName":"Duelist"},"Controller":{"count":1,"displayName":"Controller"},"Initiator":{"count":1,"displayName":"Initiator"},"Sentinel":{"count":1,"displayName":"Sentinel"}}',
      '[
        {"id":"ign","label":"Valorant IGN (name#tag)","type":"text","required":true,"placeholder":"e.g. Player#1234"},
        {"id":"rank","label":"Current Rank","type":"select","required":true,"options":["Iron","Bronze","Silver","Gold","Platinum","Diamond","Ascendant","Immortal","Radiant","Unranked"]},
        {"id":"peak_rank","label":"Peak Rank (this act)","type":"select","required":false,"options":["Iron","Bronze","Silver","Gold","Platinum","Diamond","Ascendant","Immortal","Radiant"]},
        {"id":"primary_role","label":"Primary Role","type":"select","required":true,"options":["Duelist","Controller","Initiator","Sentinel","Flex"]},
        {"id":"main_agents","label":"Main Agents (up to 3)","type":"text","required":true,"placeholder":"e.g. Jett, Omen, Sova"},
        {"id":"experience","label":"Competitive experience","type":"textarea","required":false,"placeholder":"Any previous team/competitive experience?"}
      ]',
      '{"version":1,"metrics":[
        {"id":"aim_score","label":"Aim Rating","type":"number","unit":"pts","description":"Player aim lab / AimTrainer score or self-assessed rating 1-10"},
        {"id":"kd_ratio","label":"K/D Ratio","type":"number","unit":"","description":"Average K/D from ranked play"},
        {"id":"headshot_pct","label":"Headshot %","type":"number","unit":"%","description":"Average headshot percentage"},
        {"id":"availability","label":"Weekly Availability","type":"select","options":["Weekdays only","Weekends only","Flexible","Limited"],"description":"Practice schedule availability"}
      ]}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF lol_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, custom_fields, settings, is_official, is_featured, is_active)
    VALUES (
      'League of Legends 5v5 Standard',
      'Standard 5-player LoL team: Top, Jungle, Mid, ADC, Support. Includes rank, champion pool, and vision/objective metric tracking.',
      lol_id, admin_id,
      '{"Top":{"count":1,"displayName":"Top"},"Jungle":{"count":1,"displayName":"Jungle"},"Mid":{"count":1,"displayName":"Mid"},"ADC":{"count":1,"displayName":"ADC"},"Support":{"count":1,"displayName":"Support"}}',
      '[
        {"id":"summoner","label":"Summoner Name (with #tag)","type":"text","required":true,"placeholder":"e.g. Player#EUW"},
        {"id":"rank","label":"Solo/Duo Rank","type":"select","required":true,"options":["Iron","Bronze","Silver","Gold","Platinum","Emerald","Diamond","Master","Grandmaster","Challenger","Unranked"]},
        {"id":"flex_rank","label":"Flex Rank (optional)","type":"select","required":false,"options":["Iron","Bronze","Silver","Gold","Platinum","Emerald","Diamond","Master","Grandmaster","Challenger","Unranked"]},
        {"id":"primary_lane","label":"Primary Lane","type":"select","required":true,"options":["Top","Jungle","Mid","ADC","Support","Fill"]},
        {"id":"secondary_lane","label":"Secondary Lane","type":"select","required":false,"options":["Top","Jungle","Mid","ADC","Support","Fill"]},
        {"id":"champion_pool","label":"Champion Pool (top 5)","type":"text","required":true,"placeholder":"e.g. Jinx, Caitlyn, Xayah"},
        {"id":"experience","label":"Previous team experience","type":"textarea","required":false}
      ]',
      '{"version":1,"metrics":[
        {"id":"cs_per_min","label":"CS per Minute","type":"number","unit":"cs/min","description":"Average creep score per minute over last 20 ranked games"},
        {"id":"kda","label":"KDA Ratio","type":"number","unit":"","description":"Average KDA over last 20 ranked games"},
        {"id":"vision_score","label":"Vision Score / Game","type":"number","unit":"","description":"Average vision score per game"},
        {"id":"win_rate","label":"Win Rate %","type":"number","unit":"%","description":"Season win rate on your main lane"},
        {"id":"availability","label":"Weekly Availability","type":"select","options":["Weekdays only","Weekends only","Flexible","Limited"],"description":"Practice schedule availability"}
      ]}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF ow_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, custom_fields, settings, is_official, is_featured, is_active)
    VALUES (
      'Overwatch 2 5v5 Standard',
      'Standard 5-player Overwatch 2 composition: one Tank, two DPS, two Supports. Includes rank, hero pool, and performance metric tracking.',
      ow_id, admin_id,
      '{"Tank":{"count":1,"displayName":"Tank"},"DPS":{"count":2,"displayName":"DPS"},"Support":{"count":2,"displayName":"Support"}}',
      '[
        {"id":"battletag","label":"Battle.net Tag","type":"text","required":true,"placeholder":"e.g. Player#1234"},
        {"id":"rank","label":"Competitive Rank (Role Queue)","type":"select","required":true,"options":["Bronze","Silver","Gold","Platinum","Diamond","Master","Grandmaster","Top 500","Unranked"]},
        {"id":"primary_role","label":"Primary Role","type":"select","required":true,"options":["Tank","DPS","Support","Flex"]},
        {"id":"main_heroes","label":"Main Heroes (up to 3)","type":"text","required":true,"placeholder":"e.g. Reinhardt, Ana, Tracer"},
        {"id":"experience","label":"Previous team/competitive experience","type":"textarea","required":false}
      ]',
      '{"version":1,"metrics":[
        {"id":"win_rate","label":"Win Rate %","type":"number","unit":"%","description":"Competitive win rate this season"},
        {"id":"eliminations_per10","label":"Eliminations per 10 min","type":"number","unit":"","description":"Average eliminations per 10 minutes on main heroes"},
        {"id":"healing_per10","label":"Healing per 10 min (Support)","type":"number","unit":"","description":"Average healing per 10 minutes (supports only)"},
        {"id":"availability","label":"Weekly Availability","type":"select","options":["Weekdays only","Weekends only","Flexible","Limited"]}
      ]}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF r6_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, custom_fields, settings, is_official, is_featured, is_active)
    VALUES (
      'Rainbow Six Siege 5v5 Standard',
      'Standard 5-player Siege team. All-flex roles for maximum adaptability. Includes rank, operator pool, and playstyle metrics.',
      r6_id, admin_id,
      '{"Hard Breach":{"count":1,"displayName":"Hard Breach"},"Soft Breach":{"count":1,"displayName":"Soft Breach"},"Roamer":{"count":1,"displayName":"Roamer"},"Anchor":{"count":1,"displayName":"Anchor"},"Support":{"count":1,"displayName":"Support"}}',
      '[
        {"id":"ubisoft_name","label":"Ubisoft Connect Username","type":"text","required":true},
        {"id":"rank","label":"Ranked Season Rank","type":"select","required":true,"options":["Copper","Bronze","Silver","Gold","Platinum","Diamond","Champions","Unranked"]},
        {"id":"attack_ops","label":"Main Attack Operators (up to 3)","type":"text","required":true,"placeholder":"e.g. Ash, Thermite, Sledge"},
        {"id":"defence_ops","label":"Main Defence Operators (up to 3)","type":"text","required":true,"placeholder":"e.g. Jager, Pulse, Echo"},
        {"id":"playstyle","label":"Preferred Playstyle","type":"select","required":true,"options":["Hard Breach","Soft Breach","Roamer","Anchor","Support/Intel","Flex"]},
        {"id":"experience","label":"Previous team/competitive experience","type":"textarea","required":false}
      ]',
      '{"version":1,"metrics":[
        {"id":"kd","label":"K/D Ratio","type":"number","unit":"","description":"Season K/D ratio"},
        {"id":"kost","label":"KOST %","type":"number","unit":"%","description":"Kill, Objective, Survive, or Trade rate"},
        {"id":"headshot_rate","label":"Headshot Rate %","type":"number","unit":"%"},
        {"id":"availability","label":"Weekly Availability","type":"select","options":["Weekdays only","Weekends only","Flexible","Limited"]}
      ]}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF splatoon_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, custom_fields, settings, is_official, is_featured, is_active)
    VALUES (
      'Splatoon 4v4 Standard',
      'Standard 4-player Splatoon team. Includes rank, weapon class, and playstyle metrics.',
      splatoon_id, admin_id,
      '{"Anchor":{"count":1,"displayName":"Anchor"},"Slayer":{"count":1,"displayName":"Slayer"},"Support":{"count":1,"displayName":"Support"},"Flex":{"count":1,"displayName":"Flex"}}',
      '[
        {"id":"friend_code","label":"Switch Friend Code","type":"text","required":true,"placeholder":"SW-XXXX-XXXX-XXXX"},
        {"id":"rank","label":"Anarchy Series Rank","type":"select","required":true,"options":["C-","C","C+","B-","B","B+","A-","A","A+","S","S+0-9","X"]},
        {"id":"x_power","label":"X Power (if X rank)","type":"number","required":false,"placeholder":"e.g. 2000"},
        {"id":"weapon_class","label":"Main Weapon Class","type":"select","required":true,"options":["Shooter","Roller","Charger","Slosher","Splatling","Brella","Brush","Blaster","Stringer","Splatana"]},
        {"id":"main_weapons","label":"Main Weapons (up to 3)","type":"text","required":true,"placeholder":"e.g. Splattershot Pro, E-liter 4K"},
        {"id":"playstyle","label":"Preferred Role","type":"select","required":true,"options":["Anchor","Slayer","Support","Flex"]},
        {"id":"experience","label":"Competitive/team experience","type":"textarea","required":false}
      ]',
      '{"version":1,"metrics":[
        {"id":"win_rate","label":"Win Rate %","type":"number","unit":"%","description":"Anarchy Series win rate"},
        {"id":"turf_inked","label":"Avg Turf Inked","type":"number","unit":"p","description":"Average turf inked per game"},
        {"id":"availability","label":"Weekly Availability","type":"select","options":["Weekdays only","Weekends only","Flexible","Limited"]}
      ]}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;

  IF cs2_id IS NOT NULL THEN
    INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, custom_fields, settings, is_official, is_featured, is_active)
    VALUES (
      'CS2 5v5 Standard',
      'Standard 5-player CS2 team. Includes rank, role preferences, and performance metrics.',
      cs2_id, admin_id,
      '{"Entry Fragger":{"count":1,"displayName":"Entry Fragger"},"AWPer":{"count":1,"displayName":"AWPer"},"Lurker":{"count":1,"displayName":"Lurker"},"Support":{"count":1,"displayName":"Support"},"IGL":{"count":1,"displayName":"IGL"}}',
      '[
        {"id":"steam_profile","label":"Steam Profile URL or Username","type":"text","required":true},
        {"id":"rank","label":"Premier Rating / Faceit Level","type":"text","required":true,"placeholder":"e.g. 12,000 Premier or Faceit Lvl 8"},
        {"id":"primary_role","label":"Preferred Role","type":"select","required":true,"options":["Entry Fragger","AWPer","Lurker","Support","IGL","Flex"]},
        {"id":"main_maps","label":"Best Maps (up to 3)","type":"text","required":true,"placeholder":"e.g. Mirage, Inferno, Anubis"},
        {"id":"experience","label":"Previous team/competitive experience","type":"textarea","required":false}
      ]',
      '{"version":1,"metrics":[
        {"id":"rating","label":"HLTV Rating / Avg Rating","type":"number","unit":"","description":"Average rating from recent matches (aim for 1.0 scale)"},
        {"id":"kd","label":"K/D Ratio","type":"number","unit":"","description":"Overall K/D ratio"},
        {"id":"hs_pct","label":"Headshot %","type":"number","unit":"%","description":"Overall headshot percentage"},
        {"id":"adr","label":"ADR","type":"number","unit":"","description":"Average Damage per Round"},
        {"id":"availability","label":"Weekly Availability","type":"select","options":["Weekdays only","Weekends only","Flexible","Limited"]}
      ]}',
      TRUE, TRUE, TRUE
    ) ON CONFLICT DO NOTHING;
  END IF;
END $$;
