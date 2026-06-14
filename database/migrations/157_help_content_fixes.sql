-- Migration 157: Fix help centre content
-- 1. Remove "Select your university" step from Getting Started (it is a profile action, not a sidebar step)
-- 2. Add permission notice to the Trials intro
-- 3. Expand "Creating a Trial" with full field descriptions and prerequisites

-- ── Getting Started: remove "Select your university" step ────────────────────
UPDATE help_topics
SET
  steps = '[
    {"title": "Log in and open the dashboard", "description": "Log in using the button at the top right of any page. Once authenticated, navigate to your Committee Dashboard from the user menu.", "screenshot_caption": "User menu with Committee Dashboard link highlighted"},
    {"title": "Navigate using the sidebar", "description": "The left sidebar lists every module available to you. The sections you see depend on the permissions your president has assigned to your role.", "screenshot_caption": "Full committee sidebar with all navigation tabs"},
    {"title": "Check your permissions", "description": "If a section is not visible, your role may not include that permission. Ask your committee president or an admin to update your role.", "screenshot_caption": "Committee permissions overview in the Roles tab"}
  ]'::jsonb,
  updated_at = NOW()
WHERE slug = 'getting-started';

-- ── Trials: add permission notice to intro ───────────────────────────────────
UPDATE help_topics
SET
  intro = 'Trials let you recruit new players for your competitive teams. You create a session, share a sign-up link with candidates, then run a live in-app session to evaluate them and form final teams.

If you do not see the Trials tab in the sidebar, your role does not have the Manage Teams permission for any game. Ask your committee president or admin to update your role.',
  updated_at = NOW()
WHERE slug = 'trials';

-- ── Creating a Trial: full field breakdown and prerequisites ──────────────────
UPDATE help_topics
SET
  intro = 'Creating a trial generates a public sign-up page and a live management panel for that session. Before you create one, make sure your role has the Manage Teams permission for the game you want to run trials for, and that you know how many roles you need and roughly how many players per role. Custom sign-up questions should also be decided in advance, as they are shown to candidates on the sign-up page.

Not sure where to start? Use a template. Templates pre-fill the entire form with a proven configuration for a specific game, including roles, player counts, and sign-up fields. You can find templates in the Templates tab in the sidebar, or select one at the top of the Create Trial form. You can still edit any field before submitting.',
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
    {"title": "Review and customise sign-up fields", "description": "The sign-up form already includes core fields: In-Game Name (always shown on the player card), Current Rank, Peak Rank, Preferred Role, Main Characters or Agents, Previous Competitive Experience, and Availability. You can add extra questions, reorder fields, or remove optional ones. Toggle Show on Card for any field you want displayed on player cards during the live session. This lets you see key details at a glance without opening each player individually.", "screenshot_caption": "Custom fields editor with field types, reorder handles, and the Show on Card toggle"},
    {"title": "Save as a template (optional)", "description": "If you want to reuse this exact configuration for future trials (same game, roles, and custom fields), click Save as Template and give it a name before submitting. Templates are shared across your committee.", "screenshot_caption": "Save as Template option and template name field at the bottom of the form"},
    {"title": "Click Create", "description": "The trial is created and the sign-up link is displayed immediately. Copy the link and share it with candidates via Discord, social media, or your society website.", "screenshot_caption": "Confirmation view after creating a trial, showing the sign-up link and copy button"}
  ]'::jsonb,
  tips = '[
    "If you are unsure how to configure a trial, check the Templates tab first. Community templates from other societies are a great starting point for common games.",
    "The game you select cannot be changed after the trial is created. If you pick the wrong game, delete the trial and create a new one.",
    "Custom fields are per-trial, so you can ask different questions for each session or game.",
    "If a game you manage is missing from the list, ask your president to update your role permissions in the Roles tab.",
    "Setting Show on Card on the In-Game Name field (which is on by default) means the player card always shows their username during the live session."
  ]'::jsonb,
  updated_at = NOW()
WHERE slug = 'trials.creating';
