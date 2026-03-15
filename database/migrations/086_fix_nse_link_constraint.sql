-- Fix NSE link constraint to allow nse.gg domain (the actual NSE website)
-- nationalesports.com was the old placeholder; real URLs use nse.gg

ALTER TABLE team DROP CONSTRAINT IF EXISTS chk_nse_link_url;

DO $$ BEGIN
  ALTER TABLE team ADD CONSTRAINT chk_nse_link_url
    CHECK (
      nse_link IS NULL
      OR nse_link ~* '^https?://(www\.)?nse\.gg/.*$'
      OR nse_link ~* '^https?://(www\.)?nationalesports\.com/.*$'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
