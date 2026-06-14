-- Migration 181: Attach screenshots to help topic steps

-- ── getting-started ───────────────────────────────────────────────────────────
UPDATE help_topics SET steps = jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/loginbutton.png"'),
  '{1,screenshot_url}', '"/public/help-screenshots/committee-sidebar.png"'
) WHERE slug = 'getting-started';

-- ── getting-started.president ─────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{1,screenshot_url}', '"/public/help-screenshots/loginbutton.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/how-to-committee-portal.png"'),
  '{3,screenshot_url}', '"/public/help-screenshots/set-up-guide.png"'),
  '{4,screenshot_url}', '"/public/help-screenshots/settings.png"'),
  '{6,screenshot_url}', '"/public/help-screenshots/add-committee.png"'
) WHERE slug = 'getting-started.president';

-- ── getting-started.committee-member ─────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{1,screenshot_url}', '"/public/help-screenshots/loginbutton.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/how-to-committee-portal.png"'),
  '{3,screenshot_url}', '"/public/help-screenshots/committee-sidebar.png"'
) WHERE slug = 'getting-started.committee-member';

-- ── members.committee ─────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(
  steps,
  '{1,screenshot_url}', '"/public/help-screenshots/add-committee.png"'
) WHERE slug = 'members.committee';

-- ── roles ────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(
  steps,
  '{1,screenshot_url}', '"/public/help-screenshots/add-roles.png"'
) WHERE slug = 'roles';

-- ── trials.creating ──────────────────────────────────────────────────────────
-- Insert a new "Publish options" step between index 9 (deadline) and 10
-- (custom fields) to cover the discord event / auto-accept screenshot.
-- Easier to replace the whole array than splice at index.
UPDATE help_topics SET steps = '[
  {"title": "Not sure what to do? Start with a template",
   "description": "Before creating a trial from scratch, check the Templates tab. Community templates for Overwatch, Valorant, Splatoon, CS2, and more are already configured with roles, metrics, and character mappings.",
   "screenshot_url": "/public/help-screenshots/templates.png",
   "screenshot_caption": "Templates tab showing a list of saved and community templates"},
  {"title": "Check your prerequisites",
   "description": "You need the Manage Teams permission for the game you are trialling. Ask your president to assign this via Roles if the Trials tab is not visible.",
   "screenshot_url": "/public/help-screenshots/manage-teams-permission.png",
   "screenshot_caption": "Roles tab showing a role with Manage Teams permission enabled"},
  {"title": "Open the Trials tab",
   "description": "Click Trials in the committee sidebar.",
   "screenshot_url": "/public/help-screenshots/trial-tab.png",
   "screenshot_caption": "Trials tab highlighted in the committee sidebar"},
  {"title": "Click Create New Trial",
   "description": "Click the Create New Trial button in the top-right of the Trials page to open the creation form.",
   "screenshot_url": "/public/help-screenshots/create-trial.png",
   "screenshot_caption": "Trials list with the Create New Trial button in the top-right"},
  {"title": "Select a game",
   "description": "Choose the game from the dropdown. This controls which roles, ranks, and character mappings are available throughout the trial.",
   "screenshot_url": "/public/help-screenshots/select-trial-game.png",
   "screenshot_caption": "Game selection dropdown inside the Create Trial modal"},
  {"title": "Configure roles",
   "description": "Review the default role slots loaded for the game. Tick Customize Roles to rename, remove, or reorder them, and add role descriptions that applicants see on the sign-up form.",
   "screenshot_url": "/public/help-screenshots/role-configuration.png",
   "screenshot_caption": "Roles configuration panel showing default and custom role options"},
  {"title": "Enter a title",
   "description": "Give the trial a clear name — for example, Overwatch 2 Trials Spring 2026. This appears on the sign-up page and in the trials list.",
   "screenshot_url": "/public/help-screenshots/create-trial-title.png",
   "screenshot_caption": "Title field in the Create Trial form"},
  {"title": "Add a description (optional)",
   "description": "Describe the trial format, what you are looking for, and any important logistics. This appears at the top of the public sign-up page.",
   "screenshot_url": "/public/help-screenshots/trial-description.png",
   "screenshot_caption": "Description field in the Create Trial form"},
  {"title": "Set a max sign-ups cap (optional)",
   "description": "Leave blank for unlimited sign-ups, or enter a number to stop accepting applications once that cap is reached.",
   "screenshot_url": "/public/help-screenshots/trial-maximum-sign-ups.png",
   "screenshot_caption": "Max sign-ups field in the Create Trial form"},
  {"title": "Set a sign-up deadline (optional)",
   "description": "Applicants cannot sign up after this date and time. Leave blank for a permanently open trial.",
   "screenshot_url": "/public/help-screenshots/trial-maximum-sign-up-deadline.png",
   "screenshot_caption": "Sign-up deadline field in the Create Trial form"},
  {"title": "Publish and acceptance options (optional)",
   "description": "Tick Publish as Discord Scheduled Event to post the trial automatically to your Discord server (requires a deadline and Discord connection). Tick Auto-accept applications to approve all sign-ups instantly — you can still reject individuals later.",
   "screenshot_url": "/public/help-screenshots/trial-publish-discord-auto-accept.png",
   "screenshot_caption": "Publish as Discord Scheduled Event and Auto-accept applications options in the Create Trial form"},
  {"title": "Review and customise sign-up fields",
   "description": "Add, remove, or reorder the questions applicants must answer. Each field can be marked required and toggled to show on player cards in the live session.",
   "screenshot_url": "/public/help-screenshots/trial-custom-fields.png",
   "screenshot_caption": "Custom fields editor showing all available field types"},
  {"title": "Configure Rank Evidence (recommended)",
   "description": "Add a Rank Evidence field so applicants can upload a screenshot or paste a link proving their in-game rank. This helps you seed players accurately before the trial.",
   "screenshot_url": "/public/help-screenshots/rank-evidence.png",
   "screenshot_caption": "Rank Evidence field on the sign-up form showing the upload and link options"},
  {"title": "Set a Primary Rank",
   "description": "Tick Primary Rank on the rank field you want the platform to use for seeding and rank-bias calculations during the trial.",
   "screenshot_url": "/public/help-screenshots/primary-rank.png",
   "screenshot_caption": "Primary Rank checkbox highlighted on a Rank Selector field in the Create Trial form"},
  {"title": "Save as a template (optional)",
   "description": "Tick Save as Template and give it a name. The configuration — roles, fields, character mappings, and metrics — is stored and can be reused when creating future trials.",
   "screenshot_url": "/public/help-screenshots/save-as-template.png",
   "screenshot_caption": "Save as Template option and template name field at the bottom of the form"},
  {"title": "Click Create",
   "description": "Click the Create Trial button at the bottom of the form. Your trial is now live and the sign-up link is ready to share.",
   "screenshot_url": "/public/help-screenshots/create-trial-button.png",
   "screenshot_caption": "Create Trial button at the bottom of the modal, with the player card layout preview visible"}
]'::jsonb WHERE slug = 'trials.creating';

-- ── trials.signups ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/active-trials.png"'),
  '{1,screenshot_url}', '"/public/help-screenshots/view-sign-ups.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/filter-trial-signups.png"'),
  '{4,screenshot_url}', '"/public/help-screenshots/copy-trial-link.png"'
) WHERE slug = 'trials.signups';

-- ── trials.editing ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/active-trials.png"'
) WHERE slug = 'trials.editing';

-- ── trials.templates ─────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/templates.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/save-as-template.png"'),
  '{3,screenshot_url}', '"/public/help-screenshots/trial-templates-manage.png"'
) WHERE slug = 'trials.templates';

-- ── trials.roles ─────────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/default-roles.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/flex-roles.png"'),
  '{4,screenshot_url}', '"/public/help-screenshots/customise-roles.png"'),
  '{5,screenshot_url}', '"/public/help-screenshots/role-descriptions.png"'),
  '{6,screenshot_url}', '"/public/help-screenshots/csgo-test-mappings.png"'),
  '{7,screenshot_url}', '"/public/help-screenshots/character-role-mapping.png"'),
  '{8,screenshot_url}', '"/public/help-screenshots/role-configuration.png"'
) WHERE slug = 'trials.roles';

-- ── trials.pre-trial ─────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{1,screenshot_url}', '"/public/help-screenshots/pretrial-player-list.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/edit-rank.png"'),
  '{3,screenshot_url}', '"/public/help-screenshots/lobby-count-round-count-lobby-mode.png"'),
  '{4,screenshot_url}', '"/public/help-screenshots/rankslider.png"'),
  '{6,screenshot_url}', '"/public/help-screenshots/pretrial-discord-integration.png"'),
  '{7,screenshot_url}', '"/public/help-screenshots/start-trial-button.png"'
) WHERE slug = 'trials.pre-trial';

-- ── trials.live.interface ─────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/trials-toolbar.png"'),
  '{1,screenshot_url}', '"/public/help-screenshots/lobby-grid.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/player-cards.png"'),
  '{3,screenshot_url}', '"/public/help-screenshots/unassigned-players.png"'
) WHERE slug = 'trials.live.interface';

-- ── trials.live.adjust-modal ─────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/adjust-modal.png"'),
  '{1,screenshot_url}', '"/public/help-screenshots/auto-assign-button.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/balance-scores.png"'
) WHERE slug = 'trials.live.adjust-modal';

-- ── trials.live.rating ────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/rating.png"'),
  '{1,screenshot_url}', '"/public/help-screenshots/select-a-character.png"'),
  '{2,screenshot_url}', '"/public/help-screenshots/metric-slider.png"'
) WHERE slug = 'trials.live.rating';

-- ── trials.live.autoassign ────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/auto-assign-button.png"'),
  '{4,screenshot_url}', '"/public/help-screenshots/unassigned-players.png"'
) WHERE slug = 'trials.live.autoassign';

-- ── settings ─────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps =
  jsonb_set(
  steps,
  '{0,screenshot_url}', '"/public/help-screenshots/settings.png"'
) WHERE slug = 'settings';
