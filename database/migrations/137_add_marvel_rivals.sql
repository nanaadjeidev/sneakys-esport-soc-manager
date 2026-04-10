-- Migration: Add Marvel Rivals game and hero roster
-- Date: 2026-04-10

-- ============================================================================
-- Insert Marvel Rivals into Game table
-- ============================================================================
INSERT INTO Game (game_name, image_url, team_size, role_config, supports_characters)
VALUES (
    'Marvel Rivals',
    '/public/gameicons/marvel-rivals.png',
    6,
    '{"Vanguard": 2, "Duelist": 2, "Strategist": 2}',
    TRUE
)
ON CONFLICT (game_name) DO NOTHING;

-- ============================================================================
-- Seed Marvel Rivals hero roster (48 heroes)
-- Vanguards (10), Duelists (28), Strategists (10)
-- character_type stores the role: Vanguard / Duelist / Strategist
-- ============================================================================

INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order) VALUES

-- Vanguards
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Captain America',  'Vanguard',   '/images/icons/marvel_rivals/captain_america.png',  NULL, 1),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Doctor Strange',   'Vanguard',   '/images/icons/marvel_rivals/doctor_strange.png',   NULL, 2),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Groot',            'Vanguard',   '/images/icons/marvel_rivals/groot.png',            NULL, 3),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Hulk',             'Vanguard',   '/images/icons/marvel_rivals/hulk.png',             NULL, 4),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Magneto',          'Vanguard',   '/images/icons/marvel_rivals/magneto.png',          NULL, 5),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Mister Fantastic', 'Vanguard',   '/images/icons/marvel_rivals/mister_fantastic.png', NULL, 6),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Peni Parker',      'Vanguard',   '/images/icons/marvel_rivals/peni_parker.png',      NULL, 7),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'The Thing',        'Vanguard',   '/images/icons/marvel_rivals/the_thing.png',        NULL, 8),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Thor',             'Vanguard',   '/images/icons/marvel_rivals/thor.png',             NULL, 9),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Venom',            'Vanguard',   '/images/icons/marvel_rivals/venom.png',            NULL, 10),

-- Duelists
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Angela',           'Duelist',    '/images/icons/marvel_rivals/angela.png',           NULL, 11),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Black Panther',    'Duelist',    '/images/icons/marvel_rivals/black_panther.png',    NULL, 12),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Black Widow',      'Duelist',    '/images/icons/marvel_rivals/black_widow.png',      NULL, 13),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Blade',            'Duelist',    '/images/icons/marvel_rivals/blade.png',            NULL, 14),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Daredevil',        'Duelist',    '/images/icons/marvel_rivals/daredevil.png',        NULL, 15),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Deadpool',         'Duelist',    '/images/icons/marvel_rivals/deadpool.png',         NULL, 16),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Elsa Bloodstone',  'Duelist',    '/images/icons/marvel_rivals/elsa_bloodstone.png',  NULL, 17),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Emma Frost',       'Duelist',    '/images/icons/marvel_rivals/emma_frost.png',       NULL, 18),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Gambit',           'Duelist',    '/images/icons/marvel_rivals/gambit.png',           NULL, 19),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Hawkeye',          'Duelist',    '/images/icons/marvel_rivals/hawkeye.png',          NULL, 20),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Hela',             'Duelist',    '/images/icons/marvel_rivals/hela.png',             NULL, 21),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Human Torch',      'Duelist',    '/images/icons/marvel_rivals/human_torch.png',      NULL, 22),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Iron Fist',        'Duelist',    '/images/icons/marvel_rivals/iron_fist.png',        NULL, 23),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Iron Man',         'Duelist',    '/images/icons/marvel_rivals/iron_man.png',         NULL, 24),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Magik',            'Duelist',    '/images/icons/marvel_rivals/magik.png',            NULL, 25),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Moon Knight',      'Duelist',    '/images/icons/marvel_rivals/moon_knight.png',      NULL, 26),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Namor',            'Duelist',    '/images/icons/marvel_rivals/namor.png',            NULL, 27),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Phoenix',          'Duelist',    '/images/icons/marvel_rivals/phoenix.png',          NULL, 28),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Psylocke',         'Duelist',    '/images/icons/marvel_rivals/psylocke.png',         NULL, 29),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Rogue',            'Duelist',    '/images/icons/marvel_rivals/rogue.png',            NULL, 30),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Scarlet Witch',    'Duelist',    '/images/icons/marvel_rivals/scarlet_witch.png',    NULL, 31),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Spider-Man',       'Duelist',    '/images/icons/marvel_rivals/spider_man.png',       NULL, 32),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Star-Lord',        'Duelist',    '/images/icons/marvel_rivals/star_lord.png',        NULL, 33),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Storm',            'Duelist',    '/images/icons/marvel_rivals/storm.png',            NULL, 34),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'The Punisher',     'Duelist',    '/images/icons/marvel_rivals/the_punisher.png',     NULL, 35),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'White Fox',        'Duelist',    '/images/icons/marvel_rivals/white_fox.png',        NULL, 36),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Winter Soldier',   'Duelist',    '/images/icons/marvel_rivals/winter_soldier.png',   NULL, 37),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Wolverine',        'Duelist',    '/images/icons/marvel_rivals/wolverine.png',        NULL, 38),

-- Strategists
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Adam Warlock',     'Strategist', '/images/icons/marvel_rivals/adam_warlock.png',     NULL, 39),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Cloak & Dagger',   'Strategist', '/images/icons/marvel_rivals/cloak_and_dagger.png', NULL, 40),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Invisible Woman',  'Strategist', '/images/icons/marvel_rivals/invisible_woman.png',  NULL, 41),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Jeff the Land Shark', 'Strategist', '/images/icons/marvel_rivals/jeff_the_land_shark.png', NULL, 42),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Loki',             'Strategist', '/images/icons/marvel_rivals/loki.png',             NULL, 43),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Luna Snow',        'Strategist', '/images/icons/marvel_rivals/luna_snow.png',        NULL, 44),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Mantis',           'Strategist', '/images/icons/marvel_rivals/mantis.png',           NULL, 45),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Rocket Raccoon',   'Strategist', '/images/icons/marvel_rivals/rocket_raccoon.png',   NULL, 46),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Squirrel Girl',    'Strategist', '/images/icons/marvel_rivals/squirrel_girl.png',    NULL, 47),
((SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals'), 'Ultron',           'Strategist', '/images/icons/marvel_rivals/ultron.png',           NULL, 48)

ON CONFLICT (game_id, character_name) DO NOTHING;
