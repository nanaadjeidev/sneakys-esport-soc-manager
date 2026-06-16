-- Create a dedicated "Manual Adjust Modal" help topic as the second entry under
-- trials.live (after The Live Session Interface). Move the Adjust modal steps
-- and all balance-score math blocks out of trials.live.autoassign into the new
-- topic. Shift all other trials.live sort_orders to make room. Add a cross-link
-- in the "Unassigned players panel" step of trials.live.interface.

-- 1. Shift existing trials.live children to make room at position 2.
--    Descending order avoids unique-constraint collisions during the shift.
UPDATE help_topics SET sort_order = 8 WHERE slug = 'trials.live.discord';
UPDATE help_topics SET sort_order = 7 WHERE slug = 'trials.live.chat';
UPDATE help_topics SET sort_order = 6 WHERE slug = 'trials.live.autoassign';
UPDATE help_topics SET sort_order = 5 WHERE slug = 'trials.live.rounds';
UPDATE help_topics SET sort_order = 4 WHERE slug = 'trials.live.multi';
UPDATE help_topics SET sort_order = 3 WHERE slug = 'trials.live.rating';

-- 2. Create the new Adjust Modal topic at position 2.
INSERT INTO help_topics (slug, parent_slug, title, intro, steps, math_blocks, tips, sort_order, is_published)
VALUES (
  'trials.live.adjust-modal',
  'trials.live',
  'The Manual Adjust Modal',
  'The Manual Adjust modal gives you direct, drag-and-drop control over a single match''s team composition without affecting the rest of the session. Open it from any match card to rearrange players between teams and view live balance scores as you make changes.',
  $steps$[
    {
      "title": "Opening and using the modal",
      "description": "Clicking **Adjust** on any match card opens the Manual Team Adjustment modal. The modal splits into three columns: **Team A** (cyan), **Team B** (purple), and **Unassigned Players** (fuchsia). You can drag any player card between these columns to reassign them. Dropping a player onto an occupied slot swaps the two players automatically. Dropping a player into the Unassigned column returns them to the pool. Changes are **local**: nothing is applied to the live session until you click **Save**. Clicking **Cancel** (or pressing Escape) discards all changes made inside the modal.",
      "screenshot_caption": "Manual Adjust modal showing Team A, Team B, and Unassigned columns with player cards"
    },
    {
      "title": "Balance scores",
      "description": "The header of the Adjust modal shows three live balance scores that update as you move players around. **Rank** shows how close the two teams are in average skill: 100 % means perfectly even, and each point of average-skill difference costs one percentage point. **Comfort** shows how evenly role-fit is distributed between the teams. A mismatch where one team has players out of position pulls this score down. **Overall** combines both figures and also factors in the absolute comfort level across all assigned players, not just the balance between teams. All three scores are colour-coded: green above 80 %, amber from 60 to 79 %, red below 60 %. Hover a score to see the raw per-team numbers.",
      "screenshot_caption": "Balance score bar in the Adjust modal header showing Rank 87%, Comfort 91%, Overall 84%"
    }
  ]$steps$::jsonb,
  $math$[
    {
      "latex": "v(p) = \\begin{cases} \\dfrac{1}{|R_p|} \\displaystyle\\sum_{r \\in R_p} \\mu_{p,r} & |R_p| > 0 \\\\[6pt] 10 \\cdot s_p & |R_p| = 0,\\; s_p \\text{ known} \\\\[6pt] 50 & \\text{otherwise} \\end{cases}",
      "heading": "Player skill value",
      "description": "Every player has a single number on the 0–100 scale used by the balance calculations. If the player has accumulated TrueSkill data from this session, their skill value is the average mu across all roles they have played at least one match in. If no match data exists yet, the committee-assigned pre-trial seeding (1–10) is multiplied by 10. Players with no seeding default to 50."
    },
    {
      "latex": "\\text{RankBalance} = \\max\\!\\left(0,\\; 100 - \\left|\\bar{v}_A - \\bar{v}_B\\right|\\right)",
      "heading": "Rank balance",
      "description": "Rank balance measures how close the two teams are in average skill. The average skill value is computed for each team, then the absolute difference is subtracted from 100 and clamped to the 0–100 range. A difference of zero gives 100 %. A difference of 30 points gives 70 %. A difference of 100 or more gives 0 %."
    },
    {
      "latex": "\\text{ComfortBalance} = \\max\\!\\left(0,\\; 100 - 10 \\cdot \\left|\\bar{c}_A - \\bar{c}_B\\right|\\right)",
      "heading": "Comfort balance",
      "description": "Each player has a role-comfort score (0–10) derived from their sign-up preferences and historical role data. The average comfort is computed for each team. The comfort balance measures how even that average is across teams: each 0.1 difference in average comfort costs 1 percentage point."
    },
    {
      "latex": "\\text{Overall} = \\operatorname{round}\\!\\left(0.4 \\cdot \\text{RankBalance} + 0.3 \\cdot \\text{ComfortBalance} + 0.3 \\cdot \\frac{\\bar{c}_{\\text{all}}}{10} \\cdot 100\\right)",
      "heading": "Overall balance",
      "description": "The overall score is a weighted combination of rank balance (40 %), comfort balance (30 %), and a comfort score (30 %) representing how comfortable all assigned players are in their slots on average, independent of which team they are on. A team where everyone is playing their preferred role scores high here even if it does not affect balance."
    }
  ]$math$::jsonb,
  '[]'::jsonb,
  2,
  true
)
ON CONFLICT (slug) DO NOTHING;

-- 3. Strip the Adjust modal steps (0-based indices 4 & 5) and math_blocks from autoassign.
--    WITH ORDINALITY is 1-based, so indices 4 and 5 (0-based) = positions 5 and 6 (1-based).
UPDATE help_topics
SET
  steps = (
    SELECT jsonb_agg(step ORDER BY idx)
    FROM jsonb_array_elements(steps) WITH ORDINALITY AS t(step, idx)
    WHERE idx NOT IN (5, 6)
  ),
  math_blocks = '[]'::jsonb
WHERE slug = 'trials.live.autoassign' AND math_blocks != '[]'::jsonb;

-- 4. Add cross-link in the "Unassigned players panel" step of trials.live.interface.
--    That step is at 0-based index 3, which is 1-based position 4 with ORDINALITY.
UPDATE help_topics
SET steps = (
  SELECT jsonb_agg(
    CASE idx
      WHEN 4 THEN jsonb_set(
        step,
        '{description}',
        to_jsonb(replace(
          step->>'description',
          'either open the **Adjust** modal on a match card',
          'either open the [[trials.live.adjust-modal|Adjust modal]] on a match card'
        ))
      )
      ELSE step
    END
    ORDER BY idx
  )
  FROM jsonb_array_elements(steps) WITH ORDINALITY AS t(step, idx)
)
WHERE slug = 'trials.live.interface';
