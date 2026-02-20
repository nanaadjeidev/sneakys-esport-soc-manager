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
    ('Rocket League',     '/public/gameicons/rocket-league.png')
ON CONFLICT (game_name) DO UPDATE SET image_url = EXCLUDED.image_url;

-- ============================================================================
-- Sample University (Development/Testing)
-- ============================================================================
-- Remove or modify this in production
INSERT INTO University (uni_name, email_domain, logo_url, society_name) VALUES
    ('University of Portsmouth', 'myport.ac.uk', '/logos/Portsmouth.png', 'University of Portsmouth Esports Society')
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
            ('sneaky', 'Sneaky', '123456789012345678', 'sneaky@myport.ac.uk', 'sneaky.dev@gmail.com', portsmouth_id, true, false),
            ('player1', 'Alice Johnson', '234567890123456789', 'alice.johnson@myport.ac.uk', 'alice.j@outlook.com', portsmouth_id, true, false),
            ('player2', 'Bob Smith', '345678901234567890', 'bob.smith@myport.ac.uk', NULL, portsmouth_id, true, false),
            ('player3', 'Charlie Davis', '456789012345678901', 'charlie.davis@myport.ac.uk', 'charlie.d@yahoo.com', portsmouth_id, false, false),
            ('alumni1', 'David Wilson', '567890123456789012', 'david.wilson@myport.ac.uk', 'david.wilson@protonmail.com', portsmouth_id, true, true)
        ON CONFLICT (username) DO NOTHING;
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
                ('Portsmouth Krakens A', 'main', portsmouth_id, splatoon_id),
                ('Portsmouth Krakens B', 'academy', portsmouth_id, splatoon_id),
                ('Trial Team Alpha', 'trial', portsmouth_id, splatoon_id)
            ON CONFLICT (uni_id, game_id, team_name) DO NOTHING;
        END IF;

        -- Valorant teams
        IF valorant_id IS NOT NULL THEN
            INSERT INTO Team (team_name, team_type, uni_id, game_id) VALUES
                ('Portsmouth Defenders', 'main', portsmouth_id, valorant_id),
                ('Trial Team Bravo', 'trial', portsmouth_id, valorant_id)
            ON CONFLICT (uni_id, game_id, team_name) DO NOTHING;
        END IF;

        -- League teams
        IF league_id IS NOT NULL THEN
            INSERT INTO Team (team_name, team_type, uni_id, game_id) VALUES
                ('Portsmouth Legends', 'main', portsmouth_id, league_id)
            ON CONFLICT (uni_id, game_id, team_name) DO NOTHING;
        END IF;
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
