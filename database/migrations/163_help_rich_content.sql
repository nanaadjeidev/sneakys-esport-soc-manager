-- Add steps_label (nullable TEXT, NULL renders as "Steps") and
-- related_topics (JSONB array of {slug, label} objects for "See Also" links).
-- Also rewrite trials.roles content with bold/italic markers and cross-links.

ALTER TABLE help_topics
  ADD COLUMN IF NOT EXISTS steps_label TEXT,
  ADD COLUMN IF NOT EXISTS related_topics JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Informational topics that should not say "Steps"
UPDATE help_topics SET steps_label = 'Key Concepts'
WHERE slug IN ('trials.roles', 'trials.algorithm');

-- Cross-links for the trials section
UPDATE help_topics SET related_topics = '[
  {"slug": "trials.creating", "label": "Creating a Trial"},
  {"slug": "trials.roles", "label": "Team Roles and Character Mappings"}
]'::jsonb WHERE slug = 'trials.overview';

UPDATE help_topics SET related_topics = '[
  {"slug": "trials.roles", "label": "Team Roles and Character Mappings"},
  {"slug": "trials.templates", "label": "Trial Templates"},
  {"slug": "trials.signups", "label": "Managing Sign-ups"}
]'::jsonb WHERE slug = 'trials.creating';

UPDATE help_topics SET related_topics = '[
  {"slug": "trials.creating", "label": "Creating a Trial"},
  {"slug": "trials.pre-trial", "label": "Pre-Trial Setup"},
  {"slug": "trials.algorithm", "label": "The Seeding Algorithm"}
]'::jsonb WHERE slug = 'trials.roles';

UPDATE help_topics SET related_topics = '[
  {"slug": "trials.pre-trial", "label": "Pre-Trial Setup"}
]'::jsonb WHERE slug = 'trials.signups';

UPDATE help_topics SET related_topics = '[
  {"slug": "trials.algorithm", "label": "The Seeding Algorithm"},
  {"slug": "trials.roles", "label": "Team Roles and Character Mappings"},
  {"slug": "trials.live", "label": "Running a Live Trial"}
]'::jsonb WHERE slug = 'trials.pre-trial';

UPDATE help_topics SET related_topics = '[
  {"slug": "trials.roles", "label": "Team Roles and Character Mappings"},
  {"slug": "trials.pre-trial", "label": "Pre-Trial Setup"}
]'::jsonb WHERE slug = 'trials.algorithm';

UPDATE help_topics SET related_topics = '[
  {"slug": "trials.pre-trial", "label": "Pre-Trial Setup"},
  {"slug": "trials.editing", "label": "Editing and Closing Trials"}
]'::jsonb WHERE slug = 'trials.live';

-- Rewrite trials.roles steps with bold/italic markers and cleaner prose
UPDATE help_topics SET steps = '[
  {
    "title": "Default roles loaded from the game",
    "description": "When you select a game in the **Create Trial** form, the **Team Roles** section automatically fills with that game''s standard community roles and sensible default spot counts. For example, selecting *Valorant* gives you Duelist (2), Initiator (1), Sentinel (1), and Controller (1). Selecting *League of Legends* gives you Top (1), Jungle (1), Mid (1), ADC (1), and Support (1). If these defaults suit your session you do not need to change anything.",
    "screenshot_caption": "Team Roles section showing default Valorant roles with counts pre-filled"
  },
  {
    "title": "Role counts and preference-only slots",
    "description": "Each role displays a count using the **+** and **-** buttons. This number is how many dedicated spots you are recruiting for that role. Setting a count to **zero** converts it to a *preference-only* role, shown with a ''pref. only'' tag. If a **Role Selector** field has been added to the sign-up form, a zero-count role still appears in it so players can express a preference for that role, but no spots are allocated to it. This is useful for roles like Flex, or for a Support variant you want to track without locking spots to it.",
    "screenshot_caption": "Role entry with count at zero showing the ''pref. only'' tag beside the role name"
  },
  {
    "title": "Flex: the always-present fallback role",
    "description": "Every trial includes a **Flex** role that cannot be deleted. Flex means the player is comfortable filling any position on the team. Set Flex to a count of zero if you have no dedicated Flex spots but still want to identify flexible players, or give it a count to actively recruit players without a fixed role. Flex players are particularly valuable to the seeding algorithm when filling gaps in team compositions.",
    "screenshot_caption": "Flex role entry showing the fixed label and count behaviour"
  },
  {
    "title": "Customising roles",
    "description": "Tick **Customize Roles** in the top-right of the Team Roles section to enable editing. You can rename any role, add new ones, remove unwanted ones, and adjust counts freely. Custom roles are where community subdivisions live: for example, you might split Valorant''s default Duelist into *Entry Duelist* and *Flash Duelist*, or split Damage in Overwatch 2 into *Main DPS* and *Flex DPS*. The total player count across all roles cannot exceed the game''s maximum team size.",
    "screenshot_caption": "Team Roles section with Customize Roles ticked, showing editable name fields, Remove buttons, and the Add Role button"
  },
  {
    "title": "Role descriptions",
    "description": "Below each role name there is an optional description field. This text appears as a tooltip next to the role on the public sign-up form when candidates are selecting their preferred position. Use it to clarify what the role involves, for example: *Frontline tank who creates space and absorbs damage so carries can operate safely.* Clear descriptions help players self-select accurately, which improves the quality of data you collect.",
    "screenshot_caption": "Role description field beneath a role name, with example tooltip text entered"
  },
  {
    "title": "Games without predefined roles",
    "description": "Some games have no universally agreed role structure and load with an empty role list. *Counter-Strike 2* and *Rocket League* are examples: every player uses the same toolkit, so there are no official categories. You can run a trial with no roles at all and assess players purely on skill, or tick **Customize Roles** and define your own classifications. Common examples for CS2 are *AWPer*, *Entry Fragger*, *IGL*, and *Support*. For Rocket League: *Boost*, *Demo*, and *Rotate*.",
    "screenshot_caption": "Empty Team Roles section for Counter-Strike 2, with Customize Roles ready to use"
  },
  {
    "title": "Character-Role Mappings",
    "description": "For games that have a character or agent roster (Valorant, League of Legends, Overwatch 2, Marvel Rivals, and others), a **Configure Characters** button appears below the role list. Clicking it opens a modal where you can assign each character to a role. For example, you might assign Jett, Neon, Raze, Reyna, and Phoenix to *Duelist* in Valorant. Each character can only be assigned to one role. Once saved, a summary shows how many characters are mapped per role. This step is optional but strongly recommended if you plan to use the Rank Bias seeding controls.",
    "screenshot_caption": "Configure Characters modal showing agents with role assignment dropdowns"
  },
  {
    "title": "How roles appear during the trial",
    "description": "Role information surfaces in two places once the session is running. If you added a **Role Selector** field to the sign-up form, each player''s stated preferred role appears on their player card during the live session. If you configured character mappings, an *inferred role* based on their main characters also appears on the card. The seeding algorithm uses both sources to distribute players across teams so each team has a balanced role spread before the first match begins.",
    "screenshot_caption": "Player card during a live session showing stated role and inferred role from character mappings"
  }
]'::jsonb WHERE slug = 'trials.roles';
