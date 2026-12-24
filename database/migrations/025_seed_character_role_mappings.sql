-- Migration: Seed Global Character-Role Mappings
-- Date: 2026-01-30

-- ============================================================================
-- Valorant Agent Roles
-- Controllers, Duelists, Initiators, Sentinels
-- ============================================================================

-- Controllers
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Controller', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Astra', 'Brimstone', 'Harbor', 'Omen', 'Viper', 'Clove')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Duelists
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Duelist', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Jett', 'Phoenix', 'Raze', 'Reyna', 'Yoru', 'Neon', 'Iso', 'Waylay')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Initiators
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Initiator', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Breach', 'Fade', 'Gekko', 'KAY/O', 'Skye', 'Sova', 'Tejo', 'Veto')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Sentinels
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Sentinel', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Chamber', 'Cypher', 'Deadlock', 'Killjoy', 'Sage', 'Vyse')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- ============================================================================
-- Overwatch 2 Hero Roles
-- Tank, Damage, Support
-- ============================================================================

-- Tanks
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Tank', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Overwatch 2'
AND gc.character_name IN (
    'D.Va', 'Doomfist', 'Junker Queen', 'Mauga', 'Orisa', 'Ramattra',
    'Reinhardt', 'Roadhog', 'Sigma', 'Winston', 'Wrecking Ball', 'Zarya', 'Hazard'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Damage
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Damage', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Overwatch 2'
AND gc.character_name IN (
    'Ashe', 'Bastion', 'Cassidy', 'Echo', 'Genji', 'Hanzo', 'Junkrat',
    'Mei', 'Pharah', 'Reaper', 'Sojourn', 'Soldier: 76', 'Sombra',
    'Symmetra', 'Torbjörn', 'Tracer', 'Venture', 'Widowmaker', 'Freja', 'Vendetta'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Support
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Overwatch 2'
AND gc.character_name IN (
    'Ana', 'Baptiste', 'Brigitte', 'Illari', 'Juno', 'Kiriko',
    'Lifeweaver', 'Lúcio', 'Mercy', 'Moira', 'Zenyatta'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- ============================================================================
-- League of Legends Champion Roles
-- Top, Jungle, Mid, ADC, Support
-- ============================================================================

-- Top laners (sample - LoL has flexible champion roles)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Top', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'League of Legends'
AND gc.character_name IN (
    'Aatrox', 'Camille', 'Cho''Gath', 'Darius', 'Fiora', 'Gangplank',
    'Garen', 'Gnar', 'Gwen', 'Illaoi', 'Irelia', 'Jax', 'Jayce',
    'Kayle', 'Kennen', 'Kled', 'K''Sante', 'Malphite', 'Mordekaiser',
    'Nasus', 'Ornn', 'Pantheon', 'Poppy', 'Quinn', 'Renekton', 'Riven',
    'Rumble', 'Sett', 'Shen', 'Singed', 'Sion', 'Teemo', 'Trundle',
    'Tryndamere', 'Urgot', 'Volibear', 'Yorick'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Junglers
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Jungle', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'League of Legends'
AND gc.character_name IN (
    'Amumu', 'Bel''Veth', 'Briar', 'Diana', 'Ekko', 'Elise', 'Evelynn',
    'Fiddlesticks', 'Graves', 'Hecarim', 'Ivern', 'Jarvan IV', 'Kayn',
    'Kha''Zix', 'Kindred', 'Lee Sin', 'Lillia', 'Master Yi', 'Naafiri',
    'Nidalee', 'Nocturne', 'Nunu & Willump', 'Olaf', 'Rammus', 'Rek''Sai',
    'Rengar', 'Sejuani', 'Shaco', 'Shyvana', 'Skarner', 'Udyr', 'Vi',
    'Viego', 'Warwick', 'Wukong', 'Xin Zhao', 'Zac'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Mid laners
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Mid', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'League of Legends'
AND gc.character_name IN (
    'Ahri', 'Akali', 'Akshan', 'Anivia', 'Annie', 'Aurelion Sol', 'Aurora',
    'Azir', 'Brand', 'Cassiopeia', 'Corki', 'Fizz', 'Galio', 'Heimerdinger',
    'Hwei', 'Kassadin', 'Katarina', 'LeBlanc', 'Lissandra', 'Lux', 'Malzahar',
    'Neeko', 'Orianna', 'Qiyana', 'Ryze', 'Sylas', 'Syndra', 'Taliyah',
    'Talon', 'Twisted Fate', 'Veigar', 'Vel''Koz', 'Vex', 'Viktor',
    'Vladimir', 'Xerath', 'Yasuo', 'Yone', 'Zed', 'Ziggs', 'Zoe', 'Zyra'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- ADC/Bot laners
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'ADC', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'League of Legends'
AND gc.character_name IN (
    'Aphelios', 'Ashe', 'Caitlyn', 'Draven', 'Ezreal', 'Jhin', 'Jinx',
    'Kai''Sa', 'Kalista', 'Kog''Maw', 'Lucian', 'Miss Fortune', 'Nilah',
    'Samira', 'Senna', 'Sivir', 'Smolder', 'Tristana', 'Twitch', 'Varus',
    'Vayne', 'Xayah', 'Zeri'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Support
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'League of Legends'
AND gc.character_name IN (
    'Alistar', 'Bard', 'Blitzcrank', 'Braum', 'Janna', 'Karma', 'Leona',
    'Lulu', 'Milio', 'Morgana', 'Nami', 'Nautilus', 'Pyke', 'Rakan',
    'Rell', 'Renata Glasc', 'Seraphine', 'Sona', 'Soraka', 'Taric',
    'Thresh', 'Yuumi', 'Zilean'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- ============================================================================
-- Splatoon 3 Weapon Roles
-- Slayer, Support, Anchor, Skirmisher
-- ============================================================================

-- Slayers (aggressive weapons)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Slayer', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Splatoon 3'
AND gc.character_name IN (
    'Splattershot', 'Tentatek Splattershot', 'Sploosh-o-matic', 'Neo Sploosh-o-matic',
    'Splash-o-matic', 'Neo Splash-o-matic', '.52 Gal', '.52 Gal Deco',
    'Splat Dualies', 'Enperry Splat Dualies', 'Dapple Dualies', 'Dapple Dualies Nouveau',
    'Luna Blaster', 'Luna Blaster Neo', 'Clash Blaster', 'Clash Blaster Neo',
    'Carbon Roller', 'Carbon Roller Deco', 'Inkbrush', 'Inkbrush Nouveau',
    'Octobrush', 'Octobrush Nouveau', 'Painbrush', 'Painbrush Nouveau',
    'Splatana Wiper', 'Splatana Wiper Deco'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Support (backline support weapons)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Splatoon 3'
AND gc.character_name IN (
    'Splattershot Jr.', 'Custom Splattershot Jr.', 'Aerospray MG', 'Aerospray RG',
    'N-ZAP ''85', 'N-ZAP ''89', 'Mini Splatling', 'Zink Mini Splatling',
    'Tri-Slosher', 'Tri-Slosher Nouveau', 'Splat Brella', 'Sorella Brella',
    'Undercover Brella', 'Undercover Sorella Brella', 'REEF-LUX 450', 'REEF-LUX 450 Deco'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Anchors (backline weapons)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Anchor', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Splatoon 3'
AND gc.character_name IN (
    'Jet Squelcher', 'Custom Jet Squelcher', 'Splattershot Pro', 'Forge Splattershot Pro',
    '.96 Gal', '.96 Gal Deco', 'Splat Charger', 'Z+F Splat Charger',
    'Splatterscope', 'Z+F Splatterscope', 'E-liter 4K', 'Custom E-liter 4K',
    'E-liter 4K Scope', 'Custom E-liter 4K Scope', 'Bamboozler 14 Mk I', 'Bamboozler 14 Mk II',
    'Goo Tuber', 'Custom Goo Tuber', 'Snipewriter 5H', 'Snipewriter 5B',
    'Heavy Splatling', 'Heavy Splatling Deco', 'Hydra Splatling', 'Custom Hydra Splatling',
    'Ballpoint Splatling', 'Ballpoint Splatling Nouveau',
    'Tri-Stringer', 'Inkline Tri-Stringer', 'Splatana Stamper', 'Splatana Stamper Nouveau',
    'Explosher', 'Custom Explosher'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Skirmishers (midline flex)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Skirmisher', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Splatoon 3'
AND gc.character_name IN (
    'Squeezer', 'Foil Squeezer', 'L-3 Nozzlenose', 'L-3 Nozzlenose D',
    'H-3 Nozzlenose', 'H-3 Nozzlenose D', 'Blaster', 'Custom Blaster',
    'Range Blaster', 'Custom Range Blaster', 'Rapid Blaster', 'Rapid Blaster Deco',
    'Rapid Blaster Pro', 'Rapid Blaster Pro Deco', 'S-BLAST ''91', 'S-BLAST ''92',
    'Splat Roller', 'Krak-On Splat Roller', 'Dynamo Roller', 'Gold Dynamo Roller',
    'Flingza Roller', 'Foil Flingza Roller', 'Big Swig Roller', 'Big Swig Roller Express',
    'Classic Squiffer', 'New Squiffer', 'Slosher', 'Slosher Deco',
    'Sloshing Machine', 'Sloshing Machine Neo', 'Bloblobber', 'Bloblobber Deco',
    'Dread Wringer', 'Dread Wringer D', 'Nautilus 47', 'Nautilus 79',
    'Heavy Edit Splatling', 'Heavy Edit Splatling Nouveau',
    'Glooga Dualies', 'Glooga Dualies Deco', 'Dualie Squelchers', 'Custom Dualie Squelchers',
    'Dark Tetra Dualies', 'Light Tetra Dualies', 'Douser Dualies FF', 'Custom Douser Dualies FF',
    'Tenta Brella', 'Tenta Sorella Brella', 'Recycled Brella 24 Mk I', 'Recycled Brella 24 Mk II',
    'Wellstring V', 'Custom Wellstring V', 'Mint Decavitator', 'Charcoal Decavitator'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- ============================================================================
-- Rainbow Six Siege Operator Roles
-- Attacker, Defender (already in character_type, but adding role flexibility)
-- ============================================================================

-- Hard Breach
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Hard Breach', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Thermite', 'Hibana', 'Ace', 'Maverick')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Soft Breach
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Soft Breach', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Sledge', 'Buck', 'Ash', 'Zofia')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Intel Gathering
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Intel', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('IQ', 'Jackal', 'Dokkaebi', 'Lion', 'Zero', 'Grim', 'Brava')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Support (Attack)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Thatcher', 'Twitch', 'Montagne', 'Finka', 'Osa', 'Sens')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Anchor (Defence)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Anchor', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Doc', 'Rook', 'Echo', 'Maestro', 'Kaid', 'Warden', 'Melusi', 'Thunderbird', 'Azami', 'Solis')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Roamer (Defence)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Roamer', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Jager', 'Bandit', 'Caveira', 'Vigil', 'Ela', 'Alibi', 'Oryx')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Trap/Denial (Defence)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Denial', TRUE
FROM Game g
JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Smoke', 'Mute', 'Castle', 'Frost', 'Lesion', 'Goyo', 'Wamai', 'Aruni', 'Thorn', 'Fenrir', 'Tubarao')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;
