-- Migration 169: Pre-trial team/lobby mode link + rank bias warning + live overview guidance

-- Update pre-trial steps: add team/lobby mode mention in lobby config step and
-- strengthen rank influence guidance
UPDATE help_topics
SET steps = '[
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
    "title": "Choose your session mode, lobby count, and team size",
    "description": "Trials run in one of two modes. **Team Mode** (the default) places players into two named teams per lobby and lets committee members rate one team at a time. **Lobby Mode** treats all players in a lobby as a single group, which is useful when your game does not have fixed team compositions, or when you want to observe the whole lobby at once.\n\nChoose how many lobbies to run in parallel and the target team size. These values determine how players are distributed across the session.\n\nSee [[trials.live.interface|The Live Session Interface]], specifically the *Two session modes* section, for a detailed comparison of how each mode affects the rating workflow.",
    "screenshot_caption": "Session mode selector, lobby count, and team size controls on the Pre-Trial page"
  },
  {
    "title": "Configure rank influence",
    "description": "The **Rank Bias** slider controls how heavily a player''s rank affects the initial seeding and final team generation. At **0%** the algorithm ignores rank entirely and relies only on in-session ratings. At **100%** rank is the primary factor.\n\nThe right value depends on how reliable your game''s ranking system is. For games where ranking is considered a weaker signal (such as Splatoon), keep this value low (around **20–35%**) so that in-session observations carry the real weight. For games with more reliable competitive ranking systems (such as Rocket League), a moderate value (around **35–55%**) is reasonable.\n\n**Setting rank bias above 75% is strongly discouraged.** At that level, the algorithm is so heavily led by rank that in-session performance barely matters. If rank is going to determine outcomes anyway, you may as well select teams directly from rank without running a trial at all, which wastes your players'' time.\n\nSee [[trials.algorithm|The Seeding Algorithm]] for a full explanation of how rank and metrics interact.",
    "screenshot_caption": "Rank Bias slider on the Pre-Trial page"
  },
  {
    "title": "Configure custom metrics (strongly recommended)",
    "description": "Custom metrics are the most important configuration step in a trial. They are what separates a structured evaluation from a simple win/loss count, and they are the primary reason human judgment can override raw match outcomes.\n\nClick **Add Metric** to define the skills you want to score during the session. Good examples for most games include *Communication*, *Game Sense*, *Mechanical Skill*, *Attitude*, and *Objective Play*. You can add as many as you need.\n\nEach metric has a **weight** between 1 and 100. The weight controls how much that metric contributes to a player''s overall aggregate score relative to the others. A metric weighted 10 is twice as influential as one weighted 5. For example, if *Objective Play* matters more than *Comms* in your game, give it a higher weight.\n\nOnce the trial is running, committee members score each player on every metric using sliders in the rating panel after each round. These scores accumulate across all rounds.\n\nThe **Metric Weight slider** in the live session settings controls something different: it sets how much the **combined metric score** influences the seeding algorithm relative to rank. At 0% the algorithm uses rank only and ignores all metric scores. At 100% metric scores fully drive seeding and rank is ignored. A value around 60–80% is recommended for most trials: it lets human observations take the lead while still using rank as a sensible baseline in early rounds before many ratings exist.",
    "screenshot_caption": "Custom metrics panel showing three metrics with weight sliders, and the Metric Weight slider in the live session settings"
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
]'::jsonb
WHERE slug = 'trials.pre-trial';

-- Update the live trial overview to explain what a good trial looks like
UPDATE help_topics
SET
  intro = 'The live session is the heart of the trials system. This is where committee members evaluate players across multiple rounds of real matches, rate them in real time, and let the seeding algorithm build balanced final team suggestions.

Before diving into the mechanics, it is worth thinking about what a **good trial** actually looks like. The sections below cover the interface and workflow in depth. This overview gives you the framework to configure and run a trial that produces genuinely useful results.',
  steps = '[
  {
    "title": "Well-defined metrics, weighted by what matters",
    "description": "A good trial uses a focused set of metrics that you can realistically observe and rate in a real match. Three to six metrics is a reasonable range for most games. Each metric should map to something meaningful for your specific game and the roles you are evaluating: *Objective Play* matters differently in Splatoon than in Rocket League.\n\nWeight your metrics to reflect their actual importance. If decision-making under pressure is the thing that separates good players from great ones in your game, that metric should carry the most weight. A flat weighting where everything is equal is usually a sign that the metrics have not been thought through carefully.\n\nFor trials with defined team roles, consider whether each metric applies equally across all roles or whether some metrics are role-specific. You can add role-specific metrics alongside general ones.\n\nSee [[trials.pre-trial|Pre-Trial Setup]] for how to configure metrics before a session starts."
  },
  {
    "title": "Rank influence configured for your game",
    "description": "The rank influence setting should reflect how much you trust your game''s ranking system as a signal of actual skill.\n\nFor games with **weaker or more casual ranking systems** (such as Splatoon), rank is a noisier signal. Players at the same rank can have very different skill levels. Keep rank bias low (around 20–35%) so that your in-session observations carry the real weight.\n\nFor games with **more reliable competitive ranking systems** (such as Rocket League), rank is a stronger signal of true skill level. A moderate setting (around 35–55%) is reasonable, and your metrics provide the nuance on top.\n\n**Regardless of game, setting rank bias above 75% is strongly discouraged.** At that level, the algorithm is so heavily driven by rank that in-session performance barely affects the outcome. If rank alone is going to determine team placement, there is no point running a trial. You could just sort by rank without asking players to give up their time. The value of a trial is precisely that it lets real performance and human observation override or refine what rank says on paper."
  },
  {
    "title": "Metric weight calibrated to your confidence",
    "description": "The **Metric Weight slider** in the live session controls how much your committee''s ratings influence the seeding algorithm relative to rank. This should reflect your confidence in how accurately you can evaluate players.\n\nIf you are running the session alone and the lobby is large, you may not be able to watch everyone closely enough to rate them all fairly. In that case, a lower metric weight (40–60%) is appropriate, as it prevents unreliable ratings from skewing the output.\n\nIf you have **multiple committee members rating simultaneously**, or if the session is small and you have high confidence in your observations, you can set metric weight higher (60–80%). With more accurate ratings coming in, you want them to have more influence.\n\nIt is strongly recommended that metrics have significant influence in every trial. Trials exist precisely to capture what rank cannot."
  },
  {
    "title": "A realistic scope for the time available",
    "description": "Trial sessions **persist between sessions**. You do not need to run all rounds in a single sitting. If you have a large number of players or limited time on a given day, split the trial across multiple days. Simply end the session when you need to stop and continue later. Ratings and round history are preserved.\n\nSet a round count and player limit that is realistic for the time you have. Rushing through rounds to hit an arbitrary number produces worse ratings and a worse experience for players. It is better to run fewer rounds well than many rounds poorly.\n\nWhen planning your session, factor in time for briefing players, setting up lobbies, and rating between rounds, not just match time."
  },
  {
    "title": "Familiarise yourself with the interface before the real session",
    "description": "Running a live trial for the first time mid-session is avoidable. **Demo trials** can be created and run at any time without real players. Use one to walk through the full workflow before your first real session. Committee members can join a demo trial together to practise rating, advancing rounds, and using the toolbar.\n\nIf your server has **Discord integration** configured, enable it for the session. The platform can automatically move players between voice channels as lobbies are assigned, which significantly reduces the coordination overhead between rounds. See [[trials.live.discord|Discord Integration in Live Trials]] for setup details.\n\nThis section is split into focused sub-topics that each cover one part of the live session in depth. Read them in order the first time, then use them as a reference during or after a session."
  }
]'::jsonb
WHERE slug = 'trials.live';
