-- Migration 044: Add discord_announcements and committee_grid to section_type check constraint
-- The original constraint only included the first 7 types; two new types were added later without updating the constraint.

ALTER TABLE public.universitypagesection
  DROP CONSTRAINT IF EXISTS universitypagesection_section_type_check;

DO $$ BEGIN
  ALTER TABLE public.universitypagesection
    ADD CONSTRAINT universitypagesection_section_type_check
    CHECK (section_type IN (
      'hero',
      'teams_grid',
      'achievement_list',
      'events_feed',
      'rich_text',
      'custom_image',
      'discord_widget',
      'discord_announcements',
      'committee_grid'
    ));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
