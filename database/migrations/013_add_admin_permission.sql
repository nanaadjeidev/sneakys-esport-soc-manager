-- Migration: Add Admin Permission that grants all permissions
-- Created: 2026-01-07

-- Add 'admin' permission type to President roles
-- This permission grants access to all features
INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'admin'
FROM committeerole
WHERE LOWER(role_name) = 'president'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

-- Note: The permission middleware will check for 'admin' permission
-- and grant access to everything if present
