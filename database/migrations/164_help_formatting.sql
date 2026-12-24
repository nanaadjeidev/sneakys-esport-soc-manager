-- Add bold/italic formatting across all help topics and reorder trials.creating steps.
-- "Configure roles" moves to immediately after "Select a game".

-- ── trials.creating: reorder + format ─────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Not sure what to do? Start with a template",
    "description": "If this is your first trial or you are unsure how to configure roles and sign-up fields, use a **template** instead of filling everything in manually. Open the **Templates** tab in the sidebar to browse available templates, including ones shared by other societies. Click **Use Template** to pre-fill the Create Trial form. You can still edit any field before submitting.",
    "screenshot_caption": "Templates tab showing a list of saved and community templates"
  },
  {
    "title": "Check your prerequisites",
    "description": "Before creating a trial, confirm: (1) your role has the **Manage Teams** permission for the game, (2) you know the roles you want to fill and how many players per role, (3) you have decided which questions to ask sign-ups. If you are unsure about permissions, ask your committee president to check your role in the **Roles** tab.",
    "screenshot_caption": "Roles tab showing a role with Manage Teams permission enabled"
  },
  {
    "title": "Open the Trials tab",
    "description": "In the committee sidebar, click **Trials**.",
    "screenshot_caption": "Trials tab highlighted in the committee sidebar"
  },
  {
    "title": "Click Create New Trial",
    "description": "Press the **Create New Trial** button in the top-right area of the panel.",
    "screenshot_caption": "Trials list with the Create New Trial button in the top-right"
  },
  {
    "title": "Select a game",
    "description": "Choose from the games linked to your role. Only games you have **Manage Teams** permission for appear in this list. The selected game determines the **default roles** layout and which **Rank Selector** options are available on the sign-up form.",
    "screenshot_caption": "Game selection dropdown inside the Create Trial modal"
  },
  {
    "title": "Configure roles",
    "description": "Choose between **Default Roles** (the standard competitive roles for the selected game, with sensible player counts) or enable **Custom Roles** to define your own role names and player counts. The total player count across all roles determines how many candidates will be placed into final teams at the end of the trial. For a full explanation of the role system, character mappings, and how to configure them, see [[trials.roles|Team Roles and Character Mappings]].",
    "screenshot_caption": "Roles configuration panel showing default and custom role options"
  },
  {
    "title": "Enter a title",
    "description": "Give the trial a clear, descriptive name. This is the heading candidates see on the public sign-up page, for example: *Valorant Spring Trials 2025*.",
    "screenshot_caption": "Title field in the Create Trial form"
  },
  {
    "title": "Set the trial date",
    "description": "Select the date the live session will take place. This is shown to candidates on the sign-up page so they know when to be available.",
    "screenshot_caption": "Date field in the Create Trial form"
  },
  {
    "title": "Add a description (optional)",
    "description": "Use this to give candidates more context: what to expect on the day, skill level required, or any other relevant information. This is displayed beneath the title on the public sign-up page.",
    "screenshot_caption": "Description field in the Create Trial form"
  },
  {
    "title": "Set a max sign-ups cap (optional)",
    "description": "If you want to limit registrations to a specific number, enter a value here. Once the cap is reached, the sign-up form closes automatically. Leave blank to allow unlimited sign-ups.",
    "screenshot_caption": "Max sign-ups field in the Create Trial form"
  },
  {
    "title": "Set a sign-up deadline (optional)",
    "description": "Choose a date and time after which the form will stop accepting new sign-ups automatically. Useful if you want to stop registrations a day or two before the session to finalise your player list.",
    "screenshot_caption": "Sign-up deadline field in the Create Trial form"
  },
  {
    "title": "Review and customise sign-up fields",
    "description": "The sign-up form already includes core fields: **In-Game Name**, **Current Rank**, **Peak Rank**, **Preferred Role**, **Main Characters**, **Previous Competitive Experience**, and **Availability**. You can add extra questions, reorder fields, or remove optional ones. Toggle **Show on Card** for any field you want displayed on player cards during the live session.\n\nField types available:\n- **Short Text** and **Long Text**: free-form answers\n- **Multiple Choice**: a list of options you define\n- **Rank Selector**: players pick their rank from the game''s official rank list\n- **Role Selector**: players select their preferred role from the roles you configured\n- **Character Selector**: players pick their main characters or agents\n- **Rank Evidence**: players upload a screenshot or paste a tracker link to verify their rank",
    "screenshot_caption": "Custom fields editor showing all available field types"
  },
  {
    "title": "Configure Rank Evidence (recommended)",
    "description": "**Rank Evidence** is a dedicated field type that asks players to prove their stated rank. Candidates choose to either upload a screenshot of their rank or paste a link to a profile on a rank-tracking site such as *tracker.gg* or *Leetify*. You can then review this evidence in the **Sign-up Details** panel before accepting players.\n\nAdding a Rank Evidence field is strongly recommended if you plan to use the **Rank Bias** slider on the [[trials.pre-trial|Pre-Trial page]]. Without it, all ranks are self-reported and unverified.",
    "screenshot_caption": "Rank Evidence field on the sign-up form showing the upload and link options"
  },
  {
    "title": "Set a Primary Rank",
    "description": "If your form includes a **Rank Selector** field, tick the **Primary Rank** checkbox on that field. This designates it as the rank the algorithm uses for seeding and team sorting. Only one rank question can be the primary rank.\n\nImportant: the **Rank Bias** slider on the [[trials.pre-trial|Pre-Trial page]] is disabled unless a Primary Rank is configured. If you see a warning at the bottom of the form saying *No primary rank selected*, tick Primary Rank on your rank question before saving.",
    "screenshot_caption": "Primary Rank checkbox highlighted on a Rank Selector field in the Create Trial form"
  },
  {
    "title": "Save as a template (optional)",
    "description": "If you want to reuse this exact configuration for future trials, click **Save as Template** and give it a name before submitting. Templates are shared across your committee.",
    "screenshot_caption": "Save as Template option and template name field at the bottom of the form"
  },
  {
    "title": "Click Create",
    "description": "The trial is created and the sign-up link is displayed immediately. Copy the link and share it with candidates via Discord, social media, or your society website.",
    "screenshot_caption": "Confirmation view after creating a trial, showing the sign-up link and copy button"
  }
]$steps$ WHERE slug = 'trials.creating';

-- ── getting-started ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Log in and open the dashboard",
    "description": "Log in using the **Log In** button at the top right of any page. Once authenticated, navigate to your **Committee Dashboard** from the user menu in the top-right corner.",
    "screenshot_caption": "User menu open with the Committee Dashboard link visible"
  },
  {
    "title": "Navigate using the sidebar",
    "description": "The left **sidebar** lists every module available to you. The sections you see depend on the permissions your president has assigned to your role.",
    "screenshot_caption": "Committee sidebar showing available module tabs"
  },
  {
    "title": "Check your permissions",
    "description": "If a section is not visible, your role may not include that permission. Ask your committee president or an admin to update your role in the **Roles** tab.",
    "screenshot_caption": "Committee permissions overview in the Roles tab"
  }
]$steps$ WHERE slug = 'getting-started';

-- ── getting-started.president ──────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Contact a platform admin to register your university",
    "description": "Before anyone can access the **Committee Dashboard**, a platform admin must create your university''s entry and assign your account the President role. Contact the platform administrators to request this.",
    "screenshot_caption": ""
  },
  {
    "title": "Log in to your account",
    "description": "Go to the platform homepage and click **Log In** in the top-right corner. Use the email address and password linked to your account.",
    "screenshot_caption": "Log In button in the top-right navigation bar"
  },
  {
    "title": "Open the Committee Dashboard",
    "description": "After logging in, click your avatar or username in the top-right corner. A dropdown menu will appear. Click **Committee Dashboard** to open your society management panel. This link only appears once a committee role has been assigned to your account.",
    "screenshot_caption": "User menu dropdown open with the Committee Dashboard link highlighted"
  },
  {
    "title": "Run the Setup Guide",
    "description": "When you first enter the dashboard you will see a **Setup Guide** prompt at the bottom of the sidebar. Click it to step through initial configuration: linking your Discord server, adding contact details, creating roles, and inviting your first committee members.",
    "screenshot_caption": "Setup Guide prompt at the bottom of the committee sidebar"
  },
  {
    "title": "Configure Settings",
    "description": "Open the **Settings** tab in the sidebar to link your Discord server and add public contact information. Linking Discord is optional but enables notifications, role sync, and automated channel creation for trials.",
    "screenshot_caption": "Settings tab showing the Discord connection panel and contact info fields"
  },
  {
    "title": "Create roles for your committee",
    "description": "Open the **Roles** tab to create named roles for your committee, for example *Trial Organiser*, *Events Manager*, or *Welfare Officer*. Each role has a configurable set of permissions that control which tabs its members can see and use.",
    "screenshot_caption": "Roles tab showing the Create Role button and an existing role with permissions"
  },
  {
    "title": "Add committee members",
    "description": "Open the **Members** tab, click **Add Member**, search for each person by username or email, and assign them a role. They will gain access to the sections permitted by that role immediately.",
    "screenshot_caption": "Add Member dialog with search field and role assignment dropdown"
  }
]$steps$ WHERE slug = 'getting-started.president';

-- ── getting-started.committee-member ──────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Wait for your president to assign your role",
    "description": "Committee access is not automatic. Your society president needs to go to the **Members** tab in their dashboard, search for your account, and assign you a role. Once done you will have access immediately.",
    "screenshot_caption": ""
  },
  {
    "title": "Log in to your account",
    "description": "Go to the platform homepage and click **Log In** in the top-right corner. Use the same email address you used when signing up.",
    "screenshot_caption": "Log In button in the top-right navigation bar"
  },
  {
    "title": "Find the Committee Dashboard link",
    "description": "After logging in, click your avatar or username in the top-right corner of any page. A dropdown menu will appear. If your president has assigned you a role, you will see a **Committee Dashboard** link in this menu. Click it to open the dashboard. If the link is not there, your role has not been assigned yet.",
    "screenshot_caption": "User menu dropdown open with the Committee Dashboard link highlighted"
  },
  {
    "title": "Navigate using the sidebar",
    "description": "The left **sidebar** lists every module available to you. The sections you see depend on the permissions your president has assigned to your role.",
    "screenshot_caption": "Committee sidebar showing available module tabs based on role permissions"
  },
  {
    "title": "Understand what you cannot see",
    "description": "If a section is missing from your sidebar, your role does not include that permission. This is intentional: for example, only welfare officers see the **Welfare** tab, and only presidents see the **Roles** and **Settings** tabs. Ask your president to update your role if you need access to a section.",
    "screenshot_caption": ""
  },
  {
    "title": "Select your university if prompted",
    "description": "If your account is linked to more than one university, for example if you are on committee for multiple societies, you will see a **university selector** at the top of the sidebar. Choose the correct one before navigating.",
    "screenshot_caption": "University selector dropdown at the top of the committee sidebar"
  }
]$steps$ WHERE slug = 'getting-started.committee-member';

-- ── members.committee ──────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "View the committee",
    "description": "Open the **Members** tab to see everyone with a committee role, their assigned roles, and contact details.",
    "screenshot_caption": "Members tab showing the committee list with role badges"
  },
  {
    "title": "Add a member",
    "description": "Click **Add Member**, search by username or email, and assign them a role. They will gain access to the sections their role permits immediately.",
    "screenshot_caption": "Add Member dialog with search and role assignment"
  },
  {
    "title": "Edit a member",
    "description": "Click the **edit icon** on a member row to change their role assignment.",
    "screenshot_caption": "Edit icon on a committee member row"
  },
  {
    "title": "Remove a member",
    "description": "Click the **remove icon** to revoke their committee access. Their platform account is not deleted.",
    "screenshot_caption": "Remove icon on a committee member row"
  }
]$steps$ WHERE slug = 'members.committee';

-- ── members.portal ─────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "View members",
    "description": "Open the **Members Portal** tab to see a searchable list of all current verified members of your university.",
    "screenshot_caption": "Members Portal showing a searchable list of verified members"
  },
  {
    "title": "Review alumni applications",
    "description": "Members who have graduated and applied for alumni status appear in the **Alumni Applications** section.",
    "screenshot_caption": "Alumni Applications section with pending requests"
  },
  {
    "title": "Approve or reject",
    "description": "Click **Approve** or **Reject** on each application. Approved alumni retain read access to members-only content on your public page.",
    "screenshot_caption": "Approve and Reject buttons on an alumni application row"
  }
]$steps$ WHERE slug = 'members.portal';

-- ── trials (parent) ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Create a trial",
    "description": "Set the game, date, title, and the roles you want to fill. See [[trials.creating|Creating a Trial]] for a full walkthrough.",
    "screenshot_caption": "Pre-Trial page overview"
  },
  {
    "title": "Share the sign-up link",
    "description": "Applicants complete a customisable form on the public sign-up page. The link is generated automatically when you create the trial.",
    "screenshot_caption": "Trial row showing the sign-up link and copy button"
  },
  {
    "title": "Configure and launch",
    "description": "Use the **Pre-Trial** page to set seeding options and optional Discord channels, then start the session. See [[trials.pre-trial|Pre-Trial Setup]] for details.",
    "screenshot_caption": "Pre-Trial page overview"
  },
  {
    "title": "Evaluate and save",
    "description": "Rate players across rounds, review the suggested final teams, edit if needed, and click **Save Teams** to record the result.",
    "screenshot_caption": "Live trial view with player cards and final team layout"
  }
]$steps$ WHERE slug = 'trials';

-- ── trials.signups ─────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Locate the trial",
    "description": "In the **Trials** tab, find the trial you want to review in the **Active** section.",
    "screenshot_caption": "Active trials list in the Trials tab"
  },
  {
    "title": "Open sign-ups",
    "description": "Click the **eye icon** (View sign-ups) on the trial row to open the sign-ups panel.",
    "screenshot_caption": "Trial row with the view sign-ups eye icon highlighted"
  },
  {
    "title": "Browse sign-ups",
    "description": "Each applicant is listed with their submitted details. Use the **search** or **filter** controls to narrow the list.",
    "screenshot_caption": "Sign-ups list panel with search and filter controls"
  },
  {
    "title": "View applicant details",
    "description": "Click on any applicant to open the **Sign-up Details** modal. This shows all their answers, including custom field responses and any **Rank Evidence** they submitted.",
    "screenshot_caption": "Sign-up Details modal showing all applicant responses"
  },
  {
    "title": "Copy the sign-up link",
    "description": "Use the **copy icon** on the trial row to copy the public sign-up URL and share it with additional candidates.",
    "screenshot_caption": "Copy link icon on the trial row"
  }
]$steps$ WHERE slug = 'trials.signups';

-- ── trials.pre-trial ──────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open the Pre-Trial page",
    "description": "In the **Trials** tab, click the **Organise** button on the trial you want to run.",
    "screenshot_caption": "Organise button on an active trial row"
  },
  {
    "title": "Review the player list",
    "description": "All accepted and pending players are shown in seeding order. Check that the list matches who you expect. Players with a rank that looks incorrect can be edited before the session starts.",
    "screenshot_caption": "Player list on the Pre-Trial page in seeding order"
  },
  {
    "title": "Edit player ranks if needed",
    "description": "Each player card shows the rank they submitted on the sign-up form. Because ranks are self-selected, they may not always be accurate. Click the **pencil icon** next to a player''s rank badge to override it. Changes apply only to this session and do not alter the original sign-up data.",
    "screenshot_caption": "Player rank badge with the pencil icon for inline editing"
  },
  {
    "title": "Set lobby count and team size",
    "description": "Choose how many lobbies to run in parallel and the target team size. These values determine how players are distributed across the session.",
    "screenshot_caption": "Lobby count and team size controls on the Pre-Trial page"
  },
  {
    "title": "Configure rank influence",
    "description": "The **Rank Bias** slider controls how heavily a player''s rank affects the initial seeding and final team generation. At **0%** the algorithm ignores rank entirely and relies only on in-session ratings. At **100%** rank is the primary factor. A value around **50%** balances both. See [[trials.algorithm|The Seeding Algorithm]] for a full explanation.",
    "screenshot_caption": "Rank Bias slider on the Pre-Trial page"
  },
  {
    "title": "Add custom trial metrics (optional)",
    "description": "Define specific skills you want to score during the session, for example *Communication*, *Game Sense*, or *Mechanical Skill*. Assign each metric a **weight** to control how much it influences the final seeding relative to raw performance.",
    "screenshot_caption": "Custom metrics panel with weight sliders"
  },
  {
    "title": "Set up Discord (optional)",
    "description": "If your server is linked in **Settings**, expand the **Discord** section to create or select a staging voice channel, lobby channels, and an announcements channel. Channels can be created automatically using the create buttons in this section.",
    "screenshot_caption": "Discord setup section on the Pre-Trial page"
  },
  {
    "title": "Start the trial",
    "description": "When everything is configured and you have verified player ranks, click **Start Trial**. This locks further sign-ups and opens the [[trials.live|live session view]].",
    "screenshot_caption": "Start Trial button at the bottom of the Pre-Trial page"
  }
]$steps$ WHERE slug = 'trials.pre-trial';

-- ── trials.templates ──────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Browse existing templates",
    "description": "Go to the **Templates** tab in the committee sidebar to see all available templates, including *community templates* from other societies.",
    "screenshot_caption": "Templates tab showing saved and community templates"
  },
  {
    "title": "Use a template",
    "description": "Click **Use Template** on any entry to pre-fill the **Create Trial** form with that configuration. You can still edit any field before submitting.",
    "screenshot_caption": "Use Template button on a template card"
  },
  {
    "title": "Save a new template",
    "description": "When creating a trial, tick the **Save as Template** box before clicking **Create**. Give the template a name and an optional description.",
    "screenshot_caption": "Save as Template checkbox and name field at the bottom of the Create Trial form"
  },
  {
    "title": "Manage your templates",
    "description": "From the **Templates** tab, you can view, preview, or delete templates belonging to your university.",
    "screenshot_caption": "Templates tab with manage options on each entry"
  }
]$steps$ WHERE slug = 'trials.templates';

-- ── trials.live ───────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Review the lobby layout",
    "description": "Players are grouped into lobbies. Each **player card** shows their name, assigned role, rank, and any custom fields marked as **Show on Card** during trial creation.",
    "screenshot_caption": "Live trial lobby layout with player cards"
  },
  {
    "title": "Mark attendance",
    "description": "Before the first round, open the **attendance panel** and confirm which players are present. Absent players are removed from seeding for the session.",
    "screenshot_caption": "Attendance panel with present and absent toggles"
  },
  {
    "title": "Rate players after each round",
    "description": "Click on a player card to open the **rating panel**. Score them on each configured metric. Ratings accumulate across all rounds and feed into the seeding algorithm.",
    "screenshot_caption": "Player rating panel with metric sliders"
  },
  {
    "title": "Advance to the next round",
    "description": "Click **Advance Round** to re-seed the lobbies based on accumulated ratings. Players are redistributed to face different opponents.",
    "screenshot_caption": "Advance Round button in the live session toolbar"
  },
  {
    "title": "Mark no-shows",
    "description": "If a player fails to appear during the session, mark them as a **no-show** from their card. They are excluded from further rounds and from the final team generation.",
    "screenshot_caption": "No-show option on a player card"
  },
  {
    "title": "View the final teams",
    "description": "After your final round, click **End Trial** to generate the suggested team placements based on all accumulated ratings.",
    "screenshot_caption": "End Trial button and final team view"
  },
  {
    "title": "Edit final teams",
    "description": "**Drag and drop** players between teams or use the move controls to adjust the suggested lineup before saving.",
    "screenshot_caption": "Final team editor with drag-and-drop player cards"
  },
  {
    "title": "Save teams",
    "description": "Click **Save Teams** to record the result. The teams are saved to the platform and can be published to your public page from the **Teams** tab.",
    "screenshot_caption": "Save Teams button in the final team editor"
  }
]$steps$ WHERE slug = 'trials.live';

-- ── trials.algorithm ──────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Initial seeding",
    "description": "When a trial starts, players are distributed into lobbies using a combination of their in-game rank and the **Rank Bias** setting you chose on the [[trials.pre-trial|Pre-Trial page]]. Players with similar estimated skill are placed in the same lobby so every round is competitive from the start.",
    "screenshot_caption": "Pre-Trial seeding configuration showing Rank Bias slider"
  },
  {
    "title": "Performance tracking across rounds",
    "description": "After each round, scores entered for each player feed into a running performance estimate. The system uses a **TrueSkill**-inspired Bayesian model: each player has a *mu* value (estimated skill) and a *sigma* value (uncertainty). Sigma decreases as more data is collected, making later estimates more reliable.",
    "screenshot_caption": "Rating panel showing per-round scores accumulating"
  },
  {
    "title": "Re-seeding between rounds",
    "description": "When you click **Advance Round**, lobbies are re-formed so that players with similar estimated skill are placed together. This progressive refinement means each successive round produces better, more accurate matches.",
    "screenshot_caption": "Advance Round triggering re-seeding of lobbies"
  },
  {
    "title": "Custom metrics",
    "description": "You can add metrics beyond raw performance, for example *Communication* or *Attitude*. Assign each metric a **weight** between 0 and 100 to control how much it influences the final aggregate score relative to in-game performance.",
    "screenshot_caption": "Custom metrics panel with named metrics and weight sliders"
  },
  {
    "title": "Final team generation",
    "description": "At the end of the trial, final teams are formed by ranking all players by their aggregate **mu** score and distributing them across teams using a snake-draft pattern. This ensures each team has a comparable overall skill level.",
    "screenshot_caption": "Final team view with players distributed by aggregate score"
  }
]$steps$ WHERE slug = 'trials.algorithm';

-- ── trials.editing ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Find the trial",
    "description": "In the **Trials** tab, locate the trial you want to modify in the **Active** section.",
    "screenshot_caption": "Active trials list in the Trials tab"
  },
  {
    "title": "Edit trial details",
    "description": "Click the **pencil icon** on the trial row to open the **Edit Trial** modal. You can update the title, date, description, and role configuration.",
    "screenshot_caption": "Edit Trial modal with editable fields"
  },
  {
    "title": "Update custom fields",
    "description": "In the edit modal, add, remove, or reorder the custom sign-up fields for this trial.",
    "screenshot_caption": "Custom fields section inside the Edit Trial modal"
  },
  {
    "title": "Close the trial",
    "description": "When recruitment is complete, change the trial status to **Closed**. The sign-up link will no longer accept new submissions.",
    "screenshot_caption": "Trial status control showing the Close option"
  },
  {
    "title": "Delete a trial",
    "description": "To permanently remove a trial, click the **delete icon** on the trial row and confirm the action. This cannot be undone.",
    "screenshot_caption": "Delete confirmation dialog on a trial row"
  }
]$steps$ WHERE slug = 'trials.editing';

-- ── roles ──────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open the Roles tab",
    "description": "Navigate to **Roles** in the committee sidebar. This tab is only visible to presidents and admins.",
    "screenshot_caption": "Roles tab highlighted in the committee sidebar"
  },
  {
    "title": "Create a new role",
    "description": "Click **Create Role**, give it a descriptive name such as *Events Manager* or *Trial Organiser*, and submit.",
    "screenshot_caption": "Create Role button and name input in the Roles tab"
  },
  {
    "title": "Edit permissions",
    "description": "Click the **permissions icon** on a role row to open the permissions editor. Toggle each permission on or off using the checkboxes.",
    "screenshot_caption": "Permissions editor showing toggles for each module permission"
  },
  {
    "title": "Assign the role to a member",
    "description": "Go to the **Members** tab, open the edit dialog for the relevant person, and assign the new role.",
    "screenshot_caption": "Member edit dialog with role assignment dropdown"
  }
]$steps$ WHERE slug = 'roles';

-- ── teams ──────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "View existing teams",
    "description": "Open the **Teams** tab to see all teams grouped by category.",
    "screenshot_caption": "Teams tab showing teams grouped into categories"
  },
  {
    "title": "Create a team",
    "description": "Click **Create Team**, give it a name, select a game, and choose a category.",
    "screenshot_caption": "Create Team dialog with name, game, and category fields"
  },
  {
    "title": "Manage the roster",
    "description": "Open a team to add or remove players. Players must be registered members of your university.",
    "screenshot_caption": "Team detail panel showing the player roster with add and remove controls"
  },
  {
    "title": "Manage categories",
    "description": "Use the **Categories** button to create or rename categories such as *Varsity*, *Academy*, or *Casual*.",
    "screenshot_caption": "Categories manager showing existing categories with rename and delete options"
  }
]$steps$ WHERE slug = 'teams';

-- ── events ─────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open Events",
    "description": "Click **Events** in the sidebar. This tab is visible if your role has the **Manage Events** permission.",
    "screenshot_caption": "Events tab highlighted in the committee sidebar"
  },
  {
    "title": "Create an event",
    "description": "Click **Create Event**. Fill in the title, date, time, description, and location.",
    "screenshot_caption": "Create Event form with title, date, and location fields"
  },
  {
    "title": "Set RSVP options",
    "description": "Enable **RSVPs** and optionally set a maximum attendance cap. Members can RSVP directly from the public university page.",
    "screenshot_caption": "RSVP options panel with the enable toggle and cap field"
  },
  {
    "title": "Publish",
    "description": "Events are visible on your public university page as soon as they are saved.",
    "screenshot_caption": "Saved event appearing on the public university page"
  },
  {
    "title": "View RSVPs",
    "description": "Open an event to see who has RSVPd and their attendance status.",
    "screenshot_caption": "Event detail showing the RSVP list with attendance status"
  },
  {
    "title": "Edit or delete",
    "description": "Use the **edit** or **delete** buttons on any event row to update details or remove it.",
    "screenshot_caption": "Edit and delete buttons on an event row"
  }
]$steps$ WHERE slug = 'events';

-- ── meetings ───────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Schedule a meeting",
    "description": "Click **New Meeting** and enter the title, date, time, and a brief description.",
    "screenshot_caption": "New Meeting dialog with date and title fields"
  },
  {
    "title": "Open a meeting",
    "description": "Click on any entry in the meetings list to open its detail panel.",
    "screenshot_caption": "Meetings list with a meeting selected and its detail panel open"
  },
  {
    "title": "Record attendance",
    "description": "In the meeting panel, mark which committee members were present.",
    "screenshot_caption": "Attendance section with committee member checkboxes"
  },
  {
    "title": "Write meeting notes",
    "description": "Use the **notes editor** to record agenda items and decisions. The editor supports **Markdown** formatting.",
    "screenshot_caption": "Notes editor with Markdown formatting applied"
  },
  {
    "title": "Add action items",
    "description": "Action items can be added directly from the notes panel with an **assignee** and **due date**.",
    "screenshot_caption": "Action item row with assignee and due date fields"
  },
  {
    "title": "Share notes",
    "description": "Click **Post to Discord** to share the meeting minutes to your linked Discord server.",
    "screenshot_caption": "Post to Discord button in the meeting detail panel"
  }
]$steps$ WHERE slug = 'meetings';

-- ── tasks ──────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open Tasks",
    "description": "Click **Tasks** in the sidebar.",
    "screenshot_caption": "Tasks tab highlighted in the committee sidebar"
  },
  {
    "title": "Create a task",
    "description": "Click **New Task**, fill in the title and description, and set a due date.",
    "screenshot_caption": "New Task dialog with title, description, and due date fields"
  },
  {
    "title": "Assign a task",
    "description": "Select a committee member from the **Assignee** dropdown to assign responsibility.",
    "screenshot_caption": "Assignee dropdown on a task"
  },
  {
    "title": "Update task status",
    "description": "Use the status control on a task to move it between **To Do**, **In Progress**, and **Done**.",
    "screenshot_caption": "Task status control showing the three states"
  },
  {
    "title": "Filter and search",
    "description": "Use the **filter bar** above the list to view tasks by assignee or status.",
    "screenshot_caption": "Filter bar above the task list"
  }
]$steps$ WHERE slug = 'tasks';

-- ── page ───────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open Public Page",
    "description": "Click **Public Page** in the sidebar.",
    "screenshot_caption": "Public Page tab highlighted in the committee sidebar"
  },
  {
    "title": "Add a section",
    "description": "Click **Add Section** and choose from available types such as *Announcements*, *Events*, *Teams*, *Committee Members*, or *Articles*.",
    "screenshot_caption": "Add Section picker showing available section types"
  },
  {
    "title": "Edit a section",
    "description": "Click the **edit icon** on any section to change its title, content, or display settings.",
    "screenshot_caption": "Edit icon on a page section row"
  },
  {
    "title": "Reorder sections",
    "description": "Drag sections up or down using the **drag handle** on the left side of each row.",
    "screenshot_caption": "Drag handle on a section row with reordering in progress"
  },
  {
    "title": "Upload images",
    "description": "For sections that support images such as the banner or gallery, use the **upload button** to add photos.",
    "screenshot_caption": "Upload button on an image-supporting section"
  },
  {
    "title": "Manage articles",
    "description": "Use the **Articles** sub-section to write and publish long-form content visible on your page.",
    "screenshot_caption": "Articles sub-section with create and manage options"
  },
  {
    "title": "Record achievements",
    "description": "Add your society''s competitive achievements. These appear in a dedicated section on the public profile.",
    "screenshot_caption": "Achievements section with add achievement controls"
  }
]$steps$ WHERE slug = 'page';

-- ── welfare ────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open Welfare",
    "description": "Click **Welfare** in the sidebar. Only welfare officers, presidents, and admins can access this section.",
    "screenshot_caption": "Welfare tab highlighted in the committee sidebar"
  },
  {
    "title": "View open tickets",
    "description": "All active welfare concerns are listed with their **priority level** and current **status**.",
    "screenshot_caption": "Welfare ticket list showing priority and status badges"
  },
  {
    "title": "Open a ticket",
    "description": "Click on any ticket to view the full details, timeline, and notes recorded so far.",
    "screenshot_caption": "Welfare ticket detail panel with timeline and notes"
  },
  {
    "title": "Add a note",
    "description": "Use the **Add Note** field to record actions taken or updates to the situation.",
    "screenshot_caption": "Add Note field at the bottom of a ticket detail panel"
  },
  {
    "title": "Update status",
    "description": "Change the ticket status to **In Progress**, **Resolved**, or **Closed** as the situation develops.",
    "screenshot_caption": "Status control on a welfare ticket showing the available states"
  }
]$steps$ WHERE slug = 'welfare';

-- ── mail ───────────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open Society Mail",
    "description": "Click **Society Mail** in the sidebar.",
    "screenshot_caption": "Society Mail tab highlighted in the committee sidebar"
  },
  {
    "title": "Compose a message",
    "description": "Click **Compose**, search for the recipient society by name, enter a subject and body, then send.",
    "screenshot_caption": "Compose dialog with recipient search, subject, and body fields"
  },
  {
    "title": "View your inbox",
    "description": "Incoming messages appear in the **inbox**. Unread messages are highlighted and the count is shown as a badge in the sidebar.",
    "screenshot_caption": "Inbox showing unread message highlights and sidebar badge"
  },
  {
    "title": "Reply to a message",
    "description": "Open a message thread and use the **reply box** at the bottom to respond.",
    "screenshot_caption": "Message thread with reply box at the bottom"
  }
]$steps$ WHERE slug = 'mail';

-- ── settings ───────────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open Settings",
    "description": "Click **Settings** in the sidebar. This tab is only visible to presidents and admins.",
    "screenshot_caption": "Settings tab highlighted in the committee sidebar"
  },
  {
    "title": "Link a Discord server",
    "description": "In the **Discord** section, click **Connect Server** and authorise the bot for your server. This enables Discord notifications and automated channel creation for trials.",
    "screenshot_caption": "Discord section showing the Connect Server button"
  },
  {
    "title": "Select channels",
    "description": "After linking, choose which channels to use for announcements, trial notifications, and welfare alerts.",
    "screenshot_caption": "Channel selection dropdowns in the Discord settings"
  },
  {
    "title": "Update contact information",
    "description": "In the **Contact Info** section, add a public email address, social media links, and a website URL. These appear on your public university profile page.",
    "screenshot_caption": "Contact Info section with email, social, and website fields"
  }
]$steps$ WHERE slug = 'settings';

-- ── scrims (parent) ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Two levels of access",
    "description": "All users can browse the board and read open requests. Only **team captains** can post requests, apply to other teams, and manage match results. See [[scrims.captain|Team Captains]] for the full captain guide.",
    "screenshot_caption": "Scrims Board showing open requests visible to all users"
  },
  {
    "title": "How to become a team captain",
    "description": "Team captains are assigned by committee members in the **Committee Dashboard** under the **Teams** tab. A committee member with the **Manage Teams** permission can open your team and designate any registered member as its captain.",
    "screenshot_caption": "Committee Teams tab showing the captain assignment field on a team"
  }
]$steps$ WHERE slug = 'scrims';

-- ── scrims.browsing ────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Open the Scrims Board",
    "description": "Navigate to the **Scrims Board** from the homepage navigation. You do not need an account to browse.",
    "screenshot_caption": "Scrims Board link in the homepage navigation"
  },
  {
    "title": "Read a request card",
    "description": "Each card shows the posting team, their university, the game, the match type (*scrim* or *exhibition*), the preferred date and time, and any notes from the captain.",
    "screenshot_caption": "A request card showing team, game, and match details"
  },
  {
    "title": "Filter by game or match type",
    "description": "Use the **filter dropdowns** at the top of the board to narrow results to a specific game or to show only scrims or only exhibition matches.",
    "screenshot_caption": "Filter bar at the top of the Scrims Board"
  },
  {
    "title": "What you cannot do without being a captain",
    "description": "If you are not a team captain, the **Apply** button on each card is not available. You can read all requests and see all match details, but cannot interact. See [[scrims.captain|Team Captains]] to learn how captains are assigned.",
    "screenshot_caption": "Request card with the Apply button greyed out for non-captains"
  }
]$steps$ WHERE slug = 'scrims.browsing';

-- ── scrims.captain ─────────────────────────────────────────────────────────────
UPDATE help_topics SET steps = $steps$[
  {
    "title": "Post a request to the board",
    "description": "Click **Post Request** in the top bar. Select your team, the game, and whether this is a *scrim* or *exhibition*. Optionally set a preferred date and add a note for potential opponents. The request appears publicly on the board immediately.",
    "screenshot_caption": "Post Request dialog with team, game, type, and notes fields"
  },
  {
    "title": "Challenge a specific team directly",
    "description": "Click **Challenge Team** to send a targeted invite to a team you already know. Search for the team by name and fill in the same details as a board post. The challenged team captain will see the invite in their **My Matches** panel as a pending invite. It does not appear on the public board.",
    "screenshot_caption": "Challenge Team modal with team search and match details"
  },
  {
    "title": "Apply to someone else's request",
    "description": "Find a request card on the board that matches what you are looking for. Click **Apply** on the card. You may include an optional message to the other captain. Your application will appear in their incoming applications list. Once applied, the button changes to **Request Sent**.",
    "screenshot_caption": "Apply button on a request card and the Request Sent confirmation state"
  },
  {
    "title": "Review and respond to incoming applications",
    "description": "Open the **My Matches** panel on the right side of the board. Incoming applications appear at the top. Click **Accept** to confirm the match or **Decline** to reject and allow other teams to keep applying.",
    "screenshot_caption": "My Matches panel showing incoming applications with Accept and Decline buttons"
  },
  {
    "title": "Accept or decline a direct challenge",
    "description": "If another captain has challenged your team directly, the invite appears at the top of your **My Matches** panel with **Accept** and **Decline** options.",
    "screenshot_caption": "Direct challenge in My Matches panel with Accept and Decline buttons"
  },
  {
    "title": "Open the match dashboard",
    "description": "Once a match is confirmed, click on it in the **My Matches** panel to open the **Match Dashboard**. The dashboard shows the current score, game history, and the result recording controls.",
    "screenshot_caption": "Match Dashboard showing score, history, and result controls"
  },
  {
    "title": "Record a game result",
    "description": "In the **Match Dashboard**, click **Record Result** for the current game. Select the winning team and optionally add a short note.",
    "screenshot_caption": "Record Result dialog with winning team selection"
  },
  {
    "title": "Finish the match",
    "description": "Once enough games have been played to determine a winner, the match dashboard shows the final result and marks the match as complete.",
    "screenshot_caption": "Match Dashboard showing a completed match with final score"
  }
]$steps$ WHERE slug = 'scrims.captain';

-- ── Amend trials.roles: Rocket League has no roles at all ─────────────────────
-- Remove the Rocket League custom role suggestion; RL is purely skill-based.
UPDATE help_topics SET steps = jsonb_set(
  steps,
  '{5,description}',
  '"Some games have no universally agreed role structure and load with an empty role list. *Counter-Strike 2* is a common example: every player uses the same toolkit, so there are no official categories. *Rocket League* is similar, there are no meaningful role classifications and trials are best run as pure skill assessments with no role configuration at all. For CS2 you can optionally define your own if your community uses them, for example *AWPer*, *Entry Fragger*, *IGL*, and *Support*."'::jsonb
) WHERE slug = 'trials.roles';
