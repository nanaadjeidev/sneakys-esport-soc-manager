-- Add committee_tab_layout to universitypageconfig
-- Controls the display layout of the dedicated /committee tab
ALTER TABLE universitypageconfig
  ADD COLUMN IF NOT EXISTS committee_tab_layout VARCHAR(50) DEFAULT 'grid';
