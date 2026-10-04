-- Expand the "Player cards" step in trials.live.interface to cover:
--   comfortability score, character display, blue info button, and trial notes.
-- Also add math_blocks to trials.live.interface explaining how the
-- per-player comfort score is derived (referenced as "for the nerds").

-- 1. Update the "Player cards" step (0-based index 2, so 1-based position 3).
UPDATE help_topics
SET steps = (
  SELECT jsonb_agg(
    CASE idx
      WHEN 3 THEN jsonb_set(
        step,
        '{description}',
        $desc$"Each player card shows the player's **display name**, their **assigned role** for this round, their **rank** from sign-up, and any custom sign-up fields the trial creator marked as **Show on Card**. A **comfortability score** (0–10) is also displayed, indicating how well-suited the player is to their current role based on their sign-up preferences and character pool — higher is better. If the game uses characters, the character they played in the most recent round appears on the card once it has been logged. Tap the **blue information icon** on any card to expand a full player breakdown, including their role ratings from previous rounds in the session. You can attach a quick note to a player by clicking **Add Trial Note** on their card — notes are visible to all committee members for the duration of the session."$desc$
      )
      ELSE step
    END
    ORDER BY idx
  )
  FROM jsonb_array_elements(steps) WITH ORDINALITY AS t(step, idx)
)
WHERE slug = 'trials.live.interface';

-- 2. Add math_blocks to trials.live.interface explaining the comfort score formula.
UPDATE help_topics
SET math_blocks = $math$[
  {
    "heading": "Comfort score per role (non-Flex)",
    "latex": "c_{p,r} = \\min\\!\\Bigl(3 \\;+\\; \\min\\bigl(|\\text{chars}_{p,r}|,\\, 5\\bigr) \\;+\\; 2 \\cdot \\mathbf{1}\\bigl[r \\in \\text{roles}_p\\bigr],\\; 10\\Bigr)",
    "description": "Every player gets a base comfort of 3 in every role. One extra point is added for each character in their pool that maps to that role, up to a maximum of 5 character points. A further 2 points are added if the player explicitly ticked that role at sign-up. The total is capped at 10. A player with five matching characters who also selected the role therefore scores 10; a player with no characters and who did not tick the role scores 3."
  },
  {
    "heading": "Comfort score for Flex",
    "latex": "c_{p,\\text{Flex}} = \\min\\!\\left(\\operatorname{round}\\!\\left(5 + \\frac{|\\text{roles}_p \\setminus \\{\\text{Flex}\\}|}{|\\text{all roles} \\setminus \\{\\text{Flex}\\}|} \\cdot 5\\right),\\; 10\\right)",
    "description": "Flex comfort is not based on characters. Instead it reflects how versatile the player is: it starts at 5 and rises linearly to 10 as the player selects more non-Flex roles at sign-up. A player who ticked every non-Flex role gets 10; a player who ticked none gets 5. This rewards generalists who can fill any gap without penalising specialists."
  }
]$math$::jsonb
WHERE slug = 'trials.live.interface';
