-- Rewrite the trials overview to explain what trials are, why universities run them,
-- why this system is better than traditional approaches, and what this section covers.
-- Steps are cleared because the content is conceptual, not instructional.

UPDATE help_topics
SET
  intro = 'Trials are structured sessions where players sign up, play through several matches, and are rated by committee members in real time. The goal is not to cut players but to ensure everyone ends up on a team that matches their skill level, so matches are competitive and enjoyable for all involved.

Universities run trials to take the guesswork out of team assignment. Without a structured process, players tend to end up on teams based on who they know or who signed up at the same time rather than how well their abilities complement each other. Trials give every player a fair chance to show what they can do, and give committees the data they need to build balanced rosters.

Traditional trials often rely on committee members scribbling notes in a spreadsheet or Discord channel during the session and then debating from memory afterwards. This system replaces that with live player cards that carry each player''s sign-up data, a seeding algorithm that builds balanced lobbies from the start, and a structured rating flow that persists across rounds so no observations are lost.

This section of the help centre covers the full trials workflow: creating a trial and configuring sign-up fields, reviewing incoming applications, preparing the session with seeding and Discord channels, running the live session, and closing it once results are saved.',
  steps = '[]'::jsonb,
  tips = '[]'::jsonb
WHERE slug = 'trials.overview';
