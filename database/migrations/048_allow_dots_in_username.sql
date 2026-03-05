-- Allow dots in usernames
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS chk_username_format;
DO $$ BEGIN
  ALTER TABLE "User" ADD CONSTRAINT chk_username_format CHECK (username ~ '^[a-zA-Z0-9._-]+$');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
