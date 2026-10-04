-- Migration 176: Expand the Adjust modal help in trials.live.autoassign.
-- Replaces the thin "Manual adjust modal" step with a full two-step explanation
-- of what the modal shows, what each balance score means, and adds math_blocks
-- for the nerds tab covering the three balance formulas.

UPDATE help_topics
SET
  steps = (
    SELECT jsonb_agg(step ORDER BY ordinality)
    FROM (
      SELECT step, ordinality FROM jsonb_array_elements(steps) WITH ORDINALITY AS t(step, ordinality)
      WHERE step->>'title' != 'Manual adjust modal'
      UNION ALL
      -- Replace with two richer steps inserted at the same position
      SELECT jsonb_build_object(
        'title', 'Manual Adjust modal',
        'description', 'Clicking **Adjust** on any match card opens the Manual Team Adjustment modal. The modal splits into three columns: **Team A** (cyan), **Team B** (purple), and **Unassigned Players** (fuchsia). You can drag any player card between these columns to reassign them. Dropping a player onto an occupied slot swaps the two players automatically. Dropping a player into the Unassigned column returns them to the pool. Changes are **local** — nothing is applied to the live session until you click **Save**. Clicking **Cancel** (or pressing Escape) discards all changes made inside the modal.',
        'screenshot_caption', 'Manual Adjust modal showing Team A, Team B, and Unassigned columns with player cards'
      ), 5.0
      UNION ALL
      SELECT jsonb_build_object(
        'title', 'Balance scores in the Adjust modal',
        'description', 'The header of the Adjust modal shows three live balance scores that update as you move players around. **Rank** shows how close the two teams are in average skill — 100 % means perfectly even, and each point of average-skill difference costs one percentage point. **Comfort** shows how evenly role-fit is distributed between the teams — a mismatch where one team has players out of position pulls this score down. **Overall** combines both figures and also factors in the absolute comfort level across all assigned players, not just the balance between teams. All three scores are colour-coded: green above 80 %, amber from 60–79 %, red below 60 %. Hover a score to see the raw per-team numbers.',
        'screenshot_caption', 'Balance score bar in the Adjust modal header showing Rank 87%, Comfort 91%, Overall 84%'
      ), 5.1
    ) AS combined(step, ordinality)
  ),
  math_blocks = '[
    {
      "heading": "Player skill value",
      "description": "Every player has a single number on the 0–100 scale used by the balance calculations. If the player has accumulated TrueSkill data from this session, their skill value is the average mu across all roles they have played at least one match in. If no match data exists yet, the committee-assigned pre-trial seeding (1–10) is multiplied by 10. Players with no seeding default to 50.",
      "latex": "v(p) = \\begin{cases} \\dfrac{1}{|R_p|} \\displaystyle\\sum_{r \\in R_p} \\mu_{p,r} & |R_p| > 0 \\\\[6pt] 10 \\cdot s_p & |R_p| = 0,\\; s_p \\text{ known} \\\\[6pt] 50 & \\text{otherwise} \\end{cases}"
    },
    {
      "heading": "Rank balance",
      "description": "Rank balance measures how close the two teams are in average skill. The average skill value is computed for each team, then the absolute difference is subtracted from 100 and clamped to the 0–100 range. A difference of zero gives 100 %. A difference of 30 points gives 70 %. A difference of 100 or more gives 0 %.",
      "latex": "\\text{RankBalance} = \\max\\!\\left(0,\\; 100 - \\left|\\bar{v}_A - \\bar{v}_B\\right|\\right)"
    },
    {
      "heading": "Comfort balance",
      "description": "Each player has a role-comfort score (0–10) derived from their sign-up preferences and historical role data. The average comfort is computed for each team. The comfort balance measures how even that average is across teams — each 0.1 difference in average comfort costs 1 percentage point.",
      "latex": "\\text{ComfortBalance} = \\max\\!\\left(0,\\; 100 - 10 \\cdot \\left|\\bar{c}_A - \\bar{c}_B\\right|\\right)"
    },
    {
      "heading": "Overall balance",
      "description": "The overall score is a weighted combination of rank balance (40 %), comfort balance (30 %), and a comfort score (30 %) representing how comfortable all assigned players are in their slots on average — independent of which team they are on. A team where everyone is playing their preferred role scores high here even if it does not affect balance.",
      "latex": "\\text{Overall} = \\operatorname{round}\\!\\left(0.4 \\cdot \\text{RankBalance} + 0.3 \\cdot \\text{ComfortBalance} + 0.3 \\cdot \\frac{\\bar{c}_{\\text{all}}}{10} \\cdot 100\\right)"
    }
  ]'::jsonb
WHERE slug = 'trials.live.autoassign';
