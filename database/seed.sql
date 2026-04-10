-- ============================================================================
-- Seed Data for University Esports Management Platform
-- ============================================================================
-- This file contains initial data to populate the database with:
-- - Supported games
-- - Sample university (for development/testing)
-- - Sample committee roles
-- - Sample users and teams
-- ============================================================================

-- ============================================================================
-- Insert Games
-- ============================================================================
INSERT INTO Game (game_name, image_url) VALUES
    ('Splatoon 3',        '/public/gameicons/splatoon-3.png'),
    ('Overwatch 2',       '/public/gameicons/overwatch-2.png'),
    ('Valorant',          '/public/gameicons/valorant.png'),
    ('League of Legends', '/public/gameicons/league-of-legends.png'),
    ('Counter-Strike 2',  '/public/gameicons/counter-strike-2.webp'),
    ('Rainbow Six Siege', '/public/gameicons/rainbow-six-siege.png'),
    ('Rocket League',     '/public/gameicons/rocket-league.png'),
    ('Marvel Rivals',     '/public/gameicons/marvel-rivals.png')
ON CONFLICT (game_name) DO UPDATE SET image_url = EXCLUDED.image_url;

-- ============================================================================
-- Sample University (Development/Testing)
-- ============================================================================
-- Remove or modify this in production
INSERT INTO University (uni_name, email_domain, email_domains, logo_url, society_name, url_slug) VALUES
    ('University of Portsmouth', 'myport.ac.uk', ARRAY['myport.ac.uk'], '/logos/Portsmouth.png', 'University of Portsmouth Esports Society', 'university-of-portsmouth')
ON CONFLICT (email_domain) DO NOTHING;

-- ============================================================================
-- Sample Committee Roles for University of Portsmouth
-- ============================================================================
-- These are typical roles for a university esports society
DO $$
DECLARE
    portsmouth_id INTEGER;
BEGIN
    -- Get Portsmouth university ID
    SELECT uni_id INTO portsmouth_id FROM University WHERE email_domain = 'myport.ac.uk';

    -- Insert committee roles if Portsmouth exists
    IF portsmouth_id IS NOT NULL THEN
        INSERT INTO CommitteeRole (role_name, role_order, role_description, uni_id) VALUES
            ('President', 1, 'Overall leadership and strategic direction of the society', portsmouth_id),
            ('Vice President', 2, 'Supports the president and manages day-to-day operations', portsmouth_id),
            ('Treasurer', 3, 'Manages society finances and budgets', portsmouth_id),
            ('Secretary', 4, 'Handles administrative tasks and meeting minutes', portsmouth_id),
            ('Events Coordinator', 5, 'Organizes and manages society events and tournaments', portsmouth_id),
            ('Social Media Manager', 6, 'Manages social media presence and marketing', portsmouth_id),
            ('Welfare Officer', 7, 'Supports member wellbeing and inclusivity', portsmouth_id),
            ('Splatoon Representative', 8, 'Manages Splatoon teams and community', portsmouth_id),
            ('Valorant Representative', 9, 'Manages Valorant teams and community', portsmouth_id),
            ('League Representative', 10, 'Manages League of Legends teams and community', portsmouth_id),
            ('General Committee Member', 99, 'General committee member without specific portfolio', portsmouth_id)
        ON CONFLICT (uni_id, role_name) DO NOTHING;
    END IF;
END $$;

-- ============================================================================
-- Sample Users (Development/Testing)
-- ============================================================================
-- Remove or modify this in production
DO $$
DECLARE
    portsmouth_id INTEGER;
BEGIN
    SELECT uni_id INTO portsmouth_id FROM University WHERE email_domain = 'myport.ac.uk';

    IF portsmouth_id IS NOT NULL THEN
        INSERT INTO "User" (username, display_name, discord_id, university_email, personal_email, uni_id, verified, is_alumni) VALUES
            ('sneaky',  'Sneaky',  '123456789012345678', 'sneaky@myport.ac.uk',  'sneaky.dev@gmail.com',  portsmouth_id, true,  false),
            ('player1', 'Player 1', '111111111111111111', 'player1@myport.ac.uk', 'player1@example.com',  portsmouth_id, true,  false),
            ('player2', 'Player 2', '222222222222222222', 'player2@myport.ac.uk', 'player2@example.com',  portsmouth_id, true,  false),
            ('player3', 'Player 3', '333333333333333333', 'player3@myport.ac.uk', 'player3@example.com',  portsmouth_id, false, false)
        ON CONFLICT (username) DO NOTHING;

    END IF;
END $$;

-- ============================================================================
-- Assign discord user 339866237922181121 (sneakyonnightmode) as President of Portsmouth
-- ============================================================================
DO $$
DECLARE
    target_user_id INTEGER;
    president_role_id INTEGER;
BEGIN
    SELECT user_id INTO target_user_id FROM "User" WHERE discord_id = '339866237922181121';
    SELECT role_id INTO president_role_id FROM CommitteeRole
        WHERE uni_id = (SELECT uni_id FROM University WHERE email_domain = 'myport.ac.uk')
        AND role_name = 'President';

    IF target_user_id IS NOT NULL AND president_role_id IS NOT NULL THEN
        INSERT INTO UserCommitteeRole (user_id, role_id, is_active)
        SELECT target_user_id, president_role_id, true
        WHERE NOT EXISTS (
            SELECT 1 FROM UserCommitteeRole
            WHERE user_id = target_user_id AND role_id = president_role_id AND is_active = true
        );
    END IF;
END $$;

-- ============================================================================
-- Sample Teams (Development/Testing)
-- ============================================================================
DO $$
DECLARE
    portsmouth_id INTEGER;
    splatoon_id INTEGER;
    valorant_id INTEGER;
    league_id INTEGER;
BEGIN
    SELECT uni_id INTO portsmouth_id FROM University WHERE email_domain = 'myport.ac.uk';
    SELECT game_id INTO splatoon_id FROM Game WHERE game_name = 'Splatoon 3';
    SELECT game_id INTO valorant_id FROM Game WHERE game_name = 'Valorant';
    SELECT game_id INTO league_id FROM Game WHERE game_name = 'League of Legends';

    IF portsmouth_id IS NOT NULL THEN
    
        -- Splatoon teams
        IF splatoon_id IS NOT NULL THEN
            INSERT INTO Team (team_name, team_type, uni_id, game_id) VALUES
                ('Portsmouth Krakens A', 'student', portsmouth_id, splatoon_id),
                ('Portsmouth Krakens B', 'student', portsmouth_id, splatoon_id),
                ('Trial Team Alpha', 'student', portsmouth_id, splatoon_id)
            ON CONFLICT (uni_id, game_id, team_name) WHERE is_active = true DO NOTHING;
        END IF;

        -- Valorant teams
        IF valorant_id IS NOT NULL THEN
            INSERT INTO Team (team_name, team_type, uni_id, game_id) VALUES
                ('Portsmouth Defenders', 'student', portsmouth_id, valorant_id),
                ('Trial Team Bravo', 'student', portsmouth_id, valorant_id)
            ON CONFLICT (uni_id, game_id, team_name) WHERE is_active = true DO NOTHING;
        END IF;

        -- League teams
        IF league_id IS NOT NULL THEN
            INSERT INTO Team (team_name, team_type, uni_id, game_id) VALUES
                ('Portsmouth Legends', 'student', portsmouth_id, league_id)
            ON CONFLICT (uni_id, game_id, team_name) WHERE is_active = true DO NOTHING;
        END IF;
    END IF;
END $$;

-- ============================================================================
-- Game Characters (Platform-wide)
-- ============================================================================
-- Characters/agents/weapons/operators for each supported game.
-- Safe to re-run: ON CONFLICT updates icon URLs if they change.

-- Valorant Agents (28)
INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order) VALUES
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Astra', 'Agent', '/images/icons/valorant/astra.png', NULL, 1),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Breach', 'Agent', '/images/icons/valorant/breach.png', NULL, 2),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Brimstone', 'Agent', '/images/icons/valorant/brimstone.png', NULL, 3),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Chamber', 'Agent', '/images/icons/valorant/chamber.png', NULL, 4),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Clove', 'Agent', '/images/icons/valorant/clove.png', NULL, 5),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Cypher', 'Agent', '/images/icons/valorant/cypher.png', NULL, 6),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Deadlock', 'Agent', '/images/icons/valorant/deadlock.png', NULL, 7),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Fade', 'Agent', '/images/icons/valorant/fade.png', NULL, 8),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Gekko', 'Agent', '/images/icons/valorant/gekko.png', NULL, 9),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Harbor', 'Agent', '/images/icons/valorant/harbor.png', NULL, 10),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Iso', 'Agent', '/images/icons/valorant/iso.png', NULL, 11),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Jett', 'Agent', '/images/icons/valorant/jett.png', NULL, 12),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'KAY/O', 'Agent', '/images/icons/valorant/kay_o.png', NULL, 13),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Killjoy', 'Agent', '/images/icons/valorant/killjoy.png', NULL, 14),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Neon', 'Agent', '/images/icons/valorant/neon.png', NULL, 15),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Omen', 'Agent', '/images/icons/valorant/omen.png', NULL, 16),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Phoenix', 'Agent', '/images/icons/valorant/phoenix.png', NULL, 17),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Raze', 'Agent', '/images/icons/valorant/raze.png', NULL, 18),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Reyna', 'Agent', '/images/icons/valorant/reyna.png', NULL, 19),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Sage', 'Agent', '/images/icons/valorant/sage.png', NULL, 20),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Skye', 'Agent', '/images/icons/valorant/skye.png', NULL, 21),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Sova', 'Agent', '/images/icons/valorant/sova.png', NULL, 22),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Tejo', 'Agent', '/images/icons/valorant/tejo.png', NULL, 23),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Veto', 'Agent', '/images/icons/valorant/veto.png', NULL, 24),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Viper', 'Agent', '/images/icons/valorant/viper.png', NULL, 25),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Vyse', 'Agent', '/images/icons/valorant/vyse.png', NULL, 26),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Waylay', 'Agent', '/images/icons/valorant/waylay.png', NULL, 27),
((SELECT game_id FROM Game WHERE game_name = 'Valorant'), 'Yoru', 'Agent', '/images/icons/valorant/yoru.png', NULL, 28)
ON CONFLICT (game_id, character_name) DO UPDATE SET
    icon_url = EXCLUDED.icon_url,
    icon_main_url = EXCLUDED.icon_main_url,
    display_order = EXCLUDED.display_order;

-- Splatoon 3 Weapons (141)
INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order) VALUES
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), '.52 Gal', 'Weapon', '/images/icons/splatoon_3/52_gal.png', '/images/icons/splatoon_3/52_gal_main.png', 29),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), '.52 Gal Deco', 'Weapon', '/images/icons/splatoon_3/52_gal_deco.png', '/images/icons/splatoon_3/52_gal_deco_main.png', 30),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), '.96 Gal', 'Weapon', '/images/icons/splatoon_3/96_gal.png', '/images/icons/splatoon_3/96_gal_main.png', 31),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), '.96 Gal Deco', 'Weapon', '/images/icons/splatoon_3/96_gal_deco.png', '/images/icons/splatoon_3/96_gal_deco_main.png', 32),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Aerospray MG', 'Weapon', '/images/icons/splatoon_3/aerospray_mg.png', '/images/icons/splatoon_3/aerospray_mg_main.png', 33),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Aerospray RG', 'Weapon', '/images/icons/splatoon_3/aerospray_rg.png', '/images/icons/splatoon_3/aerospray_rg_main.png', 34),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splash-o-matic', 'Weapon', '/images/icons/splatoon_3/splash-o-matic.png', '/images/icons/splatoon_3/splash-o-matic_main.png', 35),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Neo Splash-o-matic', 'Weapon', '/images/icons/splatoon_3/neo_splash-o-matic.png', '/images/icons/splatoon_3/neo_splash-o-matic_main.png', 36),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splattershot Jr.', 'Weapon', '/images/icons/splatoon_3/splattershot_jr.png', '/images/icons/splatoon_3/splattershot_jr_main.png', 37),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Splattershot Jr.', 'Weapon', '/images/icons/splatoon_3/custom_splattershot_jr.png', '/images/icons/splatoon_3/custom_splattershot_jr_main.png', 38),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splattershot', 'Weapon', '/images/icons/splatoon_3/splattershot.png', '/images/icons/splatoon_3/splattershot_main.png', 39),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Tentatek Splattershot', 'Weapon', '/images/icons/splatoon_3/tentatek_splattershot.png', '/images/icons/splatoon_3/tentatek_splattershot_main.png', 40),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Hero Shot Replica', 'Weapon', '/images/icons/splatoon_3/hero_shot_replica.png', '/images/icons/splatoon_3/hero_shot_replica_main.png', 41),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Octo Shot Replica', 'Weapon', '/images/icons/splatoon_3/octo_shot_replica.png', '/images/icons/splatoon_3/octo_shot_replica_main.png', 42),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Shot Replica', 'Weapon', '/images/icons/splatoon_3/order_shot_replica.png', '/images/icons/splatoon_3/order_shot_replica_main.png', 43),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splattershot Pro', 'Weapon', '/images/icons/splatoon_3/splattershot_pro.png', '/images/icons/splatoon_3/splattershot_pro_main.png', 44),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Forge Splattershot Pro', 'Weapon', '/images/icons/splatoon_3/forge_splattershot_pro.png', '/images/icons/splatoon_3/forge_splattershot_pro_main.png', 45),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Sploosh-o-matic', 'Weapon', '/images/icons/splatoon_3/sploosh-o-matic.png', '/images/icons/splatoon_3/sploosh-o-matic_main.png', 46),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Neo Sploosh-o-matic', 'Weapon', '/images/icons/splatoon_3/neo_sploosh-o-matic.png', '/images/icons/splatoon_3/neo_sploosh-o-matic_main.png', 47),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'N-ZAP ''85', 'Weapon', '/images/icons/splatoon_3/n-zap_85.png', '/images/icons/splatoon_3/n-zap_85_main.png', 48),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'N-ZAP ''89', 'Weapon', '/images/icons/splatoon_3/n-zap_89.png', '/images/icons/splatoon_3/n-zap_89_main.png', 49),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Jet Squelcher', 'Weapon', '/images/icons/splatoon_3/jet_squelcher.png', '/images/icons/splatoon_3/jet_squelcher_main.png', 50),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Jet Squelcher', 'Weapon', '/images/icons/splatoon_3/custom_jet_squelcher.png', '/images/icons/splatoon_3/custom_jet_squelcher_main.png', 51),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'H-3 Nozzlenose', 'Weapon', '/images/icons/splatoon_3/h-3_nozzlenose.png', '/images/icons/splatoon_3/h-3_nozzlenose_main.png', 52),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'H-3 Nozzlenose D', 'Weapon', '/images/icons/splatoon_3/h-3_nozzlenose_d.png', '/images/icons/splatoon_3/h-3_nozzlenose_d_main.png', 53),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'L-3 Nozzlenose', 'Weapon', '/images/icons/splatoon_3/l-3_nozzlenose.png', '/images/icons/splatoon_3/l-3_nozzlenose_main.png', 54),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'L-3 Nozzlenose D', 'Weapon', '/images/icons/splatoon_3/l-3_nozzlenose_d.png', '/images/icons/splatoon_3/l-3_nozzlenose_d_main.png', 55),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Squeezer', 'Weapon', '/images/icons/splatoon_3/squeezer.png', '/images/icons/splatoon_3/squeezer_main.png', 56),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Foil Squeezer', 'Weapon', '/images/icons/splatoon_3/foil_squeezer.png', '/images/icons/splatoon_3/foil_squeezer_main.png', 57),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Blaster', 'Weapon', '/images/icons/splatoon_3/blaster.png', '/images/icons/splatoon_3/blaster_main.png', 58),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Blaster', 'Weapon', '/images/icons/splatoon_3/custom_blaster.png', '/images/icons/splatoon_3/custom_blaster_main.png', 59),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Clash Blaster', 'Weapon', '/images/icons/splatoon_3/clash_blaster.png', '/images/icons/splatoon_3/clash_blaster_main.png', 60),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Clash Blaster Neo', 'Weapon', '/images/icons/splatoon_3/clash_blaster_neo.png', '/images/icons/splatoon_3/clash_blaster_neo_main.png', 61),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Luna Blaster', 'Weapon', '/images/icons/splatoon_3/luna_blaster.png', '/images/icons/splatoon_3/luna_blaster_main.png', 62),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Luna Blaster Neo', 'Weapon', '/images/icons/splatoon_3/luna_blaster_neo.png', '/images/icons/splatoon_3/luna_blaster_neo_main.png', 63),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Blaster Replica', 'Weapon', '/images/icons/splatoon_3/order_blaster_replica.png', '/images/icons/splatoon_3/order_blaster_replica_main.png', 64),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Range Blaster', 'Weapon', '/images/icons/splatoon_3/range_blaster.png', '/images/icons/splatoon_3/range_blaster_main.png', 65),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Range Blaster', 'Weapon', '/images/icons/splatoon_3/custom_range_blaster.png', '/images/icons/splatoon_3/custom_range_blaster_main.png', 66),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Rapid Blaster', 'Weapon', '/images/icons/splatoon_3/rapid_blaster.png', '/images/icons/splatoon_3/rapid_blaster_main.png', 67),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Rapid Blaster Deco', 'Weapon', '/images/icons/splatoon_3/rapid_blaster_deco.png', '/images/icons/splatoon_3/rapid_blaster_deco_main.png', 68),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Rapid Blaster Pro', 'Weapon', '/images/icons/splatoon_3/rapid_blaster_pro.png', '/images/icons/splatoon_3/rapid_blaster_pro_main.png', 69),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Rapid Blaster Pro Deco', 'Weapon', '/images/icons/splatoon_3/rapid_blaster_pro_deco.png', '/images/icons/splatoon_3/rapid_blaster_pro_deco_main.png', 70),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'S-BLAST ''92', 'Weapon', '/images/icons/splatoon_3/s-blast_92.png', '/images/icons/splatoon_3/s-blast_92_main.png', 71),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'S-BLAST ''91', 'Weapon', '/images/icons/splatoon_3/s-blast_91.png', '/images/icons/splatoon_3/s-blast_91_main.png', 72),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Carbon Roller', 'Weapon', '/images/icons/splatoon_3/carbon_roller.png', '/images/icons/splatoon_3/carbon_roller_main.png', 73),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Carbon Roller Deco', 'Weapon', '/images/icons/splatoon_3/carbon_roller_deco.png', '/images/icons/splatoon_3/carbon_roller_deco_main.png', 74),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splat Roller', 'Weapon', '/images/icons/splatoon_3/splat_roller.png', '/images/icons/splatoon_3/splat_roller_main.png', 75),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Krak-On Splat Roller', 'Weapon', '/images/icons/splatoon_3/krak-on_splat_roller.png', '/images/icons/splatoon_3/krak-on_splat_roller_main.png', 76),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Roller Replica', 'Weapon', '/images/icons/splatoon_3/order_roller_replica.png', '/images/icons/splatoon_3/order_roller_replica_main.png', 77),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Dynamo Roller', 'Weapon', '/images/icons/splatoon_3/dynamo_roller.png', '/images/icons/splatoon_3/dynamo_roller_main.png', 78),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Gold Dynamo Roller', 'Weapon', '/images/icons/splatoon_3/gold_dynamo_roller.png', '/images/icons/splatoon_3/gold_dynamo_roller_main.png', 79),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Flingza Roller', 'Weapon', '/images/icons/splatoon_3/flingza_roller.png', '/images/icons/splatoon_3/flingza_roller_main.png', 80),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Foil Flingza Roller', 'Weapon', '/images/icons/splatoon_3/foil_flingza_roller.png', '/images/icons/splatoon_3/foil_flingza_roller_main.png', 81),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Big Swig Roller', 'Weapon', '/images/icons/splatoon_3/big_swig_roller.png', '/images/icons/splatoon_3/big_swig_roller_main.png', 82),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Big Swig Roller Express', 'Weapon', '/images/icons/splatoon_3/big_swig_roller_express.png', '/images/icons/splatoon_3/big_swig_roller_express_main.png', 83),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Inkbrush', 'Weapon', '/images/icons/splatoon_3/inkbrush.png', '/images/icons/splatoon_3/inkbrush_main.png', 84),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Inkbrush Nouveau', 'Weapon', '/images/icons/splatoon_3/inkbrush_nouveau.png', '/images/icons/splatoon_3/inkbrush_nouveau_main.png', 85),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Octobrush', 'Weapon', '/images/icons/splatoon_3/octobrush.png', '/images/icons/splatoon_3/octobrush_main.png', 86),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Octobrush Nouveau', 'Weapon', '/images/icons/splatoon_3/octobrush_nouveau.png', '/images/icons/splatoon_3/octobrush_nouveau_main.png', 87),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Orderbrush Replica', 'Weapon', '/images/icons/splatoon_3/orderbrush_replica.png', '/images/icons/splatoon_3/orderbrush_replica_main.png', 88),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Painbrush', 'Weapon', '/images/icons/splatoon_3/painbrush.png', '/images/icons/splatoon_3/painbrush_main.png', 89),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Painbrush Nouveau', 'Weapon', '/images/icons/splatoon_3/painbrush_nouveau.png', '/images/icons/splatoon_3/painbrush_nouveau_main.png', 90),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Classic Squiffer', 'Weapon', '/images/icons/splatoon_3/classic_squiffer.png', '/images/icons/splatoon_3/classic_squiffer_main.png', 91),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'New Squiffer', 'Weapon', '/images/icons/splatoon_3/new_squiffer.png', '/images/icons/splatoon_3/new_squiffer_main.png', 92),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splat Charger', 'Weapon', '/images/icons/splatoon_3/splat_charger.png', '/images/icons/splatoon_3/splat_charger_main.png', 93),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Z+F Splat Charger', 'Weapon', '/images/icons/splatoon_3/zf_splat_charger.png', '/images/icons/splatoon_3/zf_splat_charger_main.png', 94),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Charger Replica', 'Weapon', '/images/icons/splatoon_3/order_charger_replica.png', '/images/icons/splatoon_3/order_charger_replica_main.png', 95),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splatterscope', 'Weapon', '/images/icons/splatoon_3/splatterscope.png', '/images/icons/splatoon_3/splatterscope_main.png', 96),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Z+F Splatterscope', 'Weapon', '/images/icons/splatoon_3/zf_splatterscope.png', '/images/icons/splatoon_3/zf_splatterscope_main.png', 97),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'E-liter 4K', 'Weapon', '/images/icons/splatoon_3/e-liter_4k.png', '/images/icons/splatoon_3/e-liter_4k_main.png', 98),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom E-liter 4K', 'Weapon', '/images/icons/splatoon_3/custom_e-liter_4k.png', '/images/icons/splatoon_3/custom_e-liter_4k_main.png', 99),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'E-liter 4K Scope', 'Weapon', '/images/icons/splatoon_3/e-liter_4k_scope.png', '/images/icons/splatoon_3/e-liter_4k_scope_main.png', 100),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom E-liter 4K Scope', 'Weapon', '/images/icons/splatoon_3/custom_e-liter_4k_scope.png', '/images/icons/splatoon_3/custom_e-liter_4k_scope_main.png', 101),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Bamboozler 14 Mk I', 'Weapon', '/images/icons/splatoon_3/bamboozler_14_mk_i.png', '/images/icons/splatoon_3/bamboozler_14_mk_i_main.png', 102),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Bamboozler 14 Mk II', 'Weapon', '/images/icons/splatoon_3/bamboozler_14_mk_ii.png', '/images/icons/splatoon_3/bamboozler_14_mk_ii_main.png', 103),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Goo Tuber', 'Weapon', '/images/icons/splatoon_3/goo_tuber.png', '/images/icons/splatoon_3/goo_tuber_main.png', 104),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Goo Tuber', 'Weapon', '/images/icons/splatoon_3/custom_goo_tuber.png', '/images/icons/splatoon_3/custom_goo_tuber_main.png', 105),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Snipewriter 5H', 'Weapon', '/images/icons/splatoon_3/snipewriter_5h.png', '/images/icons/splatoon_3/snipewriter_5h_main.png', 106),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Snipewriter 5B', 'Weapon', '/images/icons/splatoon_3/snipewriter_5b.png', '/images/icons/splatoon_3/snipewriter_5b_main.png', 107),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Slosher', 'Weapon', '/images/icons/splatoon_3/slosher.png', '/images/icons/splatoon_3/slosher_main.png', 108),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Slosher Deco', 'Weapon', '/images/icons/splatoon_3/slosher_deco.png', '/images/icons/splatoon_3/slosher_deco_main.png', 109),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Tri-Slosher', 'Weapon', '/images/icons/splatoon_3/tri-slosher.png', '/images/icons/splatoon_3/tri-slosher_main.png', 110),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Tri-Slosher Nouveau', 'Weapon', '/images/icons/splatoon_3/tri-slosher_nouveau.png', '/images/icons/splatoon_3/tri-slosher_nouveau_main.png', 111),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Slosher Replica', 'Weapon', '/images/icons/splatoon_3/order_slosher_replica.png', '/images/icons/splatoon_3/order_slosher_replica_main.png', 112),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Sloshing Machine', 'Weapon', '/images/icons/splatoon_3/sloshing_machine.png', '/images/icons/splatoon_3/sloshing_machine_main.png', 113),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Sloshing Machine Neo', 'Weapon', '/images/icons/splatoon_3/sloshing_machine_neo.png', '/images/icons/splatoon_3/sloshing_machine_neo_main.png', 114),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Bloblobber', 'Weapon', '/images/icons/splatoon_3/bloblobber.png', '/images/icons/splatoon_3/bloblobber_main.png', 115),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Bloblobber Deco', 'Weapon', '/images/icons/splatoon_3/bloblobber_deco.png', '/images/icons/splatoon_3/bloblobber_deco_main.png', 116),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Explosher', 'Weapon', '/images/icons/splatoon_3/explosher.png', '/images/icons/splatoon_3/explosher_main.png', 117),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Explosher', 'Weapon', '/images/icons/splatoon_3/custom_explosher.png', '/images/icons/splatoon_3/custom_explosher_main.png', 118),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Dread Wringer', 'Weapon', '/images/icons/splatoon_3/dread_wringer.png', '/images/icons/splatoon_3/dread_wringer_main.png', 119),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Dread Wringer D', 'Weapon', '/images/icons/splatoon_3/dread_wringer_d.png', '/images/icons/splatoon_3/dread_wringer_d_main.png', 120),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Mini Splatling', 'Weapon', '/images/icons/splatoon_3/mini_splatling.png', '/images/icons/splatoon_3/mini_splatling_main.png', 121),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Zink Mini Splatling', 'Weapon', '/images/icons/splatoon_3/zink_mini_splatling.png', '/images/icons/splatoon_3/zink_mini_splatling_main.png', 122),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Heavy Splatling', 'Weapon', '/images/icons/splatoon_3/heavy_splatling.png', '/images/icons/splatoon_3/heavy_splatling_main.png', 123),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Heavy Splatling Deco', 'Weapon', '/images/icons/splatoon_3/heavy_splatling_deco.png', '/images/icons/splatoon_3/heavy_splatling_deco_main.png', 124),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Splatling Replica', 'Weapon', '/images/icons/splatoon_3/order_splatling_replica.png', '/images/icons/splatoon_3/order_splatling_replica_main.png', 125),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Hydra Splatling', 'Weapon', '/images/icons/splatoon_3/hydra_splatling.png', '/images/icons/splatoon_3/hydra_splatling_main.png', 126),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Hydra Splatling', 'Weapon', '/images/icons/splatoon_3/custom_hydra_splatling.png', '/images/icons/splatoon_3/custom_hydra_splatling_main.png', 127),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Ballpoint Splatling', 'Weapon', '/images/icons/splatoon_3/ballpoint_splatling.png', '/images/icons/splatoon_3/ballpoint_splatling_main.png', 128),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Ballpoint Splatling Nouveau', 'Weapon', '/images/icons/splatoon_3/ballpoint_splatling_nouveau.png', '/images/icons/splatoon_3/ballpoint_splatling_nouveau_main.png', 129),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Nautilus 47', 'Weapon', '/images/icons/splatoon_3/nautilus_47.png', '/images/icons/splatoon_3/nautilus_47_main.png', 130),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Nautilus 79', 'Weapon', '/images/icons/splatoon_3/nautilus_79.png', '/images/icons/splatoon_3/nautilus_79_main.png', 131),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Heavy Edit Splatling', 'Weapon', '/images/icons/splatoon_3/heavy_edit_splatling.png', '/images/icons/splatoon_3/heavy_edit_splatling_main.png', 132),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Heavy Edit Splatling Nouveau', 'Weapon', '/images/icons/splatoon_3/heavy_edit_splatling_nouveau.png', '/images/icons/splatoon_3/heavy_edit_splatling_nouveau_main.png', 133),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splat Dualies', 'Weapon', '/images/icons/splatoon_3/splat_dualies.png', '/images/icons/splatoon_3/splat_dualies_main.png', 134),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Enperry Splat Dualies', 'Weapon', '/images/icons/splatoon_3/enperry_splat_dualies.png', '/images/icons/splatoon_3/enperry_splat_dualies_main.png', 135),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Dualie Replicas', 'Weapon', '/images/icons/splatoon_3/order_dualie_replicas.png', '/images/icons/splatoon_3/order_dualie_replicas_main.png', 136),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Dapple Dualies', 'Weapon', '/images/icons/splatoon_3/dapple_dualies.png', '/images/icons/splatoon_3/dapple_dualies_main.png', 137),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Dapple Dualies Nouveau', 'Weapon', '/images/icons/splatoon_3/dapple_dualies_nouveau.png', '/images/icons/splatoon_3/dapple_dualies_nouveau_main.png', 138),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Glooga Dualies', 'Weapon', '/images/icons/splatoon_3/glooga_dualies.png', '/images/icons/splatoon_3/glooga_dualies_main.png', 139),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Glooga Dualies Deco', 'Weapon', '/images/icons/splatoon_3/glooga_dualies_deco.png', '/images/icons/splatoon_3/glooga_dualies_deco_main.png', 140),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Dualie Squelchers', 'Weapon', '/images/icons/splatoon_3/dualie_squelchers.png', '/images/icons/splatoon_3/dualie_squelchers_main.png', 141),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Dualie Squelchers', 'Weapon', '/images/icons/splatoon_3/custom_dualie_squelchers.png', '/images/icons/splatoon_3/custom_dualie_squelchers_main.png', 142),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Dark Tetra Dualies', 'Weapon', '/images/icons/splatoon_3/dark_tetra_dualies.png', '/images/icons/splatoon_3/dark_tetra_dualies_main.png', 143),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Light Tetra Dualies', 'Weapon', '/images/icons/splatoon_3/light_tetra_dualies.png', '/images/icons/splatoon_3/light_tetra_dualies_main.png', 144),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Douser Dualies FF', 'Weapon', '/images/icons/splatoon_3/douser_dualies_ff.png', '/images/icons/splatoon_3/douser_dualies_ff_main.png', 145),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Douser Dualies FF', 'Weapon', '/images/icons/splatoon_3/custom_douser_dualies_ff.png', '/images/icons/splatoon_3/custom_douser_dualies_ff_main.png', 146),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splat Brella', 'Weapon', '/images/icons/splatoon_3/splat_brella.png', '/images/icons/splatoon_3/splat_brella_main.png', 147),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Sorella Brella', 'Weapon', '/images/icons/splatoon_3/sorella_brella.png', '/images/icons/splatoon_3/sorella_brella_main.png', 148),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Brella Replica', 'Weapon', '/images/icons/splatoon_3/order_brella_replica.png', '/images/icons/splatoon_3/order_brella_replica_main.png', 149),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Tenta Brella', 'Weapon', '/images/icons/splatoon_3/tenta_brella.png', '/images/icons/splatoon_3/tenta_brella_main.png', 150),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Tenta Sorella Brella', 'Weapon', '/images/icons/splatoon_3/tenta_sorella_brella.png', '/images/icons/splatoon_3/tenta_sorella_brella_main.png', 151),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Undercover Brella', 'Weapon', '/images/icons/splatoon_3/undercover_brella.png', '/images/icons/splatoon_3/undercover_brella_main.png', 152),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Undercover Sorella Brella', 'Weapon', '/images/icons/splatoon_3/undercover_sorella_brella.png', '/images/icons/splatoon_3/undercover_sorella_brella_main.png', 153),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Recycled Brella 24 Mk I', 'Weapon', '/images/icons/splatoon_3/recycled_brella_24_mk_i.png', '/images/icons/splatoon_3/recycled_brella_24_mk_i_main.png', 154),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Recycled Brella 24 Mk II', 'Weapon', '/images/icons/splatoon_3/recycled_brella_24_mk_ii.png', '/images/icons/splatoon_3/recycled_brella_24_mk_ii_main.png', 155),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Tri-Stringer', 'Weapon', '/images/icons/splatoon_3/tri-stringer.png', '/images/icons/splatoon_3/tri-stringer_main.png', 156),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Inkline Tri-Stringer', 'Weapon', '/images/icons/splatoon_3/inkline_tri-stringer.png', '/images/icons/splatoon_3/inkline_tri-stringer_main.png', 157),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Stringer Replica', 'Weapon', '/images/icons/splatoon_3/order_stringer_replica.png', '/images/icons/splatoon_3/order_stringer_replica_main.png', 158),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'REEF-LUX 450', 'Weapon', '/images/icons/splatoon_3/reef-lux_450.png', '/images/icons/splatoon_3/reef-lux_450_main.png', 159),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'REEF-LUX 450 Deco', 'Weapon', '/images/icons/splatoon_3/reef-lux_450_deco.png', '/images/icons/splatoon_3/reef-lux_450_deco_main.png', 160),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Wellstring V', 'Weapon', '/images/icons/splatoon_3/wellstring_v.png', '/images/icons/splatoon_3/wellstring_v_main.png', 161),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Custom Wellstring V', 'Weapon', '/images/icons/splatoon_3/custom_wellstring_v.png', '/images/icons/splatoon_3/custom_wellstring_v_main.png', 162),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splatana Stamper', 'Weapon', '/images/icons/splatoon_3/splatana_stamper.png', '/images/icons/splatoon_3/splatana_stamper_main.png', 163),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splatana Stamper Nouveau', 'Weapon', '/images/icons/splatoon_3/splatana_stamper_nouveau.png', '/images/icons/splatoon_3/splatana_stamper_nouveau_main.png', 164),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Order Splatana Replica', 'Weapon', '/images/icons/splatoon_3/order_splatana_replica.png', '/images/icons/splatoon_3/order_splatana_replica_main.png', 165),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splatana Wiper', 'Weapon', '/images/icons/splatoon_3/splatana_wiper.png', '/images/icons/splatoon_3/splatana_wiper_main.png', 166),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Splatana Wiper Deco', 'Weapon', '/images/icons/splatoon_3/splatana_wiper_deco.png', '/images/icons/splatoon_3/splatana_wiper_deco_main.png', 167),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Mint Decavitator', 'Weapon', '/images/icons/splatoon_3/mint_decavitator.png', '/images/icons/splatoon_3/mint_decavitator_main.png', 168),
((SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'), 'Charcoal Decavitator', 'Weapon', '/images/icons/splatoon_3/charcoal_decavitator.png', '/images/icons/splatoon_3/charcoal_decavitator_main.png', 169)
ON CONFLICT (game_id, character_name) DO UPDATE SET
    icon_url = EXCLUDED.icon_url,
    icon_main_url = EXCLUDED.icon_main_url,
    display_order = EXCLUDED.display_order;

-- Overwatch 2 Heroes (45)
INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order) VALUES
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Ana', 'Hero', '/images/icons/overwatch/ana.png', NULL, 170),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Ashe', 'Hero', '/images/icons/overwatch/ashe.png', NULL, 171),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Baptiste', 'Hero', '/images/icons/overwatch/baptiste.png', NULL, 172),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Bastion', 'Hero', '/images/icons/overwatch/bastion.png', NULL, 173),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Brigitte', 'Hero', '/images/icons/overwatch/brigitte.png', NULL, 174),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Cassidy', 'Hero', '/images/icons/overwatch/cassidy.png', NULL, 175),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'D.Va', 'Hero', '/images/icons/overwatch/dva.png', NULL, 176),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Doomfist', 'Hero', '/images/icons/overwatch/doomfist.png', NULL, 177),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Echo', 'Hero', '/images/icons/overwatch/echo.png', NULL, 178),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Freja', 'Hero', '/images/icons/overwatch/freja.png', NULL, 179),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Genji', 'Hero', '/images/icons/overwatch/genji.png', NULL, 180),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Hanzo', 'Hero', '/images/icons/overwatch/hanzo.png', NULL, 181),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Hazard', 'Hero', '/images/icons/overwatch/hazard.png', NULL, 182),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Illari', 'Hero', '/images/icons/overwatch/illari.png', NULL, 183),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Junker Queen', 'Hero', '/images/icons/overwatch/junker_queen.png', NULL, 184),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Junkrat', 'Hero', '/images/icons/overwatch/junkrat.png', NULL, 185),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Juno', 'Hero', '/images/icons/overwatch/juno.png', NULL, 186),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Kiriko', 'Hero', '/images/icons/overwatch/kiriko.png', NULL, 187),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Lifeweaver', 'Hero', '/images/icons/overwatch/lifeweaver.png', NULL, 188),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Lúcio', 'Hero', '/images/icons/overwatch/lucio.png', NULL, 189),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Mauga', 'Hero', '/images/icons/overwatch/mauga.png', NULL, 190),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Mei', 'Hero', '/images/icons/overwatch/mei.png', NULL, 191),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Mercy', 'Hero', '/images/icons/overwatch/mercy.png', NULL, 192),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Moira', 'Hero', '/images/icons/overwatch/moira.png', NULL, 193),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Orisa', 'Hero', '/images/icons/overwatch/orisa.png', NULL, 194),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Pharah', 'Hero', '/images/icons/overwatch/pharah.png', NULL, 195),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Ramattra', 'Hero', '/images/icons/overwatch/ramattra.png', NULL, 196),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Reaper', 'Hero', '/images/icons/overwatch/reaper.png', NULL, 197),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Reinhardt', 'Hero', '/images/icons/overwatch/reinhardt.png', NULL, 198),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Roadhog', 'Hero', '/images/icons/overwatch/roadhog.png', NULL, 199),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Sigma', 'Hero', '/images/icons/overwatch/sigma.png', NULL, 200),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Sojourn', 'Hero', '/images/icons/overwatch/sojourn.png', NULL, 201),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Soldier: 76', 'Hero', '/images/icons/overwatch/soldier_76.png', NULL, 202),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Sombra', 'Hero', '/images/icons/overwatch/sombra.png', NULL, 203),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Symmetra', 'Hero', '/images/icons/overwatch/symmetra.png', NULL, 204),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Torbjörn', 'Hero', '/images/icons/overwatch/torbjorn.png', NULL, 205),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Tracer', 'Hero', '/images/icons/overwatch/tracer.png', NULL, 206),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Vendetta', 'Hero', '/images/icons/overwatch/vendetta.png', NULL, 207),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Venture', 'Hero', '/images/icons/overwatch/venture.png', NULL, 208),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Widowmaker', 'Hero', '/images/icons/overwatch/widowmaker.png', NULL, 209),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Winston', 'Hero', '/images/icons/overwatch/winston.png', NULL, 210),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Wrecking Ball', 'Hero', '/images/icons/overwatch/wrecking_ball.png', NULL, 211),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Wuyang', 'Hero', '/images/icons/overwatch/wuyang.png', NULL, 212),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Zarya', 'Hero', '/images/icons/overwatch/zarya.png', NULL, 213),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Zenyatta', 'Hero', '/images/icons/overwatch/zenyatta.png', NULL, 214),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Anran', 'Hero', '/images/icons/overwatch/anran.png', NULL, 457),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Domina', 'Hero', '/images/icons/overwatch/domina.png', NULL, 458),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Emre', 'Hero', '/images/icons/overwatch/emre.png', NULL, 459),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Jetpack Cat', 'Hero', '/images/icons/overwatch/jetpack_cat.png', NULL, 460),
((SELECT game_id FROM Game WHERE game_name = 'Overwatch 2'), 'Mizuki', 'Hero', '/images/icons/overwatch/mizuki.png', NULL, 461)
ON CONFLICT (game_id, character_name) DO UPDATE SET
    icon_url = EXCLUDED.icon_url,
    icon_main_url = EXCLUDED.icon_main_url,
    display_order = EXCLUDED.display_order;

-- League of Legends Champions (172)
INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order) VALUES
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Aatrox', 'Champion', '/images/icons/league/aatrox.png', NULL, 215),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ahri', 'Champion', '/images/icons/league/ahri.png', NULL, 216),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Akali', 'Champion', '/images/icons/league/akali.png', NULL, 217),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Akshan', 'Champion', '/images/icons/league/akshan.png', NULL, 218),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Alistar', 'Champion', '/images/icons/league/alistar.png', NULL, 219),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ambessa', 'Champion', '/images/icons/league/ambessa.png', NULL, 220),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Amumu', 'Champion', '/images/icons/league/amumu.png', NULL, 221),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Anivia', 'Champion', '/images/icons/league/anivia.png', NULL, 222),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Annie', 'Champion', '/images/icons/league/annie.png', NULL, 223),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Aphelios', 'Champion', '/images/icons/league/aphelios.png', NULL, 224),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ashe', 'Champion', '/images/icons/league/ashe.png', NULL, 225),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Aurelion Sol', 'Champion', '/images/icons/league/aurelion_sol.png', NULL, 226),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Aurora', 'Champion', '/images/icons/league/aurora.png', NULL, 227),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Azir', 'Champion', '/images/icons/league/azir.png', NULL, 228),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Bard', 'Champion', '/images/icons/league/bard.png', NULL, 229),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Bel''Veth', 'Champion', '/images/icons/league/belveth.png', NULL, 230),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Blitzcrank', 'Champion', '/images/icons/league/blitzcrank.png', NULL, 231),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Brand', 'Champion', '/images/icons/league/brand.png', NULL, 232),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Braum', 'Champion', '/images/icons/league/braum.png', NULL, 233),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Briar', 'Champion', '/images/icons/league/briar.png', NULL, 234),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Caitlyn', 'Champion', '/images/icons/league/caitlyn.png', NULL, 235),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Camille', 'Champion', '/images/icons/league/camille.png', NULL, 236),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Cassiopeia', 'Champion', '/images/icons/league/cassiopeia.png', NULL, 237),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Cho''Gath', 'Champion', '/images/icons/league/chogath.png', NULL, 238),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Corki', 'Champion', '/images/icons/league/corki.png', NULL, 239),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Darius', 'Champion', '/images/icons/league/darius.png', NULL, 240),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Diana', 'Champion', '/images/icons/league/diana.png', NULL, 241),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Draven', 'Champion', '/images/icons/league/draven.png', NULL, 242),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Dr. Mundo', 'Champion', '/images/icons/league/dr_mundo.png', NULL, 243),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ekko', 'Champion', '/images/icons/league/ekko.png', NULL, 244),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Elise', 'Champion', '/images/icons/league/elise.png', NULL, 245),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Evelynn', 'Champion', '/images/icons/league/evelynn.png', NULL, 246),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ezreal', 'Champion', '/images/icons/league/ezreal.png', NULL, 247),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Fiddlesticks', 'Champion', '/images/icons/league/fiddlesticks.png', NULL, 248),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Fiora', 'Champion', '/images/icons/league/fiora.png', NULL, 249),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Fizz', 'Champion', '/images/icons/league/fizz.png', NULL, 250),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Galio', 'Champion', '/images/icons/league/galio.png', NULL, 251),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Gangplank', 'Champion', '/images/icons/league/gangplank.png', NULL, 252),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Garen', 'Champion', '/images/icons/league/garen.png', NULL, 253),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Gnar', 'Champion', '/images/icons/league/gnar.png', NULL, 254),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Gragas', 'Champion', '/images/icons/league/gragas.png', NULL, 255),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Graves', 'Champion', '/images/icons/league/graves.png', NULL, 256),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Gwen', 'Champion', '/images/icons/league/gwen.png', NULL, 257),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Hecarim', 'Champion', '/images/icons/league/hecarim.png', NULL, 258),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Heimerdinger', 'Champion', '/images/icons/league/heimerdinger.png', NULL, 259),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Hwei', 'Champion', '/images/icons/league/hwei.png', NULL, 260),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Illaoi', 'Champion', '/images/icons/league/illaoi.png', NULL, 261),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Irelia', 'Champion', '/images/icons/league/irelia.png', NULL, 262),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ivern', 'Champion', '/images/icons/league/ivern.png', NULL, 263),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Janna', 'Champion', '/images/icons/league/janna.png', NULL, 264),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Jarvan IV', 'Champion', '/images/icons/league/jarvan_iv.png', NULL, 265),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Jax', 'Champion', '/images/icons/league/jax.png', NULL, 266),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Jayce', 'Champion', '/images/icons/league/jayce.png', NULL, 267),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Jhin', 'Champion', '/images/icons/league/jhin.png', NULL, 268),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Jinx', 'Champion', '/images/icons/league/jinx.png', NULL, 269),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kai''Sa', 'Champion', '/images/icons/league/kaisa.png', NULL, 270),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kalista', 'Champion', '/images/icons/league/kalista.png', NULL, 271),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Karma', 'Champion', '/images/icons/league/karma.png', NULL, 272),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Karthus', 'Champion', '/images/icons/league/karthus.png', NULL, 273),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kassadin', 'Champion', '/images/icons/league/kassadin.png', NULL, 274),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Katarina', 'Champion', '/images/icons/league/katarina.png', NULL, 275),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kayle', 'Champion', '/images/icons/league/kayle.png', NULL, 276),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kayn', 'Champion', '/images/icons/league/kayn.png', NULL, 277),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kennen', 'Champion', '/images/icons/league/kennen.png', NULL, 278),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kha''Zix', 'Champion', '/images/icons/league/khazix.png', NULL, 279),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kindred', 'Champion', '/images/icons/league/kindred.png', NULL, 280),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kled', 'Champion', '/images/icons/league/kled.png', NULL, 281),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Kog''Maw', 'Champion', '/images/icons/league/kogmaw.png', NULL, 282),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'K''Sante', 'Champion', '/images/icons/league/ksante.png', NULL, 283),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'LeBlanc', 'Champion', '/images/icons/league/leblanc.png', NULL, 284),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Lee Sin', 'Champion', '/images/icons/league/lee_sin.png', NULL, 285),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Leona', 'Champion', '/images/icons/league/leona.png', NULL, 286),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Lillia', 'Champion', '/images/icons/league/lillia.png', NULL, 287),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Lissandra', 'Champion', '/images/icons/league/lissandra.png', NULL, 288),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Lucian', 'Champion', '/images/icons/league/lucian.png', NULL, 289),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Lulu', 'Champion', '/images/icons/league/lulu.png', NULL, 290),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Lux', 'Champion', '/images/icons/league/lux.png', NULL, 291),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Malphite', 'Champion', '/images/icons/league/malphite.png', NULL, 292),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Malzahar', 'Champion', '/images/icons/league/malzahar.png', NULL, 293),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Maokai', 'Champion', '/images/icons/league/maokai.png', NULL, 294),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Master Yi', 'Champion', '/images/icons/league/master_yi.png', NULL, 295),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Mel', 'Champion', '/images/icons/league/mel.png', NULL, 296),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Milio', 'Champion', '/images/icons/league/milio.png', NULL, 297),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Miss Fortune', 'Champion', '/images/icons/league/miss_fortune.png', NULL, 298),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Wukong', 'Champion', '/images/icons/league/wukong.png', NULL, 299),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Mordekaiser', 'Champion', '/images/icons/league/mordekaiser.png', NULL, 300),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Morgana', 'Champion', '/images/icons/league/morgana.png', NULL, 301),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Naafiri', 'Champion', '/images/icons/league/naafiri.png', NULL, 302),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Nami', 'Champion', '/images/icons/league/nami.png', NULL, 303),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Nasus', 'Champion', '/images/icons/league/nasus.png', NULL, 304),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Nautilus', 'Champion', '/images/icons/league/nautilus.png', NULL, 305),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Neeko', 'Champion', '/images/icons/league/neeko.png', NULL, 306),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Nidalee', 'Champion', '/images/icons/league/nidalee.png', NULL, 307),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Nilah', 'Champion', '/images/icons/league/nilah.png', NULL, 308),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Nocturne', 'Champion', '/images/icons/league/nocturne.png', NULL, 309),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Nunu & Willump', 'Champion', '/images/icons/league/nunu_&_willump.png', NULL, 310),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Olaf', 'Champion', '/images/icons/league/olaf.png', NULL, 311),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Orianna', 'Champion', '/images/icons/league/orianna.png', NULL, 312),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ornn', 'Champion', '/images/icons/league/ornn.png', NULL, 313),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Pantheon', 'Champion', '/images/icons/league/pantheon.png', NULL, 314),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Poppy', 'Champion', '/images/icons/league/poppy.png', NULL, 315),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Pyke', 'Champion', '/images/icons/league/pyke.png', NULL, 316),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Qiyana', 'Champion', '/images/icons/league/qiyana.png', NULL, 317),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Quinn', 'Champion', '/images/icons/league/quinn.png', NULL, 318),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Rakan', 'Champion', '/images/icons/league/rakan.png', NULL, 319),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Rammus', 'Champion', '/images/icons/league/rammus.png', NULL, 320),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Rek''Sai', 'Champion', '/images/icons/league/reksai.png', NULL, 321),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Rell', 'Champion', '/images/icons/league/rell.png', NULL, 322),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Renata Glasc', 'Champion', '/images/icons/league/renata_glasc.png', NULL, 323),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Renekton', 'Champion', '/images/icons/league/renekton.png', NULL, 324),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Rengar', 'Champion', '/images/icons/league/rengar.png', NULL, 325),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Riven', 'Champion', '/images/icons/league/riven.png', NULL, 326),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Rumble', 'Champion', '/images/icons/league/rumble.png', NULL, 327),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ryze', 'Champion', '/images/icons/league/ryze.png', NULL, 328),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Samira', 'Champion', '/images/icons/league/samira.png', NULL, 329),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Sejuani', 'Champion', '/images/icons/league/sejuani.png', NULL, 330),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Senna', 'Champion', '/images/icons/league/senna.png', NULL, 331),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Seraphine', 'Champion', '/images/icons/league/seraphine.png', NULL, 332),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Sett', 'Champion', '/images/icons/league/sett.png', NULL, 333),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Shaco', 'Champion', '/images/icons/league/shaco.png', NULL, 334),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Shen', 'Champion', '/images/icons/league/shen.png', NULL, 335),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Shyvana', 'Champion', '/images/icons/league/shyvana.png', NULL, 336),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Singed', 'Champion', '/images/icons/league/singed.png', NULL, 337),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Sion', 'Champion', '/images/icons/league/sion.png', NULL, 338),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Sivir', 'Champion', '/images/icons/league/sivir.png', NULL, 339),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Skarner', 'Champion', '/images/icons/league/skarner.png', NULL, 340),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Smolder', 'Champion', '/images/icons/league/smolder.png', NULL, 341),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Sona', 'Champion', '/images/icons/league/sona.png', NULL, 342),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Soraka', 'Champion', '/images/icons/league/soraka.png', NULL, 343),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Swain', 'Champion', '/images/icons/league/swain.png', NULL, 344),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Sylas', 'Champion', '/images/icons/league/sylas.png', NULL, 345),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Syndra', 'Champion', '/images/icons/league/syndra.png', NULL, 346),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Tahm Kench', 'Champion', '/images/icons/league/tahm_kench.png', NULL, 347),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Taliyah', 'Champion', '/images/icons/league/taliyah.png', NULL, 348),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Talon', 'Champion', '/images/icons/league/talon.png', NULL, 349),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Taric', 'Champion', '/images/icons/league/taric.png', NULL, 350),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Teemo', 'Champion', '/images/icons/league/teemo.png', NULL, 351),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Thresh', 'Champion', '/images/icons/league/thresh.png', NULL, 352),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Tristana', 'Champion', '/images/icons/league/tristana.png', NULL, 353),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Trundle', 'Champion', '/images/icons/league/trundle.png', NULL, 354),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Tryndamere', 'Champion', '/images/icons/league/tryndamere.png', NULL, 355),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Twisted Fate', 'Champion', '/images/icons/league/twisted_fate.png', NULL, 356),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Twitch', 'Champion', '/images/icons/league/twitch.png', NULL, 357),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Udyr', 'Champion', '/images/icons/league/udyr.png', NULL, 358),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Urgot', 'Champion', '/images/icons/league/urgot.png', NULL, 359),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Varus', 'Champion', '/images/icons/league/varus.png', NULL, 360),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Vayne', 'Champion', '/images/icons/league/vayne.png', NULL, 361),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Veigar', 'Champion', '/images/icons/league/veigar.png', NULL, 362),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Vel''Koz', 'Champion', '/images/icons/league/velkoz.png', NULL, 363),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Vex', 'Champion', '/images/icons/league/vex.png', NULL, 364),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Vi', 'Champion', '/images/icons/league/vi.png', NULL, 365),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Viego', 'Champion', '/images/icons/league/viego.png', NULL, 366),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Viktor', 'Champion', '/images/icons/league/viktor.png', NULL, 367),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Vladimir', 'Champion', '/images/icons/league/vladimir.png', NULL, 368),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Volibear', 'Champion', '/images/icons/league/volibear.png', NULL, 369),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Warwick', 'Champion', '/images/icons/league/warwick.png', NULL, 370),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Xayah', 'Champion', '/images/icons/league/xayah.png', NULL, 371),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Xerath', 'Champion', '/images/icons/league/xerath.png', NULL, 372),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Xin Zhao', 'Champion', '/images/icons/league/xin_zhao.png', NULL, 373),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Yasuo', 'Champion', '/images/icons/league/yasuo.png', NULL, 374),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Yone', 'Champion', '/images/icons/league/yone.png', NULL, 375),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Yorick', 'Champion', '/images/icons/league/yorick.png', NULL, 376),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Yunara', 'Champion', '/images/icons/league/yunara.png', NULL, 377),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Yuumi', 'Champion', '/images/icons/league/yuumi.png', NULL, 378),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Zaahen', 'Champion', '/images/icons/league/zaahen.png', NULL, 379),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Zac', 'Champion', '/images/icons/league/zac.png', NULL, 380),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Zed', 'Champion', '/images/icons/league/zed.png', NULL, 381),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Zeri', 'Champion', '/images/icons/league/zeri.png', NULL, 382),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Ziggs', 'Champion', '/images/icons/league/ziggs.png', NULL, 383),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Zilean', 'Champion', '/images/icons/league/zilean.png', NULL, 384),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Zoe', 'Champion', '/images/icons/league/zoe.png', NULL, 385),
((SELECT game_id FROM Game WHERE game_name = 'League of Legends'), 'Zyra', 'Champion', '/images/icons/league/zyra.png', NULL, 386)
ON CONFLICT (game_id, character_name) DO UPDATE SET
    icon_url = EXCLUDED.icon_url,
    icon_main_url = EXCLUDED.icon_main_url,
    display_order = EXCLUDED.display_order;

-- Rainbow Six Siege Operators (70)
INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order) VALUES
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Sledge', 'Operator', '/images/icons/siege/sledge.png', NULL, 387),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Thatcher', 'Operator', '/images/icons/siege/thatcher.png', NULL, 388),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Ash', 'Operator', '/images/icons/siege/ash.png', NULL, 389),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Thermite', 'Operator', '/images/icons/siege/thermite.png', NULL, 390),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Twitch', 'Operator', '/images/icons/siege/twitch.png', NULL, 391),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Montagne', 'Operator', '/images/icons/siege/montagne.png', NULL, 392),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Glaz', 'Operator', '/images/icons/siege/glaz.png', NULL, 393),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Fuze', 'Operator', '/images/icons/siege/fuze.png', NULL, 394),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Blitz', 'Operator', '/images/icons/siege/blitz.png', NULL, 395),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'IQ', 'Operator', '/images/icons/siege/iq.png', NULL, 396),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Buck', 'Operator', '/images/icons/siege/buck.png', NULL, 397),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Blackbeard', 'Operator', '/images/icons/siege/blackbeard.png', NULL, 398),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Capitao', 'Operator', '/images/icons/siege/capitao.png', NULL, 399),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Hibana', 'Operator', '/images/icons/siege/hibana.png', NULL, 400),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Jackal', 'Operator', '/images/icons/siege/jackal.png', NULL, 401),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Ying', 'Operator', '/images/icons/siege/ying.png', NULL, 402),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Zofia', 'Operator', '/images/icons/siege/zofia.png', NULL, 403),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Dokkaebi', 'Operator', '/images/icons/siege/dokkaebi.png', NULL, 404),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Lion', 'Operator', '/images/icons/siege/lion.png', NULL, 405),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Finka', 'Operator', '/images/icons/siege/finka.png', NULL, 406),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Maverick', 'Operator', '/images/icons/siege/maverick.png', NULL, 407),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Nomad', 'Operator', '/images/icons/siege/nomad.png', NULL, 408),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Gridlock', 'Operator', '/images/icons/siege/gridlock.png', NULL, 409),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Nokk', 'Operator', '/images/icons/siege/nokk.png', NULL, 410),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Amaru', 'Operator', '/images/icons/siege/amaru.png', NULL, 411),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Kali', 'Operator', '/images/icons/siege/kali.png', NULL, 412),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Iana', 'Operator', '/images/icons/siege/iana.png', NULL, 413),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Ace', 'Operator', '/images/icons/siege/ace.png', NULL, 414),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Zero', 'Operator', '/images/icons/siege/zero.png', NULL, 415),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Flores', 'Operator', '/images/icons/siege/flores.png', NULL, 416),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Osa', 'Operator', '/images/icons/siege/osa.png', NULL, 417),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Sens', 'Operator', '/images/icons/siege/sens.png', NULL, 418),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Grim', 'Operator', '/images/icons/siege/grim.png', NULL, 419),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Brava', 'Operator', '/images/icons/siege/brava.png', NULL, 420),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Ram', 'Operator', '/images/icons/siege/ram.png', NULL, 421),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Deimos', 'Operator', '/images/icons/siege/deimos.png', NULL, 422),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Striker', 'Operator', '/images/icons/siege/striker.png', NULL, 423),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Smoke', 'Operator', '/images/icons/siege/smoke.png', NULL, 424),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Mute', 'Operator', '/images/icons/siege/mute.png', NULL, 425),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Castle', 'Operator', '/images/icons/siege/castle.png', NULL, 426),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Pulse', 'Operator', '/images/icons/siege/pulse.png', NULL, 427),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Doc', 'Operator', '/images/icons/siege/doc.png', NULL, 428),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Rook', 'Operator', '/images/icons/siege/rook.png', NULL, 429),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Jager', 'Operator', '/images/icons/siege/jager.png', NULL, 430),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Bandit', 'Operator', '/images/icons/siege/bandit.png', NULL, 431),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Frost', 'Operator', '/images/icons/siege/frost.png', NULL, 432),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Valkyrie', 'Operator', '/images/icons/siege/valkyrie.png', NULL, 433),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Caveira', 'Operator', '/images/icons/siege/caveira.png', NULL, 434),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Echo', 'Operator', '/images/icons/siege/echo.png', NULL, 435),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Mira', 'Operator', '/images/icons/siege/mira.png', NULL, 436),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Lesion', 'Operator', '/images/icons/siege/lesion.png', NULL, 437),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Ela', 'Operator', '/images/icons/siege/ela.png', NULL, 438),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Vigil', 'Operator', '/images/icons/siege/vigil.png', NULL, 439),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Maestro', 'Operator', '/images/icons/siege/maestro.png', NULL, 440),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Alibi', 'Operator', '/images/icons/siege/alibi.png', NULL, 441),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Clash', 'Operator', '/images/icons/siege/clash.png', NULL, 442),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Kaid', 'Operator', '/images/icons/siege/kaid.png', NULL, 443),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Mozzie', 'Operator', '/images/icons/siege/mozzie.png', NULL, 444),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Warden', 'Operator', '/images/icons/siege/warden.png', NULL, 445),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Goyo', 'Operator', '/images/icons/siege/goyo.png', NULL, 446),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Wamai', 'Operator', '/images/icons/siege/wamai.png', NULL, 447),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Oryx', 'Operator', '/images/icons/siege/oryx.png', NULL, 448),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Melusi', 'Operator', '/images/icons/siege/melusi.png', NULL, 449),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Aruni', 'Operator', '/images/icons/siege/aruni.png', NULL, 450),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Thunderbird', 'Operator', '/images/icons/siege/thunderbird.png', NULL, 451),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Thorn', 'Operator', '/images/icons/siege/thorn.png', NULL, 452),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Azami', 'Operator', '/images/icons/siege/azami.png', NULL, 453),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Solis', 'Operator', '/images/icons/siege/solis.png', NULL, 454),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Fenrir', 'Operator', '/images/icons/siege/fenrir.png', NULL, 455),
((SELECT game_id FROM Game WHERE game_name = 'Rainbow Six Siege'), 'Tubarao', 'Operator', '/images/icons/siege/tubarao.png', NULL, 456)
ON CONFLICT (game_id, character_name) DO UPDATE SET
    icon_url = EXCLUDED.icon_url,
    icon_main_url = EXCLUDED.icon_main_url,
    display_order = EXCLUDED.display_order;

-- ============================================================================
-- Character Role Mappings (Platform-wide)
-- ============================================================================
-- Global character-to-role mappings for each game.
-- Safe to re-run: ON CONFLICT DO NOTHING skips existing mappings.

-- Valorant: Controllers
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Controller', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Astra', 'Brimstone', 'Harbor', 'Omen', 'Viper', 'Clove')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Valorant: Duelists
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Duelist', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Jett', 'Phoenix', 'Raze', 'Reyna', 'Yoru', 'Neon', 'Iso', 'Waylay')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Valorant: Initiators
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Initiator', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Breach', 'Fade', 'Gekko', 'KAY/O', 'Skye', 'Sova', 'Tejo', 'Veto')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Valorant: Sentinels
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Sentinel', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Valorant'
AND gc.character_name IN ('Chamber', 'Cypher', 'Deadlock', 'Killjoy', 'Sage', 'Vyse')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Overwatch 2: Tanks
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Tank', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Overwatch 2'
AND gc.character_name IN (
    'D.Va', 'Doomfist', 'Junker Queen', 'Mauga', 'Orisa', 'Ramattra',
    'Reinhardt', 'Roadhog', 'Sigma', 'Winston', 'Wrecking Ball', 'Zarya', 'Hazard'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Overwatch 2: Damage
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Damage', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Overwatch 2'
AND gc.character_name IN (
    'Ashe', 'Bastion', 'Cassidy', 'Echo', 'Genji', 'Hanzo', 'Junkrat',
    'Mei', 'Pharah', 'Reaper', 'Sojourn', 'Soldier: 76', 'Sombra',
    'Symmetra', 'Torbjörn', 'Tracer', 'Venture', 'Widowmaker', 'Freja', 'Vendetta',
    'Emre', 'Jetpack Cat'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Overwatch 2: Support
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Overwatch 2'
AND gc.character_name IN (
    'Ana', 'Baptiste', 'Brigitte', 'Illari', 'Juno', 'Kiriko',
    'Lifeweaver', 'Lúcio', 'Mercy', 'Moira', 'Zenyatta', 'Anran', 'Mizuki', 'Domina'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- League of Legends: Top
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Top', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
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

-- League of Legends: Jungle
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Jungle', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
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

-- League of Legends: Mid
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Mid', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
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

-- League of Legends: ADC
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'ADC', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'League of Legends'
AND gc.character_name IN (
    'Aphelios', 'Ashe', 'Caitlyn', 'Draven', 'Ezreal', 'Jhin', 'Jinx',
    'Kai''Sa', 'Kalista', 'Kog''Maw', 'Lucian', 'Miss Fortune', 'Nilah',
    'Samira', 'Senna', 'Sivir', 'Smolder', 'Tristana', 'Twitch', 'Varus',
    'Vayne', 'Xayah', 'Zeri'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- League of Legends: Support
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'League of Legends'
AND gc.character_name IN (
    'Alistar', 'Bard', 'Blitzcrank', 'Braum', 'Janna', 'Karma', 'Leona',
    'Lulu', 'Milio', 'Morgana', 'Nami', 'Nautilus', 'Pyke', 'Rakan',
    'Rell', 'Renata Glasc', 'Seraphine', 'Sona', 'Soraka', 'Taric',
    'Thresh', 'Yuumi', 'Zilean'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Splatoon 3: Slayers
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Slayer', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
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

-- Splatoon 3: Support
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Splatoon 3'
AND gc.character_name IN (
    'Splattershot Jr.', 'Custom Splattershot Jr.', 'Aerospray MG', 'Aerospray RG',
    'N-ZAP ''85', 'N-ZAP ''89', 'Mini Splatling', 'Zink Mini Splatling',
    'Tri-Slosher', 'Tri-Slosher Nouveau', 'Splat Brella', 'Sorella Brella',
    'Undercover Brella', 'Undercover Sorella Brella', 'REEF-LUX 450', 'REEF-LUX 450 Deco'
)
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Splatoon 3: Anchors
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Anchor', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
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

-- Splatoon 3: Skirmishers
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Skirmisher', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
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

-- Rainbow Six Siege: Hard Breach (Attack)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Hard Breach', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Thermite', 'Hibana', 'Ace', 'Maverick')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Rainbow Six Siege: Soft Breach (Attack)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Soft Breach', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Sledge', 'Buck', 'Ash', 'Zofia')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Rainbow Six Siege: Intel (Attack)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Intel', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('IQ', 'Jackal', 'Dokkaebi', 'Lion', 'Zero', 'Grim', 'Brava')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Rainbow Six Siege: Support (Attack)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Support', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Thatcher', 'Twitch', 'Montagne', 'Finka', 'Osa', 'Sens')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Rainbow Six Siege: Anchor (Defence)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Anchor', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Doc', 'Rook', 'Echo', 'Maestro', 'Kaid', 'Warden', 'Melusi', 'Thunderbird', 'Azami', 'Solis')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Rainbow Six Siege: Roamer (Defence)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Roamer', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Jager', 'Bandit', 'Caveira', 'Vigil', 'Ela', 'Alibi', 'Oryx')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- Rainbow Six Siege: Denial (Defence)
INSERT INTO GameCharacterRole (game_id, character_id, role_name, is_primary)
SELECT g.game_id, gc.character_id, 'Denial', TRUE
FROM Game g JOIN GameCharacter gc ON gc.game_id = g.game_id
WHERE g.game_name = 'Rainbow Six Siege'
AND gc.character_name IN ('Smoke', 'Mute', 'Castle', 'Frost', 'Lesion', 'Goyo', 'Wamai', 'Aruni', 'Thorn', 'Fenrir', 'Tubarao')
ON CONFLICT ON CONSTRAINT uq_character_role_per_game DO NOTHING;

-- ============================================================================
-- Base Trial Templates (Platform-wide, featured)
-- ============================================================================
-- One standard featured template per game.
-- Uses the first platform admin if one exists, otherwise the first user.
DO $$
DECLARE
    creator_id INTEGER;
    valorant_id INTEGER;
    ow2_id     INTEGER;
    lol_id     INTEGER;
    splatoon_id INTEGER;
    r6s_id     INTEGER;
    cs2_id     INTEGER;
    rl_id      INTEGER;
BEGIN
    -- Prefer platform admin; fall back to first user
    SELECT user_id INTO creator_id FROM "User"
    WHERE is_platform_admin = TRUE ORDER BY user_id ASC LIMIT 1;
    IF creator_id IS NULL THEN
        SELECT user_id INTO creator_id FROM "User" ORDER BY user_id ASC LIMIT 1;
    END IF;
    IF creator_id IS NULL THEN
        RAISE NOTICE 'No users found — skipping base template seed';
        RETURN;
    END IF;

    SELECT game_id INTO valorant_id  FROM Game WHERE game_name = 'Valorant';
    SELECT game_id INTO ow2_id       FROM Game WHERE game_name = 'Overwatch 2';
    SELECT game_id INTO lol_id       FROM Game WHERE game_name = 'League of Legends';
    SELECT game_id INTO splatoon_id  FROM Game WHERE game_name = 'Splatoon 3';
    SELECT game_id INTO r6s_id       FROM Game WHERE game_name = 'Rainbow Six Siege';
    SELECT game_id INTO cs2_id       FROM Game WHERE game_name = 'Counter-Strike 2';
    SELECT game_id INTO rl_id        FROM Game WHERE game_name = 'Rocket League';

    -- Valorant: Standard 5v5
    IF valorant_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM TrialTemplate WHERE template_name = 'Valorant Standard 5v5' AND game_id = valorant_id
    ) THEN
        INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_featured)
        VALUES (
            'Valorant Standard 5v5',
            'Standard competitive 5v5 format: 1 Controller, 2 Duelists, 1 Initiator, 1 Sentinel.',
            valorant_id, creator_id,
            '{"Controller": 1, "Duelist": 2, "Initiator": 1, "Sentinel": 1}',
            TRUE
        );
    END IF;

    -- Overwatch 2: Standard 5v5
    IF ow2_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM TrialTemplate WHERE template_name = 'Overwatch 2 Standard 5v5' AND game_id = ow2_id
    ) THEN
        INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_featured)
        VALUES (
            'Overwatch 2 Standard 5v5',
            'Standard competitive 5v5 format: 1 Tank, 2 Damage, 2 Support.',
            ow2_id, creator_id,
            '{"Tank": 1, "Damage": 2, "Support": 2}',
            TRUE
        );
    END IF;

    -- League of Legends: Standard 5v5
    IF lol_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM TrialTemplate WHERE template_name = 'League of Legends Standard 5v5' AND game_id = lol_id
    ) THEN
        INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_featured)
        VALUES (
            'League of Legends Standard 5v5',
            'Standard competitive 5v5 format: Top, Jungle, Mid, ADC, Support.',
            lol_id, creator_id,
            '{"Top": 1, "Jungle": 1, "Mid": 1, "ADC": 1, "Support": 1}',
            TRUE
        );
    END IF;

    -- Splatoon 3: Standard 4v4
    IF splatoon_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM TrialTemplate WHERE template_name = 'Splatoon 3 Standard 4v4' AND game_id = splatoon_id
    ) THEN
        INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_featured)
        VALUES (
            'Splatoon 3 Standard 4v4',
            'Standard competitive 4v4 format: 2 Slayers, 1 Anchor, 1 Support.',
            splatoon_id, creator_id,
            '{"Slayer": 2, "Anchor": 1, "Support": 1}',
            TRUE
        );
    END IF;

    -- Rainbow Six Siege: Standard 5v5
    IF r6s_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM TrialTemplate WHERE template_name = 'Rainbow Six Siege Standard 5v5' AND game_id = r6s_id
    ) THEN
        INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_featured)
        VALUES (
            'Rainbow Six Siege Standard 5v5',
            'Standard competitive 5v5 format with common operator roles.',
            r6s_id, creator_id,
            '{"Hard Breach": 1, "Soft Breach": 1, "Intel": 1, "Roamer": 1, "Anchor": 1}',
            TRUE
        );
    END IF;

    -- Counter-Strike 2: Standard 5v5
    IF cs2_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM TrialTemplate WHERE template_name = 'Counter-Strike 2 Standard 5v5' AND game_id = cs2_id
    ) THEN
        INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_featured)
        VALUES (
            'Counter-Strike 2 Standard 5v5',
            'Standard competitive 5v5 format: 2 Entry Fraggers, 1 AWPer, 1 Support, 1 IGL.',
            cs2_id, creator_id,
            '{"Entry Fragger": 2, "AWPer": 1, "Support": 1, "IGL": 1}',
            TRUE
        );
    END IF;

    -- Rocket League: Standard 3v3
    IF rl_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM TrialTemplate WHERE template_name = 'Rocket League Standard 3v3' AND game_id = rl_id
    ) THEN
        INSERT INTO TrialTemplate (template_name, template_description, game_id, created_by, custom_role_config, is_featured)
        VALUES (
            'Rocket League Standard 3v3',
            'Standard competitive 3v3 format.',
            rl_id, creator_id,
            '{"Flex": 3}',
            TRUE
        );
    END IF;
END $$;

-- ============================================================================
-- Verification Query
-- ============================================================================
-- Uncomment to see counts after seeding

-- SELECT 'Games' as table_name, COUNT(*) as count FROM Game
-- UNION ALL
-- SELECT 'Universities', COUNT(*) FROM University
-- UNION ALL
-- SELECT 'Users', COUNT(*) FROM "User"
-- UNION ALL
-- SELECT 'Committee Roles', COUNT(*) FROM CommitteeRole
-- UNION ALL
-- SELECT 'Teams', COUNT(*) FROM Team;
