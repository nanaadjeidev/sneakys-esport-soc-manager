-- Correct the Character-Role Mappings step in trials.roles.
-- The help text incorrectly stated each character can only be in one role.
-- Characters can appear in multiple roles simultaneously (e.g. Jett in both Duelist and Flex).
UPDATE help_topics
SET steps = jsonb_set(
  steps,
  '{6,description}',
  '"For games that have a character or agent roster (Valorant, League of Legends, Overwatch 2, Marvel Rivals, and others), a **Configure Characters** button appears below the role list. Clicking it opens a modal where you can drag each character into one or more roles. For example, you might assign Jett, Neon, Raze, Reyna, and Phoenix to *Duelist* in Valorant, and also add Jett and Neon to *Flex* if they are commonly played there. A character can appear in as many roles as makes sense for your configuration. Once saved, a summary shows how many characters are mapped per role. This step is optional but strongly recommended if you plan to use the Rank Bias seeding controls."'
)
WHERE slug = 'trials.roles';
