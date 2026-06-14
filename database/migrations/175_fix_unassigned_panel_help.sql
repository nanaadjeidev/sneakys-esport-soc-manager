-- Migration 175: Correct the Unassigned Players Panel help step.
-- The previous text incorrectly described dragging as the assignment method.
-- Players are assigned via the Adjust modal or by right-clicking a player card.

UPDATE help_topics
SET steps = (
  SELECT jsonb_agg(
    CASE
      WHEN step->>'title' = 'Unassigned players panel'
      THEN jsonb_set(
        step,
        '{description}',
        '"The left sidebar lists every player who is not currently placed in a lobby slot. This includes players who were present at sign-up time but have not been placed yet, players moved out of a slot mid-session, and players who joined after initial seeding. To assign an unassigned player, either open the **Adjust** modal on a match card and place them there, or right-click any player card in the sidebar and select the slot you want to assign them to."'::jsonb
      )
      ELSE step
    END
  )
  FROM jsonb_array_elements(steps) AS step
)
WHERE slug = 'trials.live.interface';
