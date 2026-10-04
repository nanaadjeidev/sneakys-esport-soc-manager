-- Clarify that the character-role mapping modal uses drag and drop,
-- and describe the mechanic of dragging characters from the list into role columns.
UPDATE help_topics
SET steps = jsonb_set(
  steps,
  '{6,description}',
  '"For games that have a character or agent roster (Valorant, League of Legends, Overwatch 2, Marvel Rivals, and others), a **Configure Characters** button appears below the role list. Clicking it opens a modal with a full list of the game''s characters on one side and your configured roles on the other. Use **drag and drop** to drag characters from the list into the role columns they belong in. For example, drag Jett, Neon, Raze, Reyna, and Phoenix into *Duelist* in Valorant. A character can be dragged into more than one role — for instance, drag Jett into both *Duelist* and *Flex* if she fits both in your setup. Once saved, a summary shows how many characters are mapped per role. This step is optional but strongly recommended if you plan to use the Rank Bias seeding controls."'
)
WHERE slug = 'trials.roles';
