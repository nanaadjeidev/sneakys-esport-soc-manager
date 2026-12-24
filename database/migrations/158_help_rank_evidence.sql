-- Migration 158: Update help content for rank evidence, rank editing, and primary rank features

-- ── trials.creating: add Rank Evidence field type and Primary Rank guidance ───
UPDATE help_topics
SET
  steps = '[
    {"title": "Not sure what to do? Start with a template", "description": "If this is your first trial or you are unsure how to configure roles and sign-up fields, use a template instead of filling everything in manually. Open the Templates tab in the sidebar to browse available templates, including ones shared by other societies. Click Use Template to pre-fill the Create Trial form. You can still edit any field before submitting.", "screenshot_caption": "Templates tab showing a list of saved and community templates"},
    {"title": "Check your prerequisites", "description": "Before creating a trial, confirm: (1) your role has Manage Teams permission for the game, (2) you know the roles you want to fill and how many players per role, (3) you have decided which questions to ask sign-ups. If you are unsure about permissions, ask your committee president to check your role in the Roles tab.", "screenshot_caption": "Roles tab showing a role with Manage Teams permission enabled"},
    {"title": "Open the Trials tab", "description": "In the committee sidebar, click Trials.", "screenshot_caption": "Trials tab highlighted in the committee sidebar"},
    {"title": "Click Create New Trial", "description": "Press the Create New Trial button in the top-right area of the panel.", "screenshot_caption": "Trials list with the Create New Trial button in the top-right"},
    {"title": "Select a game", "description": "Choose from the games linked to your role. Only games you have Manage Teams permission for appear in this list. The selected game determines the default roles layout and which rank selector options are available on the sign-up form.", "screenshot_caption": "Game selection dropdown inside the Create Trial modal"},
    {"title": "Enter a title", "description": "Give the trial a clear, descriptive name. This is the heading candidates see on the public sign-up page, for example: Valorant Spring Trials 2025.", "screenshot_caption": "Title field in the Create Trial form"},
    {"title": "Set the trial date", "description": "Select the date the live session will take place. This is shown to candidates on the sign-up page so they know when to be available.", "screenshot_caption": "Date field in the Create Trial form"},
    {"title": "Add a description (optional)", "description": "Use this to give candidates more context: what to expect on the day, skill level required, or any other relevant information. This is displayed beneath the title on the public sign-up page.", "screenshot_caption": "Description field in the Create Trial form"},
    {"title": "Set a max sign-ups cap (optional)", "description": "If you want to limit registrations to a specific number, enter a value here. Once the cap is reached, the sign-up form closes automatically. Leave blank to allow unlimited sign-ups.", "screenshot_caption": "Max sign-ups field in the Create Trial form"},
    {"title": "Set a sign-up deadline (optional)", "description": "Choose a date and time after which the form will stop accepting new sign-ups automatically. Useful if you want to stop registrations a day or two before the session to finalise your player list.", "screenshot_caption": "Sign-up deadline field in the Create Trial form"},
    {"title": "Configure roles", "description": "Choose between Default Roles (the standard competitive roles for the selected game, with sensible player counts) or enable Custom Roles to define your own role names and player counts. The total player count across all roles determines how many candidates will be placed into final teams at the end of the trial.", "screenshot_caption": "Roles configuration panel showing default and custom role options"},
    {"title": "Review and customise sign-up fields", "description": "The sign-up form already includes core fields: In-Game Name, Current Rank, Peak Rank, Preferred Role, Main Characters or Agents, Previous Competitive Experience, and Availability. You can add extra questions, reorder fields, or remove optional ones. Toggle Show on Card for any field you want displayed on player cards during the live session.\n\nField types available:\n- Short Text and Long Text: free-form answers\n- Multiple Choice: a list of options you define\n- Rank Selector: players pick their rank from the game''s official rank list\n- Role Selector: players select their preferred role from the roles you configured\n- Character Selector: players pick their main characters or agents\n- Rank Evidence: players upload a screenshot or paste a tracker link to verify their rank (see next step)", "screenshot_caption": "Custom fields editor showing all available field types including Rank Evidence"},
    {"title": "Configure Rank Evidence (recommended)", "description": "Rank Evidence is a dedicated field type that asks players to prove their stated rank. When added to the form, candidates choose to either upload a screenshot of their rank or paste a link to a profile on a rank-tracking site (such as tracker.gg or Leetify). You can then review this evidence in the Sign-up Details panel before accepting players.\n\nAdding a Rank Evidence field is strongly recommended if you plan to use the Rank Bias slider on the Pre-Trial page. Without it, all ranks are self-reported and unverified.", "screenshot_caption": "Rank Evidence field on the sign-up form showing the upload and link options"},
    {"title": "Set a Primary Rank", "description": "If your form includes a Rank Selector field, tick the Primary Rank checkbox on that field. This designates it as the rank the algorithm uses for seeding and team sorting. Only one rank question can be the primary rank.\n\nImportant: the Rank Bias slider on the Pre-Trial page is disabled unless a Primary Rank is configured. If you see a warning at the bottom of the Create Trial form saying No primary rank selected, tick Primary Rank on your rank question before saving.", "screenshot_caption": "Primary Rank checkbox highlighted on a Rank Selector field in the Create Trial form"},
    {"title": "Save as a template (optional)", "description": "If you want to reuse this exact configuration for future trials (same game, roles, and custom fields), click Save as Template and give it a name before submitting. Templates are shared across your committee.", "screenshot_caption": "Save as Template option and template name field at the bottom of the form"},
    {"title": "Click Create", "description": "The trial is created and the sign-up link is displayed immediately. Copy the link and share it with candidates via Discord, social media, or your society website.", "screenshot_caption": "Confirmation view after creating a trial, showing the sign-up link and copy button"}
  ]'::jsonb,
  tips = '[
    "If you are unsure how to configure a trial, check the Templates tab first. Community templates from other societies are a great starting point for common games.",
    "The game you select cannot be changed after the trial is created. If you pick the wrong game, delete the trial and create a new one.",
    "Custom fields are per-trial, so you can ask different questions for each session or game.",
    "If a game you manage is missing from the list, ask your president to update your role permissions in the Roles tab.",
    "Making the Rank Evidence field required is the best way to ensure all applicants provide verifiable rank proof before you use rank-based seeding.",
    "The Rank Bias slider on the Pre-Trial page will be locked unless at least one Rank Selector field is marked as Primary Rank.",
    "Setting Show on Card on the In-Game Name field (which is on by default) means the player card always shows their username during the live session."
  ]'::jsonb,
  updated_at = NOW()
WHERE slug = 'trials.creating';

-- ── trials.signups: mention rank evidence in sign-up details ──────────────────
UPDATE help_topics
SET
  steps = '[
    {"title": "Locate the trial", "description": "In the Trials tab, find the trial you want to review in the Active section.", "screenshot_caption": "Active trials list in the Trials tab"},
    {"title": "Open sign-ups", "description": "Click the eye icon (View sign-ups) on the trial row to open the sign-ups panel.", "screenshot_caption": "Trial row with the view sign-ups eye icon highlighted"},
    {"title": "Browse sign-ups", "description": "Each applicant is listed with their submitted details. Use the search or filter controls to narrow the list.", "screenshot_caption": "Sign-ups list panel with search and filter controls"},
    {"title": "View applicant details", "description": "Click on any applicant to open the Sign-up Details modal. This shows all their answers, including custom field responses. If the trial includes a Rank Evidence field, a dedicated Rank Evidence section appears in this modal, showing either the uploaded screenshot or a clickable link to their tracker profile. Review this before accepting or rating the player.", "screenshot_caption": "Sign-up Details modal showing applicant responses and the Rank Evidence section with a screenshot preview"},
    {"title": "Copy the sign-up link", "description": "Use the copy icon on the trial row to copy the public sign-up URL and share it with additional candidates.", "screenshot_caption": "Copy link icon on the trial row"}
  ]'::jsonb,
  tips = '[
    "Sign-ups remain open until you close or delete the trial.",
    "You can view sign-ups at any time, including during a live session.",
    "If a player''s submitted rank looks suspicious, check the Rank Evidence section in their Sign-up Details before accepting them."
  ]'::jsonb,
  updated_at = NOW()
WHERE slug = 'trials.signups';

-- ── trials.pre-trial: rank editing, self-selected rank warning, primary rank ──
UPDATE help_topics
SET
  intro = 'The Pre-Trial page is where you prepare a session before launching it. Here you configure seeding, review and edit player details, and optionally set up Discord channels.',
  steps = '[
    {"title": "Open the Pre-Trial page", "description": "In the Trials tab, click the Organise button on the trial you want to run.", "screenshot_caption": "Organise button on an active trial row"},
    {"title": "Review the player list", "description": "All accepted and pending players are shown in seeding order. Check that the list matches who you expect. Players with a rating score from the sign-up review are sorted highest first.", "screenshot_caption": "Player list on the Pre-Trial page in seeding order"},
    {"title": "Edit player ranks if needed", "description": "Each player card shows the rank they submitted on the sign-up form. Because ranks are self-selected, they may not always be accurate. Click the pencil icon next to any player''s rank to open a dropdown and change it to the correct value. This change is saved immediately and affects seeding if you are using rank bias.\n\nBefore adjusting ranks, cross-reference the evidence submitted by each player. Open the sign-ups panel, click any player to view their Sign-up Details, and check the Rank Evidence section for their screenshot or tracker link.", "screenshot_caption": "Player card with the rank pencil icon highlighted, and the rank dropdown open"},
    {"title": "Set lobby count and team size", "description": "Choose how many lobbies to run in parallel and the target team size. These values determine how players are distributed. The page will warn you if the player count is too low to fill the configured lobbies.", "screenshot_caption": "Lobby count and team size controls on the Pre-Trial page"},
    {"title": "Configure rank influence", "description": "The Rank Bias slider controls how heavily a player''s rank affects the initial seeding and final team generation. At 0% the algorithm ignores rank entirely and uses trial performance only. At 100% it uses rank as the sole sorting factor.\n\nThe slider is only available if your trial form has a Rank Selector field marked as Primary Rank. If it shows as unavailable, edit the trial template to add and mark a Primary Rank field.\n\nImportant: players self-select their ranks during sign-up. If you move the slider above 0%, a warning is displayed reminding you to verify ranks before doing so. Use the Rank Evidence submitted by each player and the pencil icon on player cards to correct any inaccurate ranks before the session starts.", "screenshot_caption": "Rank Bias slider with the self-selected rank warning visible below it"},
    {"title": "Add custom trial metrics (optional)", "description": "Define specific skills you want to score during the session, for example Communication, Game Sense, or Mechanical Skill. Assign each a weight. Higher-weight metrics influence the seeding more than lower-weight ones. Metrics with a weight of 0 are recorded but do not affect seeding.", "screenshot_caption": "Custom metrics editor on the Pre-Trial page with metric names and weight sliders"},
    {"title": "Set up Discord (optional)", "description": "If your server is linked in Settings, expand the Discord section to create or select a staging voice channel, lobby channels, and an announcements channel. These allow players to be moved automatically at the start of each round.", "screenshot_caption": "Discord channel configuration section on the Pre-Trial page"},
    {"title": "Start the trial", "description": "When everything is configured and you have verified player ranks, click Start Trial. This locks further sign-ups and opens the live trial view.", "screenshot_caption": "Start Trial button at the bottom of the Pre-Trial page"}
  ]'::jsonb,
  tips = '[
    "You can run a Demo Trial from the Trials tab to practise the Pre-Trial flow before your first real session.",
    "Discord channels can be created automatically by clicking the create buttons within the Discord section, rather than setting them up manually.",
    "Player ranks are self-reported at sign-up time. Always check Rank Evidence screenshots or tracker links before enabling rank influence. Incorrect ranks will skew the initial seeding.",
    "You can edit a player''s rank directly on the Pre-Trial page using the pencil icon next to their rank badge. Changes are saved immediately.",
    "If the Rank Bias slider appears locked, your trial form does not have a Rank Selector field marked as Primary Rank. Edit the trial template to add one."
  ]'::jsonb,
  updated_at = NOW()
WHERE slug = 'trials.pre-trial';

-- ── trials.algorithm: clarify that ranks are self-reported and editable ────────
UPDATE help_topics
SET
  steps = '[
    {"title": "Initial seeding", "description": "When a trial starts, players are distributed into lobbies using a combination of their in-game rank and the seeding score you assigned on the sign-up review page. The Rank Bias slider on the Pre-Trial page controls the balance between rank influence and equal distribution.\n\nNote that player ranks are self-selected during sign-up and are not verified automatically. Before using rank bias, confirm ranks via the Rank Evidence field (if you added one to your form) or via tracker sites, and correct any inaccurate ranks using the pencil icon on the Pre-Trial player cards. The Rank Bias slider is only available if you marked a Rank Selector field as Primary Rank when creating the trial.", "screenshot_caption": "Rank bias slider on the Pre-Trial page, with the self-selected rank warning visible"},
    {"title": "Performance tracking across rounds", "description": "After each round, scores entered for each player feed into a running performance estimate. The system uses a TrueSkill-inspired model: each player has an estimated skill level (mu) and a confidence level (sigma). As more ratings are recorded, confidence increases and sigma decreases.", "screenshot_caption": "Player rating panel showing per-metric score inputs"},
    {"title": "Re-seeding between rounds", "description": "When you advance to the next round, lobbies are re-formed so that players with similar estimated skill are placed together. This surfaces genuine talent differences over multiple rounds rather than relying on a single impression.", "screenshot_caption": "Advance Round button triggering a re-seed"},
    {"title": "Custom metrics", "description": "You can add metrics beyond raw performance, for example communication or attitude. Assign each metric a weight between 0 and 1. A weight of 1 means that metric has equal influence to any other metric of weight 1. Metrics with weight 0 are recorded but do not affect seeding.", "screenshot_caption": "Custom metrics list with weight sliders on the Pre-Trial page"},
    {"title": "Final team generation", "description": "At the end of the trial, final teams are formed by ranking all players by their aggregate mu score and distributing them across teams so that each team has a similar combined rating. The Rank Bias setting from the Pre-Trial page is also applied here, blending each player''s rank into their final score alongside their trial performance. The result is a set of balanced teams ready for selection.", "screenshot_caption": "Final teams view with overall ratings displayed on each team card"}
  ]'::jsonb,
  tips = '[
    "The more rounds you run, the more accurate the seeding becomes. Two to three rounds is typical for most trials.",
    "Setting Rank Bias to 0 ignores in-game rank entirely and relies only on the ratings you record during the trial. This is useful for games where public rank is not a reliable indicator.",
    "Ranks are self-reported by players at sign-up. Use the Rank Evidence field and the Pre-Trial rank editor to correct inaccurate ranks before rank bias affects the seeding.",
    "The Rank Bias slider is disabled if no Primary Rank field is configured on the sign-up form. Add and mark a Primary Rank question when creating or editing the trial template."
  ]'::jsonb,
  updated_at = NOW()
WHERE slug = 'trials.algorithm';
