-- Allow dots in usernames
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS chk_username_format;
ALTER TABLE "User" ADD CONSTRAINT chk_username_format CHECK (username ~ '^[a-zA-Z0-9._-]+$');
