-- Add two Discord users as Portsmouth committee members with trial management access
-- Run: docker exec -i <container> psql -U <user> -d <db> < database/scripts/add_trial_organisers.sql

DO $$
DECLARE
  v_uni_id INTEGER;
  v_role_id INTEGER;
  v_user1_id INTEGER;
  v_user2_id INTEGER;
BEGIN
  -- 1. Get Portsmouth uni_id
  SELECT uni_id INTO v_uni_id FROM University WHERE email_domain = 'myport.ac.uk';
  IF v_uni_id IS NULL THEN
    RAISE EXCEPTION 'Portsmouth university not found';
  END IF;
  RAISE NOTICE 'Portsmouth uni_id: %', v_uni_id;

  -- 2. Ensure users exist (create if not)
  -- Discord user 395787452331327490
  SELECT user_id INTO v_user1_id FROM "User" WHERE discord_id = '395787452331327490';
  IF v_user1_id IS NULL THEN
    INSERT INTO "User" (username, display_name, discord_id, university_email, uni_id, verified)
    VALUES ('trial_organiser_1', 'Trial Organiser 1', '395787452331327490', 'trial.organiser1@myport.ac.uk', v_uni_id, true)
    RETURNING user_id INTO v_user1_id;
    RAISE NOTICE 'Created user 1 (id: %). Update their display_name after they log in via Discord.', v_user1_id;
  ELSE
    RAISE NOTICE 'User 1 already exists (id: %)', v_user1_id;
  END IF;

  -- Discord user 1052407559413309450
  SELECT user_id INTO v_user2_id FROM "User" WHERE discord_id = '1052407559413309450';
  IF v_user2_id IS NULL THEN
    INSERT INTO "User" (username, display_name, discord_id, university_email, uni_id, verified)
    VALUES ('trial_organiser_2', 'Trial Organiser 2', '1052407559413309450', 'trial.organiser2@myport.ac.uk', v_uni_id, true)
    RETURNING user_id INTO v_user2_id;
    RAISE NOTICE 'Created user 2 (id: %). Update their display_name after they log in via Discord.', v_user2_id;
  ELSE
    RAISE NOTICE 'User 2 already exists (id: %)', v_user2_id;
  END IF;

  -- 3. Create a "Trial Organiser" role if it doesn't exist
  SELECT role_id INTO v_role_id FROM CommitteeRole
  WHERE uni_id = v_uni_id AND role_name = 'Trial Organiser';

  IF v_role_id IS NULL THEN
    INSERT INTO CommitteeRole (role_name, role_order, role_description, uni_id)
    VALUES ('Trial Organiser', 15, 'Can manage and organise trials for all games', v_uni_id)
    RETURNING role_id INTO v_role_id;
    RAISE NOTICE 'Created Trial Organiser role (id: %)', v_role_id;
  ELSE
    RAISE NOTICE 'Trial Organiser role already exists (id: %)', v_role_id;
  END IF;

  -- 4. Grant manage_teams permission (NULL game_id = all games)
  INSERT INTO rolepermission (role_id, permission_type, game_id, team_id)
  VALUES (v_role_id, 'manage_teams', NULL, NULL)
  ON CONFLICT (role_id, permission_type, game_id, team_id) DO NOTHING;
  RAISE NOTICE 'manage_teams permission granted for all games';

  -- 5. Assign both users to the role
  INSERT INTO UserCommitteeRole (user_id, role_id, is_active)
  VALUES (v_user1_id, v_role_id, true)
  ON CONFLICT DO NOTHING;
  RAISE NOTICE 'User 1 (discord: 395787452331327490) assigned to Trial Organiser';

  INSERT INTO UserCommitteeRole (user_id, role_id, is_active)
  VALUES (v_user2_id, v_role_id, true)
  ON CONFLICT DO NOTHING;
  RAISE NOTICE 'User 2 (discord: 1052407559413309450) assigned to Trial Organiser';

  RAISE NOTICE '--- Done! Both users can now manage trials for all games at Portsmouth. ---';
END $$;
