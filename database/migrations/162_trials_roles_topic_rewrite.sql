-- Rewrite trials.roles to cover both conceptual background and practical setup:
-- role counts, preference-only, Customize Roles toggle, descriptions,
-- games without predefined roles, and the character mapping editor.

UPDATE help_topics
SET
  intro = 'Roles are how the trial categorises players by their preferred position or playstyle. How you configure them depends entirely on the game: some games load with standard community roles already set up, others start with an empty list, and some communities use more specific subdivisions than the defaults provide. All of these cases are supported, and you have full control over the final configuration.',
  steps = '[
    {
      "title": "Default roles loaded from the game",
      "description": "When you select a game in the Create Trial form, the Team Roles section automatically fills with that game''s standard community roles and sensible default spot counts. For example, selecting Valorant gives you Duelist (2), Initiator (1), Sentinel (1), and Controller (1). League of Legends gives you Top (1), Jungle (1), Mid (1), ADC (1), and Support (1). If these defaults suit your session you do not need to change anything.",
      "screenshot_caption": "Team Roles section showing default Valorant roles with counts pre-filled"
    },
    {
      "title": "Role counts and preference-only slots",
      "description": "Each role displays a count using the + and - buttons. This number is how many dedicated spots you are recruiting for that role. Setting a count to zero converts it to a preference-only role, shown with a ''pref. only'' tag. If a Role Selector field has been added to the sign-up form, a zero-count role still appears in it so players can express a preference for that role, but no spots are allocated to it. This is useful for roles like Flex, or for a Support variant you want to track without locking spots to it.",
      "screenshot_caption": "Role entry with count at zero showing the ''pref. only'' tag beside the role name"
    },
    {
      "title": "Flex: the always-present fallback role",
      "description": "Every trial includes a Flex role that cannot be deleted. Flex means the player is comfortable filling any position on the team. You can set Flex to a count of zero (preference only) if you have no dedicated Flex spots but still want to identify flexible players, or give it a count to actively recruit players without a fixed role. Flex players are particularly valuable to the seeding algorithm when filling gaps in team compositions.",
      "screenshot_caption": "Flex role entry showing the fixed label and the count and preference-only behaviour"
    },
    {
      "title": "Customising roles",
      "description": "To rename, add, or remove roles, tick the Customize Roles checkbox in the top-right of the Team Roles section. This unlocks the role name fields and reveals Remove buttons on each row. Use Add Role at the bottom to create new entries. Custom roles are where community subdivisions live: for example, you might split Valorant''s default Duelist into Entry Duelist and Flash Duelist, or split Damage in Overwatch 2 into Main DPS and Flex DPS. The total player count across all roles cannot exceed the game''s maximum team size.",
      "screenshot_caption": "Team Roles section with Customize Roles ticked, showing editable name fields, Remove buttons, and the Add Role button"
    },
    {
      "title": "Role descriptions",
      "description": "Below each role name there is an optional description field. This text appears as a tooltip next to the role on the public sign-up form when candidates are selecting their preferred position. Use it to clarify what the role involves, for example: ''Frontline tank who creates space and absorbs damage so carries can operate safely.'' Clear descriptions help players self-select accurately, which improves the quality of data you collect.",
      "screenshot_caption": "Role description field beneath a role name, with example tooltip text entered"
    },
    {
      "title": "Games without predefined roles (CS2, Rocket League)",
      "description": "Some games have no universally agreed role structure and load with an empty role list. Counter-Strike 2 and Rocket League are examples: every player uses the same toolkit, so there are no official categories. You can run a trial with no roles at all and assess players purely on skill, or tick Customize Roles and define your own classifications. Common examples for CS2 are AWPer, Entry Fragger, IGL, and Support. For Rocket League: Boost, Demo, and Rotate.",
      "screenshot_caption": "Empty Team Roles section for Counter-Strike 2, with the Customize Roles toggle and Add Role button ready to use"
    },
    {
      "title": "Character-Role Mappings",
      "description": "For games that have a character or agent roster (Valorant, League of Legends, Overwatch 2, Marvel Rivals, and others), a Configure Characters button appears below the role list. Clicking it opens a modal where you can assign each character to a role. For example, you might assign Jett, Neon, Raze, Reyna, and Phoenix to Duelist in Valorant. Each character can only be assigned to one role. Once saved, a summary shows how many characters are mapped to each role. This step is optional but strongly recommended if you plan to use the Rank Bias seeding controls.",
      "screenshot_caption": "Configure Characters modal showing the character list with role assignment dropdowns beside each agent"
    },
    {
      "title": "How roles appear during the trial",
      "description": "Role information surfaces in two places once the session is running. First, on the sign-up form: if you added a Role Selector field, each player''s stated preferred role is shown on their player card during the live session. Second, from character mappings: if a player listed characters that you have mapped to a role, their inferred role also appears on the card. The seeding algorithm uses both sources to distribute players so each team has a balanced role spread before the first match begins.",
      "screenshot_caption": "Player card during a live session showing stated role from the sign-up form and inferred role from character mappings"
    }
  ]'::jsonb,
  tips = '[
    "If your community uses different role names than the platform defaults, enable Customize Roles and rename them. Players find it easier to self-select when the labels match what they already know.",
    "Set a role count to zero rather than deleting it if you want the role visible on the sign-up form as a preference option without reserving team spots for it.",
    "Character-Role Mappings are most useful when you are using the Rank Bias slider. Without them, the seeding algorithm relies solely on the role players self-reported, which may not always match what they actually play.",
    "You can save any role configuration as a template so you do not need to configure it again next session."
  ]'::jsonb
WHERE slug = 'trials.roles';
