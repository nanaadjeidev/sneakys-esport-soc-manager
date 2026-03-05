-- Migration: Add Permissions and Tasks System for Committee Portal
-- Created: 2026-01-07

-- ============================================================================
-- PERMISSIONS SYSTEM
-- ============================================================================

-- Permission types that can be assigned to roles
CREATE TABLE IF NOT EXISTS rolepermission (
    permission_id SERIAL PRIMARY KEY,
    role_id INTEGER NOT NULL REFERENCES committeerole(role_id) ON DELETE CASCADE,
    permission_type VARCHAR(50) NOT NULL, -- e.g., 'manage_teams', 'manage_events', 'edit_public_page', 'manage_committee', 'view_analytics'
    game_id INTEGER REFERENCES game(game_id) ON DELETE CASCADE, -- NULL means all games, specific game_id for game-specific permissions
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_role_permission UNIQUE(role_id, permission_type, game_id)
);

CREATE INDEX IF NOT EXISTS idx_rolepermission_role ON rolepermission(role_id);
CREATE INDEX IF NOT EXISTS idx_rolepermission_type ON rolepermission(permission_type);
CREATE INDEX IF NOT EXISTS idx_rolepermission_game ON rolepermission(game_id) WHERE game_id IS NOT NULL;

-- ============================================================================
-- TASKS SYSTEM
-- ============================================================================

-- Tasks for committee members
CREATE TABLE IF NOT EXISTS committeetask (
    task_id SERIAL PRIMARY KEY,
    uni_id INTEGER NOT NULL REFERENCES university(uni_id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium', -- 'low', 'medium', 'high', 'urgent'
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'in_progress', 'completed', 'cancelled'
    assigned_to INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL, -- NULL means unassigned
    assigned_by INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
    due_date TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_task_status CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
    CONSTRAINT chk_task_priority CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    CONSTRAINT chk_task_completion CHECK (
        (status = 'completed' AND completed_at IS NOT NULL) OR
        (status != 'completed' AND completed_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_committeetask_uni ON committeetask(uni_id);
CREATE INDEX IF NOT EXISTS idx_committeetask_assigned_to ON committeetask(assigned_to) WHERE assigned_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_committeetask_status ON committeetask(status);
CREATE INDEX IF NOT EXISTS idx_committeetask_due_date ON committeetask(due_date) WHERE due_date IS NOT NULL;

-- Task comments for discussions
CREATE TABLE IF NOT EXISTS taskcomment (
    comment_id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES committeetask(task_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
    comment TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_taskcomment_task ON taskcomment(task_id);
CREATE INDEX IF NOT EXISTS idx_taskcomment_created ON taskcomment(created_at DESC);

-- ============================================================================
-- SEED DEFAULT PERMISSIONS
-- ============================================================================

-- Insert default permissions for President role (full access)
INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'manage_committee'
FROM committeerole
WHERE LOWER(role_name) = 'president'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'manage_teams'
FROM committeerole
WHERE LOWER(role_name) = 'president'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'manage_events'
FROM committeerole
WHERE LOWER(role_name) = 'president'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'edit_public_page'
FROM committeerole
WHERE LOWER(role_name) = 'president'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'view_analytics'
FROM committeerole
WHERE LOWER(role_name) = 'president'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'manage_tasks'
FROM committeerole
WHERE LOWER(role_name) = 'president'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

-- Events Coordinator permissions
INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'manage_events'
FROM committeerole
WHERE LOWER(role_name) = 'events coordinator'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

-- Secretary permissions
INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'edit_public_page'
FROM committeerole
WHERE LOWER(role_name) = 'secretary'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

-- ============================================================================
-- ADD GAME REPRESENTATIVE ROLES FOR EACH UNIVERSITY
-- ============================================================================

-- Add game representative roles for each university (one per game)
-- This creates roles like "Valorant Representative", "League of Legends Representative", etc.
INSERT INTO committeerole (role_name, role_description, role_order, uni_id)
SELECT
    g.game_name || ' Representative' as role_name,
    'Manages ' || g.game_name || ' teams and competitive activities' as role_description,
    100 + g.game_id as role_order, -- Start from 100 to keep them after core roles
    u.uni_id
FROM game g
CROSS JOIN university u
WHERE NOT EXISTS (
    SELECT 1 FROM committeerole cr
    WHERE cr.uni_id = u.uni_id
    AND cr.role_name = g.game_name || ' Representative'
)
ORDER BY u.uni_id, g.game_id;

-- Grant manage_teams permission for each game representative (game-specific)
INSERT INTO rolepermission (role_id, permission_type, game_id)
SELECT
    cr.role_id,
    'manage_teams',
    g.game_id
FROM committeerole cr
JOIN university u ON cr.uni_id = u.uni_id
JOIN game g ON cr.role_name = g.game_name || ' Representative'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;

-- ============================================================================
-- ADD SOCIAL MEDIA ROLE FOR EACH UNIVERSITY
-- ============================================================================

INSERT INTO committeerole (role_name, role_description, role_order, uni_id)
SELECT
    'Social Media Manager' as role_name,
    'Manages social media presence and online communications' as role_description,
    6 as role_order,
    uni_id
FROM university
WHERE NOT EXISTS (
    SELECT 1 FROM committeerole cr
    WHERE cr.uni_id = university.uni_id
    AND cr.role_name = 'Social Media Manager'
);

-- Grant edit_public_page permission to Social Media Manager
INSERT INTO rolepermission (role_id, permission_type)
SELECT role_id, 'edit_public_page'
FROM committeerole
WHERE role_name = 'Social Media Manager'
ON CONFLICT (role_id, permission_type, game_id) DO NOTHING;
