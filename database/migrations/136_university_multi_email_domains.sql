-- Migration 136: support multiple university email domains with suffix matching

ALTER TABLE university
  ADD COLUMN IF NOT EXISTS email_domains VARCHAR(100)[];

UPDATE university
SET email_domains = ARRAY[email_domain]
WHERE email_domains IS NULL;

ALTER TABLE university
  ALTER COLUMN email_domains SET NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_university_email_domains() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.email_domains IS NULL OR cardinality(NEW.email_domains) = 0 THEN
    IF NEW.email_domain IS NOT NULL THEN
      NEW.email_domains := ARRAY[LOWER(NEW.email_domain)::VARCHAR(100)];
    END IF;
  ELSE
    NEW.email_domains := ARRAY(
      SELECT normalized_domain
      FROM (
        SELECT LOWER(domain)::VARCHAR(100) AS normalized_domain, MIN(ord) AS first_ord
        FROM unnest(NEW.email_domains) WITH ORDINALITY AS domains(domain, ord)
        WHERE domain IS NOT NULL AND BTRIM(domain) <> ''
        GROUP BY LOWER(domain)::VARCHAR(100)
      ) normalized_domains
      ORDER BY first_ord
    );

    IF NEW.email_domain IS NULL OR BTRIM(NEW.email_domain) = '' THEN
      NEW.email_domain := NEW.email_domains[1];
    END IF;
  END IF;

  IF NEW.email_domain IS NOT NULL THEN
    NEW.email_domain := LOWER(NEW.email_domain);
  END IF;

  IF NEW.email_domains IS NOT NULL AND cardinality(NEW.email_domains) > 0 THEN
    NEW.email_domain := NEW.email_domains[1];
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_university_email_domains ON university;

CREATE TRIGGER trg_sync_university_email_domains
BEFORE INSERT OR UPDATE OF email_domain, email_domains ON university
FOR EACH ROW
EXECUTE FUNCTION public.sync_university_email_domains();

CREATE OR REPLACE FUNCTION validate_university_email_domains(domains VARCHAR(100)[], is_open_enrollment BOOLEAN)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    cardinality(domains) > 0
    AND (
      is_open_enrollment = TRUE
      OR NOT EXISTS (
        SELECT 1
        FROM unnest(domains) AS domain
        WHERE domain !~ '\.(edu|ac\.uk|edu\.au|ac\.nz|ac\.za|edu\.sg|ac\.jp|edu\.cn|ac\.in|edu\.my|ac\.th|edu\.hk|ac\.kr|edu\.tw|ac\.at|edu\.br|ac\.il|edu\.tr|ac\.id|edu\.ph|ac\.ae|edu\.sa|edu\.eg|ac\.ir|edu\.pk|ac\.lk|edu\.bd|ac\.np|edu\.vn|ac\.mw|edu\.ng|ac\.ug|edu\.gh|ac\.ke|edu\.et|ac\.tz|edu\.zm|ac\.zw|edu\.bw|ac\.mz|ac\.ma|edu\.dz|ac\.tn|edu\.jo|ac\.lb|edu\.sy|ac\.iq|edu\.ye|ac\.om|edu\.kw|ac\.qa|edu\.bh|ac\.cy|edu\.mt|ac\.is|edu\.ee|ac\.lv|edu\.lt|ac\.by|edu\.ua|ac\.md|edu\.ge|ac\.am|edu\.az|ac\.kz|edu\.uz|ac\.tm|edu\.kg|ac\.tj|edu\.mn|ac\.fj|edu\.pg|ac\.ws|edu\.to|ac\.vu|edu\.sb|ac\.ki|edu\.tv|ac\.pw|edu\.mh|ac\.fm|edu\.gu|ac\.mp|edu\.as|ac\.vi|edu\.pr|ac\.do|edu\.jm|ac\.tt|edu\.bb|ac\.gd|edu\.lc|ac\.vc|edu\.ag|ac\.kn|edu\.dm|ac\.ms|edu\.vg|ac\.ky|edu\.bz|ac\.gt|edu\.hn|ac\.sv|edu\.ni|ac\.cr|edu\.pa|ac\.co|edu\.ve|ac\.gy|edu\.sr|ac\.gf|edu\.ec|ac\.pe|edu\.bo|ac\.py|edu\.uy|ac\.ar|edu\.cl|ac\.fk|edu\.gs|ac\.sh|edu\.tc|ac\.bm|edu\.gl|ac\.fo|edu\.ax|edu\.fi|ac\.se|edu\.no|ac\.dk|edu\.de|ac\.pl|edu\.cz|ac\.sk|edu\.hu|ac\.ro|edu\.bg|ac\.gr|edu\.mk|edu\.al|ac\.rs|edu\.hr|ac\.si|edu\.ba|edu\.me|ac\.xk)$'
      )
    );
$$;

ALTER TABLE university
  DROP CONSTRAINT IF EXISTS chk_email_domain_academic;

ALTER TABLE university
  ADD CONSTRAINT chk_email_domains_academic
  CHECK (validate_university_email_domains(email_domains, open_enrollment));

CREATE OR REPLACE FUNCTION public.validate_university_email() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    uni_domains TEXT[];
BEGIN
    IF NEW.university_email IS NOT NULL AND NEW.uni_id IS NOT NULL THEN
        SELECT email_domains::TEXT[] INTO uni_domains
        FROM University
        WHERE uni_id = NEW.uni_id;

        IF uni_domains IS NULL OR NOT EXISTS (
            SELECT 1
            FROM unnest(uni_domains) AS uni_domain
            WHERE NEW.university_email LIKE '%@' || uni_domain
               OR NEW.university_email LIKE '%@%.' || uni_domain
        ) THEN
            RAISE EXCEPTION 'University email must end with one of the university domains: %', array_to_string(uni_domains, ', ');
        END IF;
    END IF;

    RETURN NEW;
END;
$$;
