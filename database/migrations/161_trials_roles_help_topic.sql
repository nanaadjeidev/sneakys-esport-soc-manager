-- Add a dedicated help topic for Team Roles and Character-Role Mappings.
-- Inserted at sort_order 3 (after Creating a Trial), so existing topics 3-8 shift up.

UPDATE help_topics SET sort_order = sort_order + 1
WHERE parent_slug = 'trials' AND sort_order >= 3;

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'trials.roles', 'trials', 'Team Roles and Character Mappings',
  'The role system is one of the most flexible parts of this platform, and how you configure it depends entirely on the game you are running trials for. Some games have clearly defined community roles built in. Others have no agreed roles at all. And some games have official role categories that competitive communities have split into more specific subdivisions. All of these cases are supported.',
  '[
    {
      "title": "Games with predefined roles",
      "description": "Most games come with a default role configuration already set up by the platform. For example, League of Legends loads with Top, Jungle, Mid, ADC, and Support; Valorant loads with Duelist, Initiator, Sentinel, and Controller; Overwatch 2 loads with Tank, Damage, and Support. When you create a trial and select one of these games, the default roles are filled in automatically with sensible player counts for a standard team size. You do not need to change anything if the defaults suit your needs."
    },
    {
      "title": "Games without defined roles",
      "description": "Some games have no character roster and no universally agreed role structure. Counter-Strike 2 and Rocket League are examples: every player has access to the same toolkit, so there are no roles in the traditional sense. For these games, the role configuration is left empty by default. You can run a trial with no roles at all (players are assessed purely on skill) or you can define your own classifications using Custom Roles, for example AWPer, Entry Fragger, and IGL for CS2, or Boost, Demo, and Rotate for Rocket League."
    },
    {
      "title": "Custom roles and community subdivisions",
      "description": "Sometimes the default role categories are not granular enough for how your society runs trials. A Valorant team might want to distinguish between Entry Duelists (who lead onto site) and Flash Duelists (who set up the entry), or a Marvel Rivals team might separate Main DPS from Sub DPS. Enable Custom Roles when creating a trial to replace the default configuration with your own role names and player counts. You have full control: rename, remove, or add roles as needed. The rest of the system adapts automatically."
    },
    {
      "title": "Character-role mappings",
      "description": "For games that have a character or agent roster (Valorant, League of Legends, Overwatch 2, Marvel Rivals, and others), you can optionally map individual characters to roles. For example, you might assign Jett, Neon, Raze, Reyna, and Phoenix to the Duelist role in Valorant. When a player signs up and selects their main agents, the system uses these mappings to infer which role they naturally play. This information appears on their player card during the live session and is factored into the seeding algorithm when forming balanced lobbies. Character-role mappings are optional: if you do not configure them, the system still works using the roles players select themselves on the sign-up form."
    },
    {
      "title": "How roles connect to the sign-up form",
      "description": "Roles only appear on the sign-up form if you add a Role Selector field when creating the trial. This is a custom field type that presents candidates with the roles you have configured and asks them to choose their preferred position. You can mark it as Show on Card to display the player''s stated role on their card during the live session. If you do not add a Role Selector field, roles are used internally by the system but candidates are not asked to pick one during sign-up."
    },
    {
      "title": "How roles are used during the trial",
      "description": "During the Pre-Trial setup, the seeding algorithm takes each player''s stated role (from the Role Selector field) and their inferred role (from character-role mappings if configured) into account when distributing players across teams. The goal is for each team to have a balanced role spread so matches are fair. During the live session, role information is shown on player cards alongside rank and other sign-up details, making it easy to assess players in the context of the position they are trying out for."
    }
  ]'::jsonb,
  '[
    "If the game you are running trials for has a community consensus on roles that differs from the platform defaults, use Custom Roles to match your community''s language. Players will find it more intuitive.",
    "Character-role mappings are most useful when you are using the Rank Bias slider and want the seeding algorithm to understand each player''s likely role without relying solely on self-reported preferences.",
    "You can save any role configuration as a template so you do not need to set it up again next time."
  ]'::jsonb,
  3
)
ON CONFLICT (slug) DO NOTHING;

-- Also update the overview to mention the new roles topic
UPDATE help_topics
SET intro = 'Trials are structured sessions where players sign up, play through several matches, and are rated by committee members in real time. The goal is not to cut players but to ensure everyone ends up on a team that matches their skill level, so matches are competitive and enjoyable for all involved.

Universities run trials to take the guesswork out of team assignment. Without a structured process, players tend to end up on teams based on who they know or who signed up at the same time rather than how well their abilities complement each other. Trials give every player a fair chance to show what they can do, and give committees the data they need to build balanced rosters.

Traditional trials often rely on committee members scribbling notes in a spreadsheet or Discord channel during the session and then debating from memory afterwards. This system replaces that with live player cards that carry each player''s sign-up data, a seeding algorithm that builds balanced lobbies from the start, and a structured rating flow that persists across rounds so no observations are lost.

This section of the help centre covers the full trials workflow: creating a trial and configuring sign-up fields, understanding the role and character mapping system, reviewing incoming applications, preparing the session with seeding and Discord channels, running the live session, and closing it once results are saved.'
WHERE slug = 'trials.overview';
