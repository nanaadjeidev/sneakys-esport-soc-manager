-- Create a test trial session in 'in_progress' status
INSERT INTO TrialSession (
    uni_id,
    game_id,
    title,
    description,
    status,
    max_signups,
    created_by,
    created_at,
    started_at,
    custom_fields,
    auto_accept
) VALUES (
    1, -- University of Portsmouth
    1, -- Splatoon 3
    'Test Splatoon 3 Trials - Spring 2026',
    'Testing trial signups integration with 40 players',
    'in_progress',
    NULL,
    1, -- User 'sneaky'
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    '[
        {"field_id": "in_game_name", "label": "In-Game Name", "type": "text", "required": true},
        {"field_id": "current_rank", "label": "Current Rank", "type": "text", "required": true},
        {"field_id": "roles_positions", "label": "Preferred Roles", "type": "text", "required": true},
        {"field_id": "availability", "label": "Availability", "type": "text", "required": false}
    ]'::jsonb,
    true
) RETURNING trial_session_id;

-- Get the trial_session_id (will be displayed in output)
-- Now insert 40 test signups

DO $$
DECLARE
    trial_id INTEGER;
    player_names TEXT[] := ARRAY[
        'InkMaster', 'SquidPro', 'RollerKing', 'ChargerElite', 'BrushRush',
        'DualieMain', 'SloshQueen', 'SplatShot', 'HydraMain', 'NZapper',
        'SplatRoller', 'ELiter4K', 'TekPlayer', 'KPro52', 'SplatJr',
        'CarbonMain', 'OctoElite', 'TentaMain', 'TriSlosher', 'Blobber',
        'ExplosherPro', 'MachineGod', 'Aerospray', 'JetSquid', 'SplashMatic',
        'MiniBrush', 'Painbrush', 'DapplePro', 'TetraDark', 'GlooDualie',
        'CustomPro', 'RangeBlast', 'RapidBlaster', 'ClashMain', 'LunaBlast',
        'NautiMain', 'SquiffyElite', 'BambooPro', 'GooTuber', 'HeavySplat'
    ];
    ranks TEXT[] := ARRAY['C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+', 'S', 'S+'];
    roles_list TEXT[] := ARRAY['Slayer', 'Support', 'Anchor', 'Skirmisher', 'Flex'];
    availability_options TEXT[] := ARRAY['Weekdays', 'Weekends', 'Evenings', 'Flexible', 'Mornings'];
    i INTEGER;
BEGIN
    -- Get the most recent trial_session_id
    SELECT trial_session_id INTO trial_id
    FROM TrialSession
    WHERE uni_id = 1 AND game_id = 1 AND status = 'in_progress'
    ORDER BY created_at DESC
    LIMIT 1;

    -- Insert 40 test signups
    FOR i IN 1..40 LOOP
        INSERT INTO TrialSignup (
            trial_session_id,
            player_name,
            player_email,
            user_id,
            status,
            signed_up_at,
            custom_responses
        ) VALUES (
            trial_id,
            player_names[((i - 1) % 40) + 1],
            'player' || i || '@test.edu',
            NULL,
            CASE
                WHEN i <= 35 THEN 'accepted'
                ELSE 'pending'
            END,
            CURRENT_TIMESTAMP - (INTERVAL '1 hour' * i),
            jsonb_build_object(
                'in_game_name', player_names[((i - 1) % 40) + 1],
                'current_rank', ranks[((i - 1) % 11) + 1],
                'roles_positions', roles_list[((i - 1) % 5) + 1],
                'availability', availability_options[((i - 1) % 5) + 1],
                'main_characters', jsonb_build_object(
                    'character_ids', ARRAY[((i - 1) % 10) + 1, ((i - 1) % 10) + 11],
                    'main_character_id', ((i - 1) % 10) + 1
                )
            )
        );
    END LOOP;

    RAISE NOTICE 'Created trial with ID % and 40 test signups', trial_id;
END $$;

-- Display the trial details
SELECT
    ts.trial_session_id,
    ts.title,
    ts.status,
    COUNT(tsig.signup_id) as total_signups,
    COUNT(CASE WHEN tsig.status = 'accepted' THEN 1 END) as accepted,
    COUNT(CASE WHEN tsig.status = 'pending' THEN 1 END) as pending
FROM TrialSession ts
LEFT JOIN TrialSignup tsig ON ts.trial_session_id = tsig.trial_session_id
WHERE ts.uni_id = 1 AND ts.game_id = 1 AND ts.status = 'in_progress'
GROUP BY ts.trial_session_id, ts.title, ts.status
ORDER BY ts.created_at DESC
LIMIT 1;
