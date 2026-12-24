-- Add game-specific performance metrics to official templates that currently have none.
-- Splatoon 3 (template_id 4) already has metrics and is skipped.
-- metric_weight defaults to 30 (30% metrics, 70% TrueSkill).

-- Valorant Standard 5v5 (template_id 1)
UPDATE TrialTemplate
SET settings = jsonb_set(
  COALESCE(settings, '{"version":1}'::jsonb),
  '{metrics}',
  '[
    {"id":"val_mechanics","name":"Mechanics","roles":[],"weight":3},
    {"id":"val_game_sense","name":"Game Sense","roles":[],"weight":3},
    {"id":"val_communication","name":"Communication","roles":[],"weight":2},
    {"id":"val_duel_rate","name":"Duel Win Rate","roles":["Duelist"],"weight":4},
    {"id":"val_info","name":"Information Gathering","roles":["Initiator"],"weight":4},
    {"id":"val_area","name":"Area Control","roles":["Controller","Sentinel"],"weight":4}
  ]'::jsonb
) || '{"metric_weight":30}'::jsonb
WHERE template_id = 1;

-- Overwatch 2 Standard 5v5 (template_id 2)
UPDATE TrialTemplate
SET settings = jsonb_set(
  COALESCE(settings, '{"version":1}'::jsonb),
  '{metrics}',
  '[
    {"id":"ow_mechanics","name":"Mechanics","roles":[],"weight":3},
    {"id":"ow_game_sense","name":"Game Sense","roles":[],"weight":3},
    {"id":"ow_communication","name":"Communication","roles":[],"weight":2},
    {"id":"ow_space","name":"Space Creation","roles":["Tank"],"weight":4},
    {"id":"ow_kill_pressure","name":"Kill Pressure","roles":["Damage"],"weight":4},
    {"id":"ow_resources","name":"Resource Management","roles":["Support"],"weight":4}
  ]'::jsonb
) || '{"metric_weight":30}'::jsonb
WHERE template_id = 2;

-- League of Legends Standard 5v5 (template_id 3)
UPDATE TrialTemplate
SET settings = jsonb_set(
  COALESCE(settings, '{"version":1}'::jsonb),
  '{metrics}',
  '[
    {"id":"lol_laning","name":"Laning Phase","roles":["ADC","Mid","Top"],"weight":3},
    {"id":"lol_mechanics","name":"Mechanics","roles":["ADC","Mid","Top"],"weight":3},
    {"id":"lol_teamfight","name":"Team Fighting","roles":[],"weight":4},
    {"id":"lol_map_aware","name":"Map Awareness","roles":[],"weight":3},
    {"id":"lol_communication","name":"Communication","roles":[],"weight":2}
  ]'::jsonb
) || '{"metric_weight":30}'::jsonb
WHERE template_id = 3;

-- Rainbow Six Siege Standard 5v5 (template_id 5)
UPDATE TrialTemplate
SET settings = jsonb_set(
  COALESCE(settings, '{"version":1}'::jsonb),
  '{metrics}',
  '[
    {"id":"r6_mechanics","name":"Mechanics","roles":[],"weight":3},
    {"id":"r6_drone","name":"Drone Usage","roles":["Intel","Anchor"],"weight":4},
    {"id":"r6_game_sense","name":"Game Sense","roles":[],"weight":3},
    {"id":"r6_communication","name":"Communication","roles":[],"weight":3},
    {"id":"r6_operator","name":"Operator Knowledge","roles":[],"weight":2}
  ]'::jsonb
) || '{"metric_weight":30}'::jsonb
WHERE template_id = 5;

-- Counter-Strike 2 Standard 5v5 (template_id 6)
UPDATE TrialTemplate
SET settings = jsonb_set(
  COALESCE(settings, '{"version":1}'::jsonb),
  '{metrics}',
  '[
    {"id":"cs_mechanics","name":"Mechanics","roles":["AWPer","Entry Fragger"],"weight":4},
    {"id":"cs_game_sense","name":"Game Sense","roles":[],"weight":3},
    {"id":"cs_communication","name":"Communication","roles":[],"weight":3},
    {"id":"cs_utility","name":"Utility Usage","roles":["Support","IGL"],"weight":4},
    {"id":"cs_clutch","name":"Clutch Ability","roles":[],"weight":2}
  ]'::jsonb
) || '{"metric_weight":30}'::jsonb
WHERE template_id = 6;

-- Rocket League Standard 3v3 (template_id 7)
UPDATE TrialTemplate
SET settings = jsonb_set(
  COALESCE(settings, '{"version":1}'::jsonb),
  '{metrics}',
  '[
    {"id":"rl_mechanics","name":"Mechanics","roles":[],"weight":4},
    {"id":"rl_game_sense","name":"Game Sense","roles":[],"weight":3},
    {"id":"rl_rotation","name":"Rotation","roles":[],"weight":4},
    {"id":"rl_boost","name":"Boost Management","roles":[],"weight":3},
    {"id":"rl_teamplay","name":"Team Play","roles":[],"weight":3}
  ]'::jsonb
) || '{"metric_weight":30}'::jsonb
WHERE template_id = 7;
