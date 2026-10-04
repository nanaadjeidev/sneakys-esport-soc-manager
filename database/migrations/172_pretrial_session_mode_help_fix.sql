-- Fix pre-trial help step 3: remove team size (not configurable here),
-- add round count explanation instead.

UPDATE help_topics
SET steps = jsonb_set(
  steps,
  '{3}',
  steps->3
    || jsonb_build_object(
        'title',
        'Choose your session mode, lobby count, and round count',
        'description',
        E'Trials run in one of two modes. **Team Mode** (the default) places players into two named teams per lobby and lets committee members rate one team at a time. **Lobby Mode** treats all players in a lobby as a single group, which is useful when your game does not have fixed team compositions, or when you want to observe the whole lobby at once.\n\nChoose how many lobbies to run in parallel. This determines how players are distributed across the session.\n\nSet the **total time available** for the trial and, where applicable, the **match mode**. The system uses these to estimate how many rounds you can fit: it divides your total time by the match duration plus a 4-minute setup buffer between matches. For example, 2 hours with 20-minute matches gives roughly 5 rounds. The estimated round count is shown automatically once you pick a time limit.\n\nSee [[trials.live.interface|The Live Session Interface]], specifically the *Two session modes* section, for a detailed comparison of how each mode affects the rating workflow.',
        'screenshot_caption',
        'Session mode selector, lobby count, and round count controls on the Pre-Trial page'
    ),
  true
)
WHERE slug = 'trials.pre-trial';

-- Also update step 6: explain what Discord integration actually does during trials
UPDATE help_topics
SET steps = jsonb_set(
  steps,
  '{6}',
  steps->6
    || jsonb_build_object(
        'description',
        E'If your server is linked in **Settings**, expand the **Discord** section to create or select a staging voice channel, lobby voice channels, and an announcements channel. Channels can be created automatically using the create buttons in this section.\n\nWhen Discord is configured, the platform automates your trial voice channels throughout the session:\n\n**Staging channel**: Players wait here between matches. When a new match starts, the bot moves each assigned player from staging directly into their team''s private voice channel.\n\n**Team voice channels**: At the start of each match, the bot creates (or reuses) two voice channels under your selected category, one per team. Each channel is locked so only that team''s players and committee organisers can see and join it.\n\n**Bench players**: Any player in a trial voice channel who is not assigned to the current round is moved back to staging automatically, so they are ready for the next round without manual intervention.\n\n**Announcements channel**: When a match starts, the bot posts an embed pinging every player involved, listing both team rosters and linking the voice channels they should join. This is useful if a player is not already in a voice channel and needs to know where to go.\n\nPlayers must have their Discord account linked and be present in a voice channel in the server for automatic moves to work. Committee members are never moved by the bot unless you explicitly enable that option in the live session.',
        'screenshot_caption',
        'Discord setup section on the Pre-Trial page, showing staging voice, lobby channels, and announcements channel selectors'
    ),
  true
)
WHERE slug = 'trials.pre-trial';

-- Also update step 5: add role-specific metrics explanation
UPDATE help_topics
SET steps = jsonb_set(
  steps,
  '{5}',
  steps->5
    || jsonb_build_object(
        'description',
        E'Custom metrics are the most important configuration step in a trial. They are what separates a structured evaluation from a simple win/loss count, and they are the primary reason human judgment can override raw match outcomes.\n\nClick **Add Metric** to define the skills you want to score during the session. Good examples for most games include *Communication*, *Game Sense*, *Mechanical Skill*, *Attitude*, and *Objective Play*. You can add as many as you need.\n\nEach metric has a **weight** between 1 and 100. The weight controls how much that metric contributes to a player\'s overall aggregate score relative to the others. A metric weighted 10 is twice as influential as one weighted 5. For example, if *Objective Play* matters more than *Comms* in your game, give it a higher weight.\n\nMetrics can be **restricted to specific roles**. By default a metric applies to all players regardless of role. If your trial has roles configured, each metric shows role toggles beneath it. Activate one or more roles to make that metric apply only to players in those roles. This lets you define role-specific criteria alongside universal ones, for example *Tank Presence* for tanks only, or *Duelist Aggression* for duelists, while still scoring everyone on *Communication* and *Game Sense*. Try to keep the total number of metrics per role to six or fewer so committee members can rate everyone between matches.\n\nOnce the trial is running, committee members score each player on every applicable metric using sliders in the rating panel after each round. These scores accumulate across all rounds.\n\nThe **Metric Weight slider** in the live session settings controls something different: it sets how much the **combined metric score** influences the seeding algorithm relative to rank. At 0% the algorithm uses rank only and ignores all metric scores. At 100% metric scores fully drive seeding and rank is ignored. A value around 60–80% is recommended for most trials: it lets human observations take the lead while still using rank as a sensible baseline in early rounds before many ratings exist.',
        'screenshot_caption',
        'Custom metrics panel showing metrics with role toggles, weight sliders, and the Metric Weight slider'
    ),
  true
)
WHERE slug = 'trials.pre-trial';
