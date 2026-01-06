-- ============================================================================
-- Migration: Add Discord OAuth Support
-- ============================================================================
-- This migration adds support for Discord OAuth by:
-- 1. Adding avatar_url field to store Discord profile pictures
-- 2. Making university_email nullable (users can add it later for verification)
-- 3. Making uni_id nullable (users can select university after signup)
-- 4. Updating triggers to handle nullable university_email
-- ============================================================================

-- Add avatar_url field for Discord profile pictures
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500);

-- Make university_email nullable (users add it later for verification)
ALTER TABLE "User" ALTER COLUMN university_email DROP NOT NULL;

-- Make uni_id nullable (users select university after Discord login)
ALTER TABLE "User" ALTER COLUMN uni_id DROP NOT NULL;

-- Update the university email validation trigger to only validate when email is provided
DROP TRIGGER IF EXISTS trg_validate_university_email ON "User";

CREATE OR REPLACE FUNCTION validate_university_email()
RETURNS TRIGGER AS $$
DECLARE
    uni_domain TEXT;
BEGIN
    -- Only validate if both university_email and uni_id are provided
    IF NEW.university_email IS NOT NULL AND NEW.uni_id IS NOT NULL THEN
        -- Get the email domain for the user's university
        SELECT email_domain INTO uni_domain
        FROM University
        WHERE uni_id = NEW.uni_id;

        -- Check if the university email ends with the university's domain
        IF NOT (NEW.university_email LIKE '%@' || uni_domain OR
                NEW.university_email LIKE '%@%.' || uni_domain) THEN
            RAISE EXCEPTION 'University email must end with university domain: %', uni_domain;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_university_email
    BEFORE INSERT OR UPDATE OF university_email, uni_id ON "User"
    FOR EACH ROW
    EXECUTE FUNCTION validate_university_email();

-- Add comment for new field
COMMENT ON COLUMN "User".avatar_url IS 'Discord profile picture URL';

-- Update table comment
COMMENT ON TABLE "User" IS 'Platform users linked to universities. Users can sign up via Discord OAuth and add university details later.';
