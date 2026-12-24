-- Migration 109: Add subtitle_style to universitypageconfig
-- Premium feature: controls how the hero subtitle is displayed (layout/design, not just text effects)
-- Values: 'plain' | 'eyebrow' | 'badge' | 'divider' | 'tag'

ALTER TABLE universitypageconfig
  ADD COLUMN IF NOT EXISTS subtitle_style TEXT DEFAULT 'plain';
