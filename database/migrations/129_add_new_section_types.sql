-- Migration 129: Add 11 new section types to universitypagesection check constraint
-- The 12 new section types added in the page builder feature were never added to the DB constraint,
-- causing 500 errors when inserting sections like twitch_live, youtube_live, custom_html, etc.

ALTER TABLE public.universitypagesection
  DROP CONSTRAINT IF EXISTS universitypagesection_section_type_check;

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
    'committee_grid',
    'countdown',
    'faq',
    'alumni',
    'games_showcase',
    'gallery',
    'video_embed',
    'twitch_live',
    'social_wall',
    'custom_html',
    'trophy_cabinet',
    'match_results',
    'youtube_live'
  ));
