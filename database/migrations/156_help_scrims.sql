-- Migration 156: Add Scrims help topics
-- The Scrims Board is a platform-wide feature accessible to all users,
-- not committee-only. Help content is structured to serve both
-- casual viewers and team captains.

-- ── Root: scrims ──────────────────────────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'scrims', NULL,
  'Scrims Board',
  'The Scrims Board lets university esports teams find opponents, arrange practice matches, and record results — all without going through committee. It is accessible to every user on the platform, but what you can do depends on whether your account is a team captain. This section explains how the board works and covers both perspectives.',
  '[
    {"title": "What is a scrim?", "description": "A scrim (short for scrimmage) is a practice match between two teams from different universities. Scrims are informal but tracked — results are recorded and visible in match history. They are the primary way teams practise against real opponents outside of official league play.", "screenshot_caption": ""},
    {"title": "What is an exhibition match?", "description": "An exhibition is a more structured variant of a scrim. It follows the same request and result flow but is intended for formal friendly matches rather than raw practice. Both types appear on the board and are arranged the same way.", "screenshot_caption": ""},
    {"title": "Two levels of access", "description": "All users can browse the board and read open requests. Only team captains can post requests, apply to other teams, and manage match results. Your committee assigns captaincy — if you are a registered team player but cannot post requests, ask your committee president or the relevant game committee member to set you as captain of your team.", "screenshot_caption": "Scrims Board showing open requests visible to all users"},
    {"title": "How to become a team captain", "description": "Team captains are assigned by committee members in the Committee Dashboard under the Teams tab. A committee member with the Manage Teams permission can open your team and designate any registered member as its captain. Once set, you will immediately see the full Scrims Board features — Post Request, Challenge Team, and the My Matches panel.", "screenshot_caption": "Committee Teams tab showing the captain assignment field on a team"}
  ]'::jsonb,
  '["The Scrims Board is at /scrims — you can reach it from the navigation links on the homepage.", "You do not need a committee role to use the Scrims Board as a captain. Captaincy is independent of committee membership."]'::jsonb,
  13
)
ON CONFLICT (slug) DO NOTHING;

-- ── scrims.browsing ───────────────────────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'scrims.browsing', 'scrims',
  'Browsing the Board',
  'Anyone can browse the Scrims Board without signing in. The board shows all open requests — teams that are actively looking for opponents. This guide covers how to read a request card and use the filters.',
  '[
    {"title": "Open the Scrims Board", "description": "Navigate to the Scrims Board from the homepage navigation. You do not need an account to browse.", "screenshot_caption": "Scrims Board link in the main navigation"},
    {"title": "Read a request card", "description": "Each card shows the posting team, their university, the game, the match type (scrim or exhibition), the preferred date and time if set, and an optional message from the captain. The number of applications already received is shown in the bottom-right.", "screenshot_caption": "A scrim request card with all fields labelled"},
    {"title": "Filter by game or match type", "description": "Use the filter dropdowns at the top of the board to narrow results to a specific game or to show only scrims or only exhibitions.", "screenshot_caption": "Filter bar with game and match type dropdowns"},
    {"title": "What you cannot do without being a captain", "description": "If you are not a team captain, the Apply button on each card is not available. You can read all requests and see all match details, but posting and applying requires captaincy.", "screenshot_caption": ""}
  ]'::jsonb,
  '["The board refreshes when you change a filter. There is no need to reload the page.", "Request cards show how many teams have already applied — this can indicate how competitive or popular a particular matchup is."]'::jsonb,
  1
)
ON CONFLICT (slug) DO NOTHING;

-- ── scrims.captain ────────────────────────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'scrims.captain', 'scrims',
  'Team Captains — Posting, Applying, and Managing Matches',
  'If you are a team captain, you have access to the full Scrims Board experience. This guide covers posting a request, applying to opponents, accepting or declining incoming applications, and managing your active matches through to a recorded result.',
  '[
    {"title": "Post a request to the board", "description": "Click Post Request in the top bar. Select your team, the game, and whether this is a scrim or exhibition. Optionally set a preferred date and time, a best-of format (best of 1, 3, or 5), and a short message for potential opponents. Once posted, your request appears on the board for all teams to see.", "screenshot_caption": "Post Request modal with team, game, type, date, and message fields"},
    {"title": "Challenge a specific team directly", "description": "Click Challenge Team to send a targeted invite to a team you already know. Search for the team by name and fill in the same details as a board post. The challenged team captain will see the invite in their My Matches panel as a pending invite requiring a response — it does not appear on the public board.", "screenshot_caption": "Challenge Team modal with team search and match details"},
    {"title": "Apply to someone else''s request", "description": "Find a request card on the board that matches what you are looking for. Click Apply on the card. You may include an optional message to the other captain. Your application will appear in their incoming applications list. Once applied, the button changes to show Request Sent — you cannot apply to the same request twice.", "screenshot_caption": "Apply button on a request card and the confirmation state"},
    {"title": "Review and respond to incoming applications", "description": "Open the My Matches panel on the right side of the board (or the My Matches tab on mobile). Incoming applications from teams that want to play you appear at the top. Click Accept to confirm the match — this creates an active match entry and notifies the other captain. Click Decline to reject and allow other teams to keep applying.", "screenshot_caption": "Incoming applications in the My Matches panel with Accept and Decline buttons"},
    {"title": "Accept or decline a direct challenge", "description": "If another captain has challenged your team directly, the invite appears at the top of your My Matches panel with an Accept or Decline option. Accepting creates the match immediately without going through an application flow.", "screenshot_caption": "Pending challenge invite in the My Matches panel"},
    {"title": "Open the match dashboard", "description": "Once a match is confirmed, click on it in the My Matches panel to open the Match Dashboard. The dashboard shows the current score, the best-of format, and buttons to record each game result.", "screenshot_caption": "Active match card in My Matches with a link to the Match Dashboard"},
    {"title": "Record a game result", "description": "In the Match Dashboard, click Record Result for the current game. Select the winning team and optionally add a short note. If the match uses per-game confirmation, the other captain will be prompted to confirm or dispute your report before the score is locked in.", "screenshot_caption": "Record Result button and the game winner selection modal"},
    {"title": "Finish the match", "description": "Once enough games have been played to determine a winner (for example, two wins in a best-of-three), the match dashboard shows the final score and the result is recorded. Both captains receive a notification. The match moves to your match history.", "screenshot_caption": "Match Dashboard showing completed match with final score"}
  ]'::jsonb,
  '[
    "You can cancel your own board post at any time before a match is confirmed. Use the cancel option on your request card.",
    "If the other captain disputes a result, the game is flagged for manual resolution. Contact your league coordinator or platform admin to resolve a disputed result.",
    "If Discord channel creation is enabled in your request settings and your society has a linked Discord server, the platform can automatically create voice channels for the match.",
    "You can record results for best-of-1, best-of-3, or best-of-5 formats. The dashboard tracks individual game scores and announces the series winner automatically."
  ]'::jsonb,
  2
)
ON CONFLICT (slug) DO NOTHING;
