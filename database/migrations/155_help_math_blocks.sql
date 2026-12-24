-- Migration 155: Add math_blocks column and enrich help content
-- Adds a math_blocks JSONB column for LaTeX equation blocks,
-- enriches the Trials Algorithm topic, and splits Getting Started
-- into separate President and Committee Member guides.

ALTER TABLE help_topics
  ADD COLUMN IF NOT EXISTS math_blocks JSONB NOT NULL DEFAULT '[]';

-- ── Update getting-started to act as a guide chooser ──────────────────────────

UPDATE help_topics SET
  intro = 'Welcome to the Committee Dashboard help centre. Whether you are setting up the platform for the first time as a president or joining as a new committee member, start with the guide that matches your role. Each guide walks you through every step in the right order.',
  steps = '[
    {"title": "I am a president", "description": "Follow the President guide if you are responsible for registering your society, creating roles, and managing the committee. Presidents have full access to every section of the dashboard.", "screenshot_caption": ""},
    {"title": "I am a committee member", "description": "Follow the Committee Member guide if your president has added you to the dashboard and you need help finding the Committee Dashboard and understanding what you can access.", "screenshot_caption": ""}
  ]'::jsonb,
  tips = '["Not sure which guide applies to you? If you can see the Roles tab and manage other committee members, you are a president. If your account was added by someone else and some tabs are hidden, you are a committee member."]'::jsonb
WHERE slug = 'getting-started';

-- ── getting-started.president ─────────────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'getting-started.president', 'getting-started',
  'Getting Started as a President',
  'As president you have full control over your society''s Committee Dashboard. This guide takes you from initial account setup through to inviting your first committee members. A platform admin must register your university and grant your account the President role before you can access the dashboard.',
  '[
    {"title": "Contact a platform admin to register your university", "description": "Before anyone can access the Committee Dashboard, a platform admin must create your university''s entry and assign your account the President role. Reach out to your league coordinator or the platform support contact to request this. You will need to provide your registered university name and the email address linked to your platform account.", "screenshot_caption": ""},
    {"title": "Log in to your account", "description": "Go to the platform homepage and click Log In in the top-right corner. Use the email address and password linked to your platform account. If you signed up with Discord, use the Discord login option.", "screenshot_caption": "Login button in the top-right corner of the homepage"},
    {"title": "Open the Committee Dashboard", "description": "After logging in, click your avatar or username in the top-right corner. A dropdown menu will appear. Click Committee Dashboard to open your society management panel. This link only appears once a committee role has been assigned to your account.", "screenshot_caption": "User menu dropdown open with the Committee Dashboard link highlighted — visible after your President role has been assigned"},
    {"title": "Run the Setup Guide", "description": "When you first enter the dashboard you will see a Setup Guide prompt at the bottom of the sidebar. Click it to step through the initial configuration checklist: uploading a logo, adding contact info, linking Discord, and creating your first roles.", "screenshot_caption": "Committee sidebar with the Setup Guide button visible at the bottom"},
    {"title": "Configure Settings", "description": "Open the Settings tab in the sidebar to link your Discord server and add public contact information. Linking Discord is needed to enable bot commands, automated voice channels during trials, and meeting note sharing. Settings is only visible to presidents and admins.", "screenshot_caption": "Settings tab in the sidebar with the Discord connect section visible"},
    {"title": "Create roles for your committee", "description": "Open the Roles tab to create named roles for your committee (for example Trial Organiser, Events Manager, Welfare Officer). For each role, click the permissions icon to configure exactly which sections that role can access.", "screenshot_caption": "Roles tab with the Create Role button and an example permissions editor"},
    {"title": "Add committee members", "description": "Open the Members tab, click Add Member, search for each person by username or email, and assign them a role. They will gain access to their permitted sections immediately after you save.", "screenshot_caption": "Add Member modal with username search and role assignment dropdown"}
  ]'::jsonb,
  '["You can always come back to the Roles tab later to add more permissions or create additional roles as your committee grows.", "The President role cannot be deleted or have permissions removed — it always has full access to every section."]'::jsonb,
  1
)
ON CONFLICT (slug) DO UPDATE SET
  title       = EXCLUDED.title,
  intro       = EXCLUDED.intro,
  steps       = EXCLUDED.steps,
  tips        = EXCLUDED.tips,
  sort_order  = EXCLUDED.sort_order,
  updated_at  = NOW();

-- ── getting-started.committee-member ─────────────────────────────────────────

INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, sort_order) VALUES
(
  'getting-started.committee-member', 'getting-started',
  'Getting Started as a Committee Member',
  'As a committee member your president assigns you a named role that controls which sections of the dashboard you can see. You do not need to set anything up yourself — your access is ready as soon as your president adds you. This guide explains how to find the dashboard and understand what you can access.',
  '[
    {"title": "Wait for your president to assign your role", "description": "Committee access is not automatic. Your society president needs to go to the Members tab in their dashboard, search for your account, and assign you a role. Once that is done you will have access immediately — no approval email is sent, so ask your president to confirm when it is done.", "screenshot_caption": ""},
    {"title": "Log in to your account", "description": "Go to the platform homepage and click Log In in the top-right corner. Use the same email address you used when signing up for the platform.", "screenshot_caption": "Login button in the top-right corner of the homepage"},
    {"title": "Find the Committee Dashboard link", "description": "After logging in, click your avatar or username in the top-right corner of any page. A dropdown menu will appear. If your president has assigned you a role, you will see a Committee Dashboard link in this menu. Click it to open the dashboard. If the link is not there, your role has not been assigned yet — contact your president.", "screenshot_caption": "User menu dropdown open with the Committee Dashboard link highlighted — this link only appears once a committee role has been assigned to your account"},
    {"title": "Navigate using the sidebar", "description": "The left sidebar lists every module available to you. The sections you see depend on the permissions your president has configured for your role. If you are on mobile, tap the hamburger icon in the top-left to open the sidebar.", "screenshot_caption": "Committee sidebar showing available navigation sections based on role permissions"},
    {"title": "Understand what you cannot see", "description": "If a section is missing from your sidebar, your role does not include that permission. This is intentional — for example, only welfare officers see the Welfare tab, and only presidents see the Roles and Settings tabs. Ask your president to update your role if you need access to a section.", "screenshot_caption": ""},
    {"title": "Select your university if prompted", "description": "If your account is linked to more than one university — for example if you are on committee for multiple societies — you will see a university selector at the top of the sidebar. Choose the correct one before navigating.", "screenshot_caption": "University selector dropdown at the top of the committee sidebar"}
  ]'::jsonb,
  '["The Committee Dashboard link in the user menu only appears after a committee role has been assigned. If you cannot see it, ask your president to check the Members tab.", "Your role controls what you see — you will not get an error if you try to visit a restricted section, it simply will not appear in the sidebar."]'::jsonb,
  2
)
ON CONFLICT (slug) DO UPDATE SET
  title       = EXCLUDED.title,
  intro       = EXCLUDED.intro,
  steps       = EXCLUDED.steps,
  tips        = EXCLUDED.tips,
  sort_order  = EXCLUDED.sort_order,
  updated_at  = NOW();

-- ── Enrich trials.algorithm — use dollar-quoting to avoid backslash/apostrophe issues ──

UPDATE help_topics SET
  intro = 'The platform does not ask committee members to score players from 1 to 10 at the end of a session. Instead it uses a match-outcome-driven rating model inspired by TrueSkill — a Bayesian skill rating system developed at Microsoft Research (Herbrich, Minka & Graepel, 2007). This page explains what that means, why it produces better results than a score sheet, and exactly how each component of the algorithm works.',
  steps = '[
    {"title": "Why not just use a score sheet?", "description": "Score sheets have three fundamental problems. First, scores are subjective: two coaches watching the same player will give different numbers based on their own expectations. Second, a high score against weak opponents tells you less than the same score against strong opponents — but a score sheet treats them identically. Third, a player seen in one match gets the same weight as a player seen in five matches, even though the second measurement is far more reliable. The platform solves all three problems by inferring skill from match outcomes rather than committee impressions.", "screenshot_caption": ""},
    {"title": "Each player has a skill estimate and an uncertainty", "description": "Every player is represented by two numbers: mu (their estimated skill) and sigma (our confidence in that estimate). Both start at default values — mu at 50 and sigma at approximately 16.7 — representing a player we know nothing about. As matches are played, mu shifts up or down based on results and sigma shrinks to reflect increasing confidence. A player with low sigma has been tested thoroughly and their mu is trustworthy. A player with high sigma has barely been seen and their rating could be anywhere.", "screenshot_caption": "Player rating panel showing mu and sigma values changing across rounds"},
    {"title": "Ratings update from match outcomes, not scores", "description": "After each match the algorithm computes how surprising the result was. A strong-rated team beating a weak-rated team is unsurprising — ratings barely change. A weak-rated player beating a strong-rated team is very surprising — ratings change a lot. This means performance against harder opponents is worth more, automatically, without anyone having to decide.", "screenshot_caption": "Match history view showing rating changes after each result"},
    {"title": "Ratings are tracked per role", "description": "A player who excels at one role but struggles at another will develop different mu values for each. This means the final team generator can distribute players into roles they are genuinely strong at, rather than placing them purely by overall skill. Role ratings are inferred from which role the player occupied in each match.", "screenshot_caption": "Player detail modal showing separate role ratings"},
    {"title": "Re-seeding between rounds maximises information", "description": "Between rounds, the algorithm calculates an information score for every (player, role) combination. The information score is highest when sigma is large (we are uncertain) and role comfort is reasonable (the player can actually play it). Players are sorted by their best information score and placed into lobbies where they face similarly uncertain opponents. This ensures the next round teaches us the most it possibly can about each player — rather than replaying the same matchups again.", "screenshot_caption": "Pre-Trial seeding panel showing the information score approach"},
    {"title": "Exploration tapers as the trial progresses", "description": "In early rounds, the algorithm explores widely — placing players in roles and matchups where uncertainty is highest. In later rounds, it shifts toward exploiting what it has already learned — confirming emerging patterns rather than testing new ones. This is controlled by an exploration weight that tapers from 1.0 in round one down to a minimum of 0.3 in the final round. The result is that early rounds surface surprises and late rounds lock in rankings.", "screenshot_caption": ""},
    {"title": "The overall display rating is a precision-weighted average", "description": "Because different roles have different sigma values, simply averaging mu across roles would be misleading — a role with high sigma (little data) would pollute the average. Instead the system computes a precision-weighted mean: roles with lower sigma (more certain) contribute more weight to the overall rating. Players who have played many roles reliably get a stable, high-confidence rating.", "screenshot_caption": "Player card showing overall trial rating derived from all role ratings"},
    {"title": "Final teams use a serpentine draft with role assignment", "description": "When you end the trial, players are ranked by their blended score (trial rating combined with rank bias and any custom metric weights you configured). Teams are filled top-to-bottom: A Team gets the best players, B Team the next, and so on. Within each team, slots are filled greedily by role-specific score, accounting for the strictness setting you configured per role. The result is the most balanced set of teams the data can support.", "screenshot_caption": "Final teams view with A Team, B Team, and overall ratings shown per team"}
  ]'::jsonb,
  tips = '[
    "The more rounds you run, the lower sigma falls and the more trustworthy the ratings become. Two to three rounds is typical. A single round produces rough estimates only.",
    "Setting Rank Bias to 0 ignores in-game rank entirely and relies only on what happens in the session. Use this for games where public rank is not a reliable indicator of trial performance.",
    "Custom metrics (such as communication or attitude) are blended into the final team score using the metric weight you configure. Set the weight to 0 to record the metric without letting it affect team placement.",
    "The Demo Trial mode runs the full algorithm with sample data so you can see exactly how ratings evolve across rounds before running a real session."
  ]'::jsonb,
  math_blocks = $MATH$[
    {
      "heading": "Player skill representation",
      "latex": "\\text{player}_i \\sim \\mathcal{N}(\\mu_i,\\, \\sigma_i^2) \\qquad \\mu_0 = 50,\\quad \\sigma_0 \\approx 16.7",
      "description": "Each player i has a skill estimate (mu) and an uncertainty (sigma). Both start at their defaults. As matches are observed mu shifts toward the evidence and sigma shrinks, reflecting growing confidence in the estimate."
    },
    {
      "heading": "Combined match variance",
      "latex": "c \\;=\\; \\sqrt{\\displaystyle\\sum_{i=1}^{N} \\bigl(\\sigma_i^2 + \\beta^2\\bigr)} \\qquad \\beta \\approx 8.33",
      "description": "c pools the uncertainty of every player in the match plus a fixed performance noise term beta. Beta represents single-game randomness — even a highly rated player can have an off game. A larger c means a noisier match and smaller rating changes."
    },
    {
      "heading": "Normalised performance difference",
      "latex": "t \\;=\\; \\frac{\\displaystyle\\sum_{\\text{winners}} \\mu_i \\;-\\; \\displaystyle\\sum_{\\text{losers}} \\mu_j}{c}",
      "description": "t measures how surprising the result was on a standardised scale. A large positive t means the favourites won by a big margin — unsurprising. A large negative t means the underdogs won — very surprising. t drives how much ratings change."
    },
    {
      "heading": "Truncated Gaussian corrections",
      "latex": "V(t) = \\frac{\\phi(t)}{\\Phi(t)}, \\qquad W(t) = V(t)\\bigl(V(t) + t\\bigr)",
      "description": "V and W are correction factors derived from the standard normal PDF (phi) and CDF (Phi). V shifts the mean toward the evidence. W determines how much sigma shrinks. For a very surprising upset V is large (big mean shift) and W is small (sigma shrinks quickly because the result was highly informative)."
    },
    {
      "heading": "Rating update — winners",
      "latex": "\\mu_i^{\\prime} = \\mu_i + \\frac{\\sigma_i^2 + \\tau^2}{c}\\cdot V(t) \\qquad {\\sigma_i^{\\prime}}^{2} = (\\sigma_i^2 + \\tau^2)\\!\\left(1 - \\frac{\\sigma_i^2 + \\tau^2}{c^2}\\,W(t)\\right)",
      "description": "Each winning player's mu rises in proportion to their own uncertainty divided by c. The tau squared term adds a small dynamics noise before each update (tau is approximately 0.83), preventing sigma from collapsing to zero and keeping ratings responsive to genuine performance changes over time."
    },
    {
      "heading": "Rating update — losers",
      "latex": "\\mu_j^{\\prime} = \\mu_j - \\frac{\\sigma_j^2 + \\tau^2}{c}\\cdot V(t) \\qquad {\\sigma_j^{\\prime}}^{2} = (\\sigma_j^2 + \\tau^2)\\!\\left(1 - \\frac{\\sigma_j^2 + \\tau^2}{c^2}\\,W(t)\\right)",
      "description": "Losing players receive the symmetric update — mu falls by the same amount winners gain. Sigma updates identically for both teams because the match was equally informative about both sides."
    },
    {
      "heading": "Overall display rating",
      "latex": "\\bar{\\mu} = \\frac{\\displaystyle\\sum_{r} \\dfrac{\\mu_r}{\\sigma_r^2}}{\\displaystyle\\sum_{r} \\dfrac{1}{\\sigma_r^2}}",
      "description": "The single number shown on a player card is a precision-weighted average of their per-role mu values. Roles with lower sigma (more matches, more certain) contribute more weight. This prevents a single unreliable role rating from distorting the overall score."
    },
    {
      "heading": "Information score for re-seeding",
      "latex": "I(p, r) = \\sigma_{p,r}^{\\,\\alpha} \\cdot \\Bigl(0.3 + 0.7\\,\\tfrac{c_{p,r}}{10}\\Bigr) \\qquad \\alpha \\in [0.3,\\, 1.0]",
      "description": "Before each new round, every (player, role) pair is scored by how much information a match in that role would give. Sigma raised to alpha rewards uncertainty; the comfort factor ensures players are placed in roles they can actually perform. The exploration weight alpha tapers from 1.0 in round one toward 0.3 in the final round, shifting from exploration to exploitation."
    },
    {
      "heading": "Final team blended score",
      "latex": "\\text{score}(p) = (1 - b)\\,\\mu_p \\;+\\; b\\,\\text{rankScore}(p) \\qquad b \\in [0,\\, 1]",
      "description": "The final ranking that determines which team each player is placed on blends the trial rating with the player's normalised in-game rank. b is the Rank Bias slider value divided by 100. At b = 0 rank is ignored entirely; at b = 1 only rank matters. Custom metric weights apply a further blend on top of this base score."
    }
  ]$MATH$::jsonb
WHERE slug = 'trials.algorithm';
