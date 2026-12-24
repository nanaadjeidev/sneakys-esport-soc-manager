-- 152_event_members_only.sql
-- Add RSVP and visibility controls to universityevent
--   is_members_only:     TRUE = only society members can RSVP (default TRUE)
--   visible_to_outside:  TRUE = event is shown to users from other universities (default TRUE)

ALTER TABLE public.universityevent
  ADD COLUMN IF NOT EXISTS is_members_only BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.universityevent
  ADD COLUMN IF NOT EXISTS visible_to_outside BOOLEAN NOT NULL DEFAULT TRUE;
