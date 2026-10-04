-- Migration 154: Help topics for the in-app help centre
-- Stores structured tutorial content editable from the admin portal.

CREATE TABLE IF NOT EXISTS help_topics (
  id           SERIAL PRIMARY KEY,
  slug         TEXT NOT NULL,
  parent_slug  TEXT,
  title        TEXT NOT NULL,
  intro        TEXT NOT NULL DEFAULT '',
  steps        JSONB NOT NULL DEFAULT '[]',
  tips         JSONB NOT NULL DEFAULT '[]',
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT help_topics_slug_unique UNIQUE (slug),
  CONSTRAINT help_topics_parent_fk   FOREIGN KEY (parent_slug)
    REFERENCES help_topics(slug) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS help_topics_parent_idx ON help_topics(parent_slug);

-- ── Root topics ───────────────────────────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'getting-started', NULL, 'Getting Started',
  'Welcome to the Committee Dashboard. This guide covers every feature available to committee members. Read the section for the area you need help with, or work through them in order for a full overview.',
  '[
    {"title": "Log in and open the dashboard", "description": "Log in using the button at the top right of any page. Once authenticated, navigate to your Committee Dashboard from the user menu.", "screenshot_caption": "User menu with Committee Dashboard link highlighted"},
    {"title": "Select your university", "description": "If your account is linked to more than one university, select the correct one from the dropdown shown at the top of the sidebar.", "screenshot_caption": "University selector in the committee sidebar"},
    {"title": "Navigate using the sidebar", "description": "The left sidebar lists every module available to you. The sections you see depend on the permissions your president has assigned to your role.", "screenshot_caption": "Full committee sidebar with all navigation tabs"},
    {"title": "Check your permissions", "description": "If a section is not visible, your role may not include that permission. Ask your committee president or an admin to update your role.", "screenshot_caption": "Committee permissions overview in the Roles tab"}
  ]'::jsonb,
  '["Use the Setup Guide button at the bottom of the sidebar for a guided walkthrough of first-time configuration.", "Keyboard shortcut users: the sidebar can be toggled on mobile using the hamburger button in the top-left."]'::jsonb,
  1
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials', NULL, 'Trials',
  'Trials let you recruit new players for your competitive teams. You create a session, share a sign-up link with candidates, then run a live in-app session to evaluate them and form final teams.',
  '[
    {"title": "Create a trial", "description": "Set the game, date, title, and the roles you want to fill.", "screenshot_caption": "Trials tab with the Create Trial button visible"},
    {"title": "Share the sign-up link", "description": "Applicants complete a customisable form on the public sign-up page. The link is generated automatically when you create a trial.", "screenshot_caption": "Trial row with the copy link button highlighted"},
    {"title": "Configure and launch", "description": "Use the Pre-Trial page to set seeding options and optional Discord channels, then start the session.", "screenshot_caption": "Pre-Trial page overview"},
    {"title": "Evaluate and save", "description": "Rate players across rounds, review the suggested final teams, edit if needed, and save the results to the platform.", "screenshot_caption": "Final teams view after a live trial"}
  ]'::jsonb,
  '["You can run a Demo Trial at any time to practise the full flow without affecting real data.", "Trials are isolated per game. Committee members only see trials for the games their role manages."]'::jsonb,
  2
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'teams', NULL, 'Teams',
  'The Teams tab lets you manage your society competitive rosters, assign players, and organise teams by category.',
  '[
    {"title": "View existing teams", "description": "Open the Teams tab to see all teams grouped by category.", "screenshot_caption": "Teams list view with category grouping"},
    {"title": "Create a team", "description": "Click Create Team, give it a name, select a game, and choose a category.", "screenshot_caption": "Create team form"},
    {"title": "Manage the roster", "description": "Open a team to add or remove players. Players must be registered members of your university.", "screenshot_caption": "Team roster view with add and remove controls"},
    {"title": "Manage categories", "description": "Use the Categories button to create or rename categories such as Varsity, Academy, or Casual.", "screenshot_caption": "Team categories management panel"}
  ]'::jsonb,
  '["Teams saved from a completed trial appear here automatically.", "Team pages are publicly visible and can be linked from your university page."]'::jsonb,
  3
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'members', NULL, 'Members',
  'This section covers managing committee members and the broader university membership, including alumni applications.',
  '[]'::jsonb,
  '[]'::jsonb,
  4
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'roles', NULL, 'Roles and Permissions',
  'Roles define what each committee member can see and do in the dashboard. Each role has a configurable set of permissions. Only presidents and admins can manage roles.',
  '[
    {"title": "Open the Roles tab", "description": "Navigate to Roles in the committee sidebar. This tab is only visible to presidents and admins.", "screenshot_caption": "Roles tab highlighted in the sidebar"},
    {"title": "Create a new role", "description": "Click Create Role, give it a descriptive name such as Events Manager or Trial Organiser, and submit.", "screenshot_caption": "Create role form"},
    {"title": "Edit permissions", "description": "Click the permissions icon on a role row to open the permissions editor. Toggle each permission on or off using the checkboxes.", "screenshot_caption": "Permissions editor modal with toggles"},
    {"title": "Assign the role to a member", "description": "Go to the Members tab, open the edit dialog for the relevant person, and assign the new role.", "screenshot_caption": "Role assignment dropdown in the member edit dialog"}
  ]'::jsonb,
  '["The President role always has full access and cannot be modified.", "A single committee member can hold multiple roles simultaneously if they cover several responsibilities."]'::jsonb,
  5
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'events', NULL, 'Events',
  'The Events tab lets you create and manage society events such as tournaments, social nights, and training sessions, and track member RSVPs.',
  '[
    {"title": "Open Events", "description": "Click Events in the sidebar. This tab is visible if your role has the Manage Events permission.", "screenshot_caption": "Events tab in the sidebar"},
    {"title": "Create an event", "description": "Click Create Event. Fill in the title, date, time, description, and location.", "screenshot_caption": "Create event modal with all form fields"},
    {"title": "Set RSVP options", "description": "Enable RSVPs and optionally set a maximum attendance cap. Members can RSVP directly from the public university page.", "screenshot_caption": "RSVP settings in the event creation form"},
    {"title": "Publish", "description": "Events are visible on your public university page as soon as they are saved.", "screenshot_caption": "Event visible on the public university profile page"},
    {"title": "View RSVPs", "description": "Open an event to see who has RSVPd and their attendance status.", "screenshot_caption": "RSVP list in the event detail view"},
    {"title": "Edit or delete", "description": "Use the edit or delete buttons on any event row to update details or remove it.", "screenshot_caption": "Edit and delete icons on an event row"}
  ]'::jsonb,
  '["You can mark events as Members Only so they only appear to verified university members.", "RSVPs trigger a Discord reminder if your server is linked and the notification feature is configured."]'::jsonb,
  6
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'meetings', NULL, 'Meetings',
  'The Meetings tab is for scheduling committee meetings, recording attendance, and writing and sharing meeting notes and action items.',
  '[
    {"title": "Schedule a meeting", "description": "Click New Meeting and enter the title, date, time, and a brief description.", "screenshot_caption": "New meeting creation form"},
    {"title": "Open a meeting", "description": "Click on any entry in the meetings list to open its detail panel.", "screenshot_caption": "Meetings list sorted by proximity to today"},
    {"title": "Record attendance", "description": "In the meeting panel, mark which committee members were present.", "screenshot_caption": "Attendance panel inside a meeting detail view"},
    {"title": "Write meeting notes", "description": "Use the notes editor to record agenda items and decisions. The editor supports Markdown formatting.", "screenshot_caption": "Meeting notes editor with markdown toolbar"},
    {"title": "Add action items", "description": "Action items can be added directly from the notes panel with an assignee and due date.", "screenshot_caption": "Action items section within meeting notes"},
    {"title": "Share notes", "description": "Click Post to Discord to share the meeting minutes to your linked Discord server.", "screenshot_caption": "Post to Discord button in the meeting panel"}
  ]'::jsonb,
  '["Notes auto-save as you type so nothing is lost if you close the panel.", "Meetings are sorted by proximity to today, so upcoming meetings appear at the top of the list."]'::jsonb,
  7
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'tasks', NULL, 'Tasks',
  'The Tasks tab lets committee members create, assign, and track work items for the society.',
  '[
    {"title": "Open Tasks", "description": "Click Tasks in the sidebar.", "screenshot_caption": "Tasks tab selected in the sidebar"},
    {"title": "Create a task", "description": "Click New Task, fill in the title and description, and set a due date.", "screenshot_caption": "New task creation form"},
    {"title": "Assign a task", "description": "Select a committee member from the Assignee dropdown to assign responsibility.", "screenshot_caption": "Assignee selection dropdown on a task"},
    {"title": "Update task status", "description": "Use the status control on a task to move it between To Do, In Progress, and Done.", "screenshot_caption": "Task status controls on the task card"},
    {"title": "Filter and search", "description": "Use the filter bar above the list to view tasks by assignee or status.", "screenshot_caption": "Task filter bar with status and assignee filters"}
  ]'::jsonb,
  '["Tasks are visible to all committee members regardless of their specific permissions.", "Completed tasks remain in the Done column for reference and are not deleted automatically."]'::jsonb,
  8
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'page', NULL, 'Public Page',
  'The Public Page tab contains the Page Builder, which lets you customise what visitors see on your university public profile page.',
  '[
    {"title": "Open Public Page", "description": "Click Public Page in the sidebar.", "screenshot_caption": "Public Page tab in the sidebar"},
    {"title": "Add a section", "description": "Click Add Section and choose from available types such as Announcements, Events, Teams, Committee Members, or Articles.", "screenshot_caption": "Section type picker with all available options"},
    {"title": "Edit a section", "description": "Click the edit icon on any section to change its title, content, or display settings.", "screenshot_caption": "Section edit controls with title and content fields"},
    {"title": "Reorder sections", "description": "Drag sections up or down using the drag handle on the left side of each row.", "screenshot_caption": "Section row with drag handle on the left"},
    {"title": "Upload images", "description": "For sections that support images such as the banner or gallery, use the upload button to add photos.", "screenshot_caption": "Image upload control inside a section editor"},
    {"title": "Manage articles", "description": "Use the Articles sub-section to write and publish long-form content visible on your page.", "screenshot_caption": "Articles manager with list of published articles"},
    {"title": "Record achievements", "description": "Add your society competitive achievements. These appear in a dedicated section on the public profile.", "screenshot_caption": "Achievements section with add achievement form"}
  ]'::jsonb,
  '["Changes take effect immediately for visitors.", "The Members Only section type restricts certain content to verified members of your university."]'::jsonb,
  9
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'welfare', NULL, 'Welfare',
  'The Welfare tab lets designated welfare officers log and manage confidential concerns raised by members of your society.',
  '[
    {"title": "Open Welfare", "description": "Click Welfare in the sidebar. Only welfare officers, presidents, and admins can access this section.", "screenshot_caption": "Welfare tab in the sidebar"},
    {"title": "View open tickets", "description": "All active welfare concerns are listed with their priority level and current status.", "screenshot_caption": "Welfare ticket list with priority badges"},
    {"title": "Open a ticket", "description": "Click on any ticket to view the full details, timeline, and notes recorded so far.", "screenshot_caption": "Welfare ticket detail panel"},
    {"title": "Add a note", "description": "Use the Add Note field to record actions taken or updates to the situation.", "screenshot_caption": "Add note input at the bottom of a ticket detail view"},
    {"title": "Update status", "description": "Change the ticket status to In Progress, Resolved, or Closed as the situation develops.", "screenshot_caption": "Status update dropdown on a welfare ticket"}
  ]'::jsonb,
  '["Welfare data is sensitive. Only share information with those who have a clear need to know.", "Members can raise a welfare concern anonymously via the public welfare form linked from your university page."]'::jsonb,
  10
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'mail', NULL, 'Society Mail',
  'Society Mail lets you send and receive messages between different university societies registered on the platform.',
  '[
    {"title": "Open Society Mail", "description": "Click Society Mail in the sidebar.", "screenshot_caption": "Society Mail tab in the sidebar"},
    {"title": "Compose a message", "description": "Click Compose, search for the recipient society by name, enter a subject and body, then send.", "screenshot_caption": "Compose message form with society search"},
    {"title": "View your inbox", "description": "Incoming messages appear in the inbox. Unread messages are highlighted and the count is shown as a badge in the sidebar.", "screenshot_caption": "Mail inbox with unread count badge on the sidebar item"},
    {"title": "Reply to a message", "description": "Open a message thread and use the reply box at the bottom to respond.", "screenshot_caption": "Message thread with reply input at the bottom"}
  ]'::jsonb,
  '["Mail is sent between societies, not individual users. All committee members can read the shared inbox.", "The unread badge in the sidebar updates in real time."]'::jsonb,
  11
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'settings', NULL, 'Settings',
  'The Settings tab is where you configure your society integrations and contact information. It is only visible to presidents and admins.',
  '[
    {"title": "Open Settings", "description": "Click Settings in the sidebar.", "screenshot_caption": "Settings tab in the sidebar"},
    {"title": "Link a Discord server", "description": "In the Discord section, click Connect Server and authorise the bot for your server. This enables Discord notifications and automated channel management for trials.", "screenshot_caption": "Discord connect button with authorisation prompt"},
    {"title": "Select channels", "description": "After linking, choose which channels to use for announcements, trial notifications, and welfare alerts.", "screenshot_caption": "Channel selection dropdowns for each notification type"},
    {"title": "Update contact information", "description": "In the Contact Info section, add a public email address, social media links, and a website URL. These appear on your public university profile page.", "screenshot_caption": "Contact info form with fields for email and social links"}
  ]'::jsonb,
  '["The Discord bot must be invited to your server before you can link it. Use the Invite Bot link shown in the Discord section.", "Contact information is publicly visible on your university profile page."]'::jsonb,
  12
)
ON CONFLICT (slug) DO NOTHING;

-- ── Children of trials ────────────────────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.overview', 'trials', 'Overview',
  'Trials are structured recruitment sessions for competitive game roles. The flow has four stages: create, collect sign-ups, run the live session, and save results.',
  '[
    {"title": "Create a trial", "description": "Go to the Trials tab and click Create Trial. Select a game, set the date and title, configure roles, and add any custom sign-up fields.", "screenshot_caption": "Create Trial button in the Trials tab"},
    {"title": "Share the sign-up link", "description": "The sign-up link is shown as soon as the trial is created. Share it with candidates via Discord, social media, or your society website.", "screenshot_caption": "Trial row with the sign-up link and copy button"},
    {"title": "Prepare with Pre-Trial", "description": "Before starting the session, open the Pre-Trial page to review the player list, configure seeding, and set up optional Discord channels.", "screenshot_caption": "Pre-Trial page with player list and seeding controls"},
    {"title": "Run the live session", "description": "Start the trial from the Pre-Trial page. Rate players each round, then review and edit the final teams before saving.", "screenshot_caption": "Live trial view with player cards and lobby layout"}
  ]'::jsonb,
  '["You can run a Demo Trial at any time using the button in the Trials tab. It uses sample data and does not affect your real trials.", "Closed trials are moved to the Closed section of the Trials tab and are no longer shown on the public sign-up page."]'::jsonb,
  1
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.creating', 'trials', 'Creating a Trial',
  'Creating a trial generates a public sign-up page and a management panel for that session. Each trial is linked to one game.',
  '[
    {"title": "Open the Trials tab", "description": "In the committee sidebar, click Trials.", "screenshot_caption": "Trials tab highlighted in the committee sidebar"},
    {"title": "Click Create Trial", "description": "Press the Create Trial button in the top-right area of the panel.", "screenshot_caption": "Trials list with the Create Trial button in the top-right"},
    {"title": "Select a game", "description": "Choose from the games linked to your role. Only games you are assigned to manage appear here.", "screenshot_caption": "Game selection dropdown inside the Create Trial modal"},
    {"title": "Fill in the details", "description": "Enter a title, the trial date, and an optional description. These are displayed on the public sign-up page.", "screenshot_caption": "Title, date, and description fields in the Create Trial form"},
    {"title": "Configure roles", "description": "Use the default role layout for the selected game or switch to Custom Roles to define your own (for example Top, Jungle, Mid). Set a player count for each role.", "screenshot_caption": "Roles configuration panel with role names and player counts"},
    {"title": "Add custom sign-up fields", "description": "Use the Custom Fields section to add extra questions to the sign-up form. Examples include rank, availability, or a free-text response. Mark a field as Show on Card to display it on the player card during the live session.", "screenshot_caption": "Custom fields editor with field types and the Show on Card toggle"},
    {"title": "Save as a template (optional)", "description": "Tick Save as Template before submitting if you want to reuse this configuration in future trials.", "screenshot_caption": "Save as Template checkbox at the bottom of the form"},
    {"title": "Click Create", "description": "The trial is created and the sign-up link is displayed immediately. Copy it to share with candidates.", "screenshot_caption": "Confirmation view after creating a trial, showing the sign-up link"}
  ]'::jsonb,
  '["If a game you manage is missing from the list, ask your president to update your role permissions.", "Custom fields are per-trial, so you can ask different questions for each game."]'::jsonb,
  2
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.signups', 'trials', 'Managing Sign-ups',
  'Once a trial is active, candidates sign up via the public page. You can view and review all submissions from the Trials panel at any time.',
  '[
    {"title": "Locate the trial", "description": "In the Trials tab, find the trial you want to review in the Active section.", "screenshot_caption": "Active trials list in the Trials tab"},
    {"title": "Open sign-ups", "description": "Click the eye icon (View sign-ups) on the trial row to open the sign-ups panel.", "screenshot_caption": "Trial row with the view sign-ups eye icon highlighted"},
    {"title": "Browse sign-ups", "description": "Each applicant is listed with their submitted details. Use the search or filter controls to narrow the list.", "screenshot_caption": "Sign-ups list panel with search and filter controls"},
    {"title": "View applicant details", "description": "Click on any applicant to open the Sign-up Details modal, which shows all their answers including responses to custom fields.", "screenshot_caption": "Sign-up Details modal showing all applicant responses"},
    {"title": "Copy the sign-up link", "description": "Use the copy icon on the trial row to copy the public sign-up URL and share it with additional candidates.", "screenshot_caption": "Copy link icon on the trial row"}
  ]'::jsonb,
  '["Sign-ups remain open until you close or delete the trial.", "You can view sign-ups at any time, including during a live session."]'::jsonb,
  3
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.pre-trial', 'trials', 'Pre-Trial Setup',
  'The Pre-Trial page is where you prepare a session before launching it. Here you configure seeding, review players, and optionally set up Discord channels.',
  '[
    {"title": "Open the Pre-Trial page", "description": "In the Trials tab, click the Organise button on the trial you want to run.", "screenshot_caption": "Organise button on an active trial row"},
    {"title": "Review the player list", "description": "All signed-up players are shown. Toggle off any players who will not be attending before the session starts.", "screenshot_caption": "Player list on the Pre-Trial page with attendance toggles"},
    {"title": "Set lobby count and team size", "description": "Choose how many lobbies to run in parallel and the target team size. These values determine how players are distributed.", "screenshot_caption": "Lobby count and team size controls on the Pre-Trial page"},
    {"title": "Configure seeding", "description": "Adjust the Rank Bias slider to control how heavily the algorithm weights player rank when forming balanced lobbies. Add custom metrics such as experience or communication, and assign each a weight to further influence the initial seeding.", "screenshot_caption": "Seeding configuration panel with rank bias slider and metric weights"},
    {"title": "Set up Discord (optional)", "description": "If your server is linked in Settings, expand the Discord section to create or select a staging voice channel, lobby channels, and an announcements channel. These allow players to be moved automatically at the start of each round.", "screenshot_caption": "Discord channel configuration section on the Pre-Trial page"},
    {"title": "Start the trial", "description": "When everything is configured, click Start Trial. This locks further sign-ups and opens the live trial view.", "screenshot_caption": "Start Trial button at the bottom of the Pre-Trial page"}
  ]'::jsonb,
  '["You can run a Demo Trial from the Trials tab to practise the Pre-Trial flow before your first real session.", "Discord channels can be created automatically by clicking the create buttons within the Discord section, rather than setting them up manually."]'::jsonb,
  4
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.templates', 'trials', 'Trial Templates',
  'Templates save a full trial configuration (game, roles, custom fields) so you can reuse it for future sessions without re-entering everything from scratch.',
  '[
    {"title": "Browse existing templates", "description": "Go to the Templates tab in the committee sidebar to see all available templates, including community templates from other societies.", "screenshot_caption": "Templates tab showing a list of saved and community templates"},
    {"title": "Use a template", "description": "Click Use Template on any entry to pre-fill the Create Trial modal with that configuration. You can still edit any field before submitting.", "screenshot_caption": "Use Template button on a template card"},
    {"title": "Save a new template", "description": "When creating a trial, tick the Save as Template box before clicking Create. Give the template a name and an optional description.", "screenshot_caption": "Save as Template option and name field in the Create Trial modal"},
    {"title": "Manage your templates", "description": "From the Templates tab, you can view, preview, or delete templates belonging to your university.", "screenshot_caption": "Template management options including delete and preview"}
  ]'::jsonb,
  '["Templates are shared within your university, so all committee members can reuse them.", "Community templates are contributed by other societies and can be a useful starting point for common games."]'::jsonb,
  5
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.live', 'trials', 'Running a Live Trial',
  'The live trial view is where you evaluate players across rounds. Players are distributed into lobbies, you rate them after each round, and the system generates suggested final teams.',
  '[
    {"title": "Review the lobby layout", "description": "Players are grouped into lobbies. Each player card shows their name, assigned role, rank, and any custom fields marked as card fields.", "screenshot_caption": "Live trial view with player cards arranged in lobbies"},
    {"title": "Mark attendance", "description": "Before the first round, open the attendance panel and confirm which players are present. Absent players are removed from the seeding.", "screenshot_caption": "Attendance panel with present and absent toggles for each player"},
    {"title": "Rate players after each round", "description": "Click on a player card to open the rating panel. Score them on each configured metric. Ratings accumulate across all rounds.", "screenshot_caption": "Player rating panel with per-metric score inputs"},
    {"title": "Advance to the next round", "description": "Click Advance Round to re-seed the lobbies based on accumulated ratings. Players are redistributed to face different opponents.", "screenshot_caption": "Advance Round button in the trial controls"},
    {"title": "Mark no-shows", "description": "If a player fails to appear during the session, mark them as a no-show from their card. They are excluded from further rounds and from the final teams.", "screenshot_caption": "No-show option accessible from a player card menu"},
    {"title": "View the final teams", "description": "After your final round, click End Trial to generate the suggested team placements based on all accumulated ratings.", "screenshot_caption": "Final teams view generated at the end of the trial"},
    {"title": "Edit final teams", "description": "Drag and drop players between teams or use the move controls to adjust the suggested lineup before saving.", "screenshot_caption": "Editable final teams with drag handles and move controls"},
    {"title": "Save teams", "description": "Click Save Teams to record the result. The teams are saved to the platform and can be published to your public page from the Teams tab.", "screenshot_caption": "Save Teams confirmation dialog"}
  ]'::jsonb,
  '["You can view the full rating history at any time using the History button in the top bar of the live view.", "On mobile, drag-and-drop for team editing works but a larger screen gives a better experience for that step."]'::jsonb,
  6
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.algorithm', 'trials', 'The Seeding Algorithm',
  'The seeding system distributes players into balanced lobbies and tracks performance across rounds. Understanding how it works helps you configure it effectively.',
  '[
    {"title": "Initial seeding", "description": "When a trial starts, players are distributed into lobbies using a combination of their game rank and any custom metric weights you configured on the Pre-Trial page. The Rank Bias slider controls the balance between rank influence and equal distribution.", "screenshot_caption": "Rank bias slider on the Pre-Trial page"},
    {"title": "Performance tracking across rounds", "description": "After each round, scores entered for each player feed into a running performance estimate. The system uses a TrueSkill-inspired model: each player has an estimated skill level (mu) and a confidence level (sigma). As more ratings are recorded, confidence increases and sigma decreases.", "screenshot_caption": "Player rating panel showing per-metric score inputs"},
    {"title": "Re-seeding between rounds", "description": "When you advance to the next round, lobbies are re-formed so that players with similar estimated skill are placed together. This surfaces genuine talent differences over multiple rounds rather than relying on a single impression.", "screenshot_caption": "Advance Round button triggering a re-seed"},
    {"title": "Custom metrics", "description": "You can add metrics beyond raw performance, for example communication or attitude. Assign each metric a weight between 0 and 1. A weight of 1 means that metric has equal influence to any other metric of weight 1. Metrics with weight 0 are recorded but do not affect seeding.", "screenshot_caption": "Custom metrics list with weight sliders on the Pre-Trial page"},
    {"title": "Final team generation", "description": "At the end of the trial, final teams are formed by ranking all players by their aggregate mu score and distributing them across teams so that each team has a similar combined rating. The result is a set of balanced teams ready for selection.", "screenshot_caption": "Final teams view with overall ratings displayed on each team card"}
  ]'::jsonb,
  '["The more rounds you run, the more accurate the seeding becomes. Two to three rounds is typical for most trials.", "Setting Rank Bias to 0 ignores in-game rank entirely and relies only on the ratings you record during the trial. This is useful for games where public rank is not a reliable indicator."]'::jsonb,
  7
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.editing', 'trials', 'Editing and Closing Trials',
  'You can edit a trial details or close it once recruitment is complete.',
  '[
    {"title": "Find the trial", "description": "In the Trials tab, locate the trial you want to modify in the Active section.", "screenshot_caption": "Active trials list in the Trials tab"},
    {"title": "Edit trial details", "description": "Click the pencil icon on the trial row to open the Edit Trial modal. You can update the title, date, description, and roles.", "screenshot_caption": "Edit Trial modal with editable fields"},
    {"title": "Update custom fields", "description": "In the edit modal, add, remove, or reorder the custom sign-up fields for this trial.", "screenshot_caption": "Custom fields editor inside the Edit Trial modal"},
    {"title": "Close the trial", "description": "When recruitment is complete, change the trial status to Closed. The sign-up link will no longer accept new submissions.", "screenshot_caption": "Status dropdown on the trial showing the Close option"},
    {"title": "Delete a trial", "description": "To permanently remove a trial, click the delete icon on the trial row and confirm the action. This cannot be undone.", "screenshot_caption": "Delete trial icon on the trial row and the confirmation dialog"}
  ]'::jsonb,
  '["Editing roles after sign-ups have been submitted may cause inconsistencies in existing player data. Make role changes before widely sharing the sign-up link.", "Closed trials remain visible in the Closed section of the Trials tab and their sign-up data is preserved."]'::jsonb,
  8
)
ON CONFLICT (slug) DO NOTHING;

-- ── Children of members ───────────────────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'members.committee', 'members', 'Committee Members',
  'The Members tab shows all current committee members. Presidents can add, remove, and update member roles from here.',
  '[
    {"title": "View the committee", "description": "Open the Members tab to see everyone with a committee role, their assigned roles, and contact details.", "screenshot_caption": "Committee members list with role badges"},
    {"title": "Add a member", "description": "Click Add Member, search by username or email, and assign them a role. They will gain access to the sections their role permits immediately.", "screenshot_caption": "Add member modal with username search and role selector"},
    {"title": "Edit a member", "description": "Click the edit icon on a member row to change their role assignment.", "screenshot_caption": "Edit member dialog with role dropdown"},
    {"title": "Remove a member", "description": "Click the remove icon to revoke their committee access. Their platform account is not deleted.", "screenshot_caption": "Remove member confirmation dialog"}
  ]'::jsonb,
  '["Only presidents can add or remove committee members. Regular committee members can view the list but not modify it.", "A member can hold multiple roles simultaneously."]'::jsonb,
  1
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'members.portal', 'members', 'Members Portal',
  'The Members Portal shows all users registered as members of your university and handles alumni applications.',
  '[
    {"title": "View members", "description": "Open the Members Portal tab to see a searchable list of all current verified members of your university.", "screenshot_caption": "Members Portal list with search and filter controls"},
    {"title": "Review alumni applications", "description": "Members who have graduated and applied for alumni status appear in the Alumni Applications section.", "screenshot_caption": "Alumni applications section with pending requests"},
    {"title": "Approve or reject", "description": "Click Approve or Reject on each application. Approved alumni retain read access to members-only content on your public page.", "screenshot_caption": "Approve and reject buttons on an alumni application"}
  ]'::jsonb,
  '["General members self-register via the public sign-up flow. You do not need to add them manually.", "Alumni status grants former members read access to certain content but not committee dashboard access."]'::jsonb,
  2
)
ON CONFLICT (slug) DO NOTHING;
