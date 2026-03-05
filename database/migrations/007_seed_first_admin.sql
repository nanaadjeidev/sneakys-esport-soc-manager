-- Migration 007: Seed First Platform Admin
-- Date: 2026-01-06
-- Description: Promotes the first user to platform admin
--
-- IMPORTANT: Replace 'YOUR_DISCORD_ID' or 'YOUR_USERNAME' with your actual values
-- You can find your Discord ID by enabling Developer Mode in Discord settings,
-- then right-clicking your profile and selecting "Copy User ID"

-- ============================================================================
-- Option 1: Set admin by Discord ID (recommended if you know your Discord ID)
-- ============================================================================
UPDATE "User"
SET is_platform_admin = TRUE
WHERE discord_id = '339866237922181121'  -- sneakyonnightmode
  AND is_platform_admin = FALSE;

-- ============================================================================
-- Option 2: Set admin by username (if you don't know Discord ID)
-- ============================================================================
-- Uncomment the line below and comment out the UPDATE above if you prefer username
-- UPDATE "User"
-- SET is_platform_admin = TRUE
-- WHERE username = 'YOUR_USERNAME'  -- Replace with your actual username
--   AND is_platform_admin = FALSE;

-- ============================================================================
-- Verification: Show the platform admins
-- ============================================================================
SELECT
    user_id,
    username,
    display_name,
    discord_id,
    university_email,
    is_platform_admin,
    created_at
FROM "User"
WHERE is_platform_admin = TRUE;

-- ============================================================================
-- Create audit log entry for first admin promotion
-- ============================================================================
INSERT INTO AdminAuditLog (
    admin_user_id,
    action_type,
    target_user_id,
    action_details,
    created_at
)
SELECT
    user_id,
    'seed_first_admin',
    user_id,
    jsonb_build_object(
        'method', 'migration_007',
        'note', 'Initial platform admin seeded via database migration'
    ),
    CURRENT_TIMESTAMP
FROM "User"
WHERE is_platform_admin = TRUE
LIMIT 1
ON CONFLICT DO NOTHING;

SELECT 'Migration 007 completed - First admin seeded' as status;
