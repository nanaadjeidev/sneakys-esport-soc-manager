-- Add pronouns field to User table
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS pronouns VARCHAR(50) DEFAULT NULL;
