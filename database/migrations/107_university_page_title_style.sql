-- Migration 107: Add title_style to universitypageconfig
-- Premium feature: lets universities choose how their hero title is rendered
-- Values: 'default' | 'gradient' | 'glow' | 'metallic'

ALTER TABLE universitypageconfig
  ADD COLUMN IF NOT EXISTS title_style TEXT DEFAULT 'default';
