-- Add open_enrollment flag to university table
-- Allows a university to accept any user without email domain verification

ALTER TABLE university
  ADD COLUMN IF NOT EXISTS open_enrollment BOOLEAN NOT NULL DEFAULT FALSE;

-- Relax the academic email domain constraint so open-enrollment universities
-- can use a placeholder domain (e.g. "open-{slug}") that won't match academic TLDs
ALTER TABLE university
  DROP CONSTRAINT IF EXISTS chk_email_domain_academic;

DO $$ BEGIN
  ALTER TABLE university
    ADD CONSTRAINT chk_email_domain_academic CHECK (
      open_enrollment = TRUE
      OR (email_domain ~ '\.(edu|ac\.uk|edu\.au|ac\.nz|ac\.za|edu\.sg|ac\.jp|edu\.cn|ac\.in|edu\.my|ac\.th|edu\.hk|ac\.kr|edu\.tw|ac\.at|edu\.br|ac\.il|edu\.tr|ac\.id|edu\.ph|ac\.ae|edu\.sa|edu\.eg|ac\.ir|edu\.pk|ac\.lk|edu\.bd|ac\.np|edu\.vn|ac\.mw|edu\.ng|ac\.ug|edu\.gh|ac\.ke|edu\.et|ac\.tz|edu\.zm|ac\.zw|edu\.bw|ac\.mz|ac\.ma|edu\.dz|ac\.tn|edu\.jo|ac\.lb|edu\.sy|ac\.iq|edu\.ye|ac\.om|edu\.kw|ac\.qa|edu\.bh|ac\.cy|edu\.mt|ac\.is|edu\.ee|ac\.lv|edu\.lt|ac\.by|edu\.ua|ac\.md|edu\.ge|ac\.am|edu\.az|ac\.kz|edu\.uz|ac\.tm|edu\.kg|ac\.tj|edu\.mn|ac\.fj|edu\.pg|ac\.ws|edu\.to|ac\.vu|edu\.sb|ac\.ki|edu\.tv|ac\.pw|edu\.mh|ac\.fm|edu\.gu|ac\.mp|edu\.as|ac\.vi|edu\.pr|ac\.do|edu\.jm|ac\.tt|edu\.bb|ac\.gd|edu\.lc|ac\.vc|edu\.ag|ac\.kn|edu\.dm|ac\.ms|edu\.vg|ac\.ky|edu\.bz|ac\.gt|edu\.hn|ac\.sv|edu\.ni|ac\.cr|edu\.pa|ac\.co|edu\.ve|ac\.gy|edu\.sr|ac\.gf|edu\.ec|ac\.pe|edu\.bo|ac\.py|edu\.uy|ac\.ar|edu\.cl|ac\.fk|edu\.gs|ac\.sh|edu\.tc|ac\.bm|edu\.gl|ac\.fo|edu\.ax|edu\.fi|ac\.se|edu\.no|ac\.dk|edu\.de|ac\.pl|edu\.cz|ac\.sk|edu\.hu|ac\.ro|edu\.bg|ac\.gr|edu\.mk|edu\.al|ac\.rs|edu\.hr|ac\.si|edu\.ba|edu\.me|ac\.xk)$')
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
