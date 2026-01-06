-- ============================================================================
-- University Esports Management Platform - PostgreSQL Database Schema
-- ============================================================================
-- This schema supports university esports societies with committee management,
-- team organization, and trial tracking functionality.
--
-- Design Principles:
-- - Historical data preservation (no overwrites)
-- - Temporal tracking with composite primary keys
-- - University-scoped entities (teams, roles)
-- - Proper indexing for query performance
-- ============================================================================

-- ============================================================================
-- EXTENSIONS
-- ============================================================================
-- Enable UUID generation if needed for future use
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- TABLE: University
-- ============================================================================
-- Stores university information. Universities are the top-level organizational
-- entity in the system. Each university has unique identification and email
-- domain for student verification.
-- ============================================================================
CREATE TABLE University (
    uni_id SERIAL PRIMARY KEY,
    uni_name VARCHAR(255) NOT NULL,
    uni_handle VARCHAR(50) NOT NULL UNIQUE,
    email_domain VARCHAR(100) NOT NULL UNIQUE,
    logo_url VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Constraints
    CONSTRAINT chk_uni_handle_format CHECK (uni_handle ~ '^[a-z0-9_-]+$'),

    -- Validate academic email domains (must end with recognized academic suffixes)
    CONSTRAINT chk_email_domain_academic CHECK (
        email_domain ~ '\.(edu|ac\.uk|edu\.au|ac\.nz|ac\.za|edu\.sg|ac\.jp|edu\.cn|ac\.in|edu\.my|ac\.th|edu\.hk|ac\.kr|edu\.tw|ac\.at|edu\.br|ac\.il|edu\.tr|ac\.id|edu\.ph|ac\.ae|edu\.sa|edu\.eg|ac\.ir|edu\.pk|ac\.lk|edu\.bd|ac\.np|edu\.vn|ac\.mw|edu\.ng|ac\.ug|edu\.gh|ac\.ke|edu\.et|ac\.tz|edu\.zm|ac\.zw|edu\.bw|ac\.mz|ac\.ma|edu\.dz|ac\.tn|edu\.jo|ac\.lb|edu\.sy|ac\.iq|edu\.ye|ac\.om|edu\.kw|ac\.qa|edu\.bh|ac\.cy|edu\.mt|ac\.is|edu\.ee|ac\.lv|edu\.lt|ac\.by|edu\.ua|ac\.md|edu\.ge|ac\.am|edu\.az|ac\.kz|edu\.uz|ac\.tm|edu\.kg|ac\.tj|edu\.mn|ac\.fj|edu\.pg|ac\.ws|edu\.to|ac\.vu|edu\.sb|ac\.ki|edu\.tv|ac\.pw|edu\.mh|ac\.fm|edu\.gu|ac\.mp|edu\.as|ac\.vi|edu\.pr|ac\.do|edu\.jm|ac\.tt|edu\.bb|ac\.gd|edu\.lc|ac\.vc|edu\.ag|ac\.kn|edu\.dm|ac\.ms|edu\.vg|ac\.ky|edu\.bz|ac\.gt|edu\.hn|ac\.sv|edu\.ni|ac\.cr|edu\.pa|ac\.co|edu\.ve|ac\.gy|edu\.sr|ac\.gf|edu\.ec|ac\.pe|edu\.bo|ac\.py|edu\.uy|ac\.ar|edu\.cl|ac\.fk|edu\.gs|ac\.sh|edu\.tc|ac\.bm|edu\.gl|ac\.fo|edu\.ax|edu\.fi|ac\.se|edu\.no|ac\.dk|edu\.de|ac\.pl|edu\.cz|ac\.sk|edu\.hu|ac\.ro|edu\.bg|ac\.gr|edu\.mk|edu\.al|ac\.rs|edu\.hr|ac\.si|edu\.ba|edu\.me|ac\.xk)$'
    )
);

-- Index for looking up universities by handle (common operation)
CREATE INDEX idx_university_handle ON University(uni_handle);

COMMENT ON TABLE University IS 'Universities participating in the esports platform';
COMMENT ON COLUMN University.email_domain IS 'Academic email domain for student verification (must end with .edu, .ac.uk, .edu.au, etc.)';

-- ============================================================================
-- TABLE: User
-- ============================================================================
-- Stores user accounts. Each user belongs to exactly one university.
-- Users are verified through their university email domain.
-- ============================================================================
CREATE TABLE "User" (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    display_name VARCHAR(100) NOT NULL,
    discord_id VARCHAR(50) UNIQUE,
    university_email VARCHAR(255) NOT NULL UNIQUE,
    personal_email VARCHAR(255),
    uni_id INTEGER NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_alumni BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_user_university
        FOREIGN KEY (uni_id)
        REFERENCES University(uni_id)
        ON DELETE CASCADE,  -- If university is deleted, remove its users

    -- Constraints
    CONSTRAINT chk_username_format CHECK (username ~ '^[a-zA-Z0-9_-]+$'),
    CONSTRAINT chk_university_email_format CHECK (
        university_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    ),
    CONSTRAINT chk_personal_email_format CHECK (
        personal_email IS NULL OR
        personal_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    )
);

-- Indexes for common queries
CREATE INDEX idx_user_uni_id ON "User"(uni_id);
CREATE INDEX idx_user_discord_id ON "User"(discord_id) WHERE discord_id IS NOT NULL;
CREATE INDEX idx_user_verified ON "User"(verified) WHERE verified = TRUE;
CREATE INDEX idx_user_alumni ON "User"(uni_id, is_alumni);
CREATE INDEX idx_user_university_email ON "User"(university_email);

COMMENT ON TABLE "User" IS 'Platform users linked to universities';
COMMENT ON COLUMN "User".discord_id IS 'Optional Discord user ID for integration';
COMMENT ON COLUMN "User".university_email IS 'Official university email address (must match university domain)';
COMMENT ON COLUMN "User".personal_email IS 'Optional personal email address for alternative contact';
COMMENT ON COLUMN "User".verified IS 'Whether user has verified their university email';
COMMENT ON COLUMN "User".is_alumni IS 'Whether user is an alumni (graduated) or current student';

-- ============================================================================
-- TRIGGER: Validate University Email Domain
-- ============================================================================
-- Ensures that a user's university_email ends with their university's email_domain
-- ============================================================================
CREATE OR REPLACE FUNCTION validate_university_email()
RETURNS TRIGGER AS $$
DECLARE
    uni_domain TEXT;
BEGIN
    -- Get the email domain for the user's university
    SELECT email_domain INTO uni_domain
    FROM University
    WHERE uni_id = NEW.uni_id;

    -- Check if the university email ends with the university's domain
    IF NOT (NEW.university_email LIKE '%@' || uni_domain OR
            NEW.university_email LIKE '%@%.' || uni_domain) THEN
        RAISE EXCEPTION 'University email must end with university domain: %', uni_domain;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_university_email
    BEFORE INSERT OR UPDATE OF university_email, uni_id ON "User"
    FOR EACH ROW
    EXECUTE FUNCTION validate_university_email();

-- ============================================================================
-- TABLE: CommitteeRole
-- ============================================================================
-- Stores committee role definitions. Roles are scoped to individual universities
-- (e.g., "President", "Vice President", "Social Media Manager").
-- role_order determines display hierarchy.
-- ============================================================================
CREATE TABLE CommitteeRole (
    role_id SERIAL PRIMARY KEY,
    role_name VARCHAR(100) NOT NULL,
    role_order INTEGER NOT NULL DEFAULT 999,
    role_description TEXT,
    uni_id INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_role_university
        FOREIGN KEY (uni_id)
        REFERENCES University(uni_id)
        ON DELETE CASCADE,  -- If university is deleted, remove its roles

    -- Constraints
    CONSTRAINT uq_role_name_per_uni UNIQUE (uni_id, role_name)
);

-- Indexes
CREATE INDEX idx_committeerole_uni_id ON CommitteeRole(uni_id);
CREATE INDEX idx_committeerole_order ON CommitteeRole(uni_id, role_order);

COMMENT ON TABLE CommitteeRole IS 'Committee roles defined per university';
COMMENT ON COLUMN CommitteeRole.role_order IS 'Display order (lower numbers = higher priority)';

-- ============================================================================
-- TABLE: UserCommitteeRole
-- ============================================================================
-- Junction table tracking user committee role assignments over time.
-- Uses composite PK (user_id, role_id, assigned_at) to preserve historical data.
-- This allows users to hold the same role multiple times across different periods.
-- ============================================================================
CREATE TABLE UserCommitteeRole (
    user_id INTEGER NOT NULL,
    role_id INTEGER NOT NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    -- Composite Primary Key (preserves history)
    PRIMARY KEY (user_id, role_id, assigned_at),

    -- Foreign Keys
    CONSTRAINT fk_ucr_user
        FOREIGN KEY (user_id)
        REFERENCES "User"(user_id)
        ON DELETE CASCADE,  -- If user is deleted, remove their role assignments

    CONSTRAINT fk_ucr_role
        FOREIGN KEY (role_id)
        REFERENCES CommitteeRole(role_id)
        ON DELETE CASCADE,  -- If role is deleted, remove all assignments of that role

    -- Constraints
    CONSTRAINT chk_ucr_dates CHECK (ended_at IS NULL OR ended_at > assigned_at),
    CONSTRAINT chk_ucr_active_dates CHECK (
        (is_active = TRUE AND ended_at IS NULL) OR
        (is_active = FALSE AND ended_at IS NOT NULL)
    )
);

-- Indexes for common queries
CREATE INDEX idx_ucr_user_id ON UserCommitteeRole(user_id);
CREATE INDEX idx_ucr_role_id ON UserCommitteeRole(role_id);
CREATE INDEX idx_ucr_is_active ON UserCommitteeRole(user_id, is_active) WHERE is_active = TRUE;
CREATE INDEX idx_ucr_assigned_at ON UserCommitteeRole(assigned_at DESC);

COMMENT ON TABLE UserCommitteeRole IS 'Historical tracking of user committee role assignments';
COMMENT ON COLUMN UserCommitteeRole.assigned_at IS 'Part of PK to allow multiple assignments of same role over time';
COMMENT ON COLUMN UserCommitteeRole.is_active IS 'Whether this role assignment is currently active';

-- ============================================================================
-- TABLE: Game
-- ============================================================================
-- Stores supported games. This is a simple lookup table.
-- ============================================================================
CREATE TABLE Game (
    game_id SERIAL PRIMARY KEY,
    game_name VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE Game IS 'Games supported by the platform';

-- ============================================================================
-- TABLE: Team
-- ============================================================================
-- Stores teams. Each team belongs to one university and one game.
-- team_type distinguishes between trial teams, main teams, academy teams, etc.
-- ============================================================================
CREATE TABLE Team (
    team_id SERIAL PRIMARY KEY,
    team_name VARCHAR(100) NOT NULL,
    team_type VARCHAR(50) NOT NULL DEFAULT 'trial',
    nse_link VARCHAR(500),
    nuel_link VARCHAR(500),
    uni_id INTEGER NOT NULL,
    game_id INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_team_university
        FOREIGN KEY (uni_id)
        REFERENCES University(uni_id)
        ON DELETE CASCADE,  -- If university is deleted, remove its teams

    CONSTRAINT fk_team_game
        FOREIGN KEY (game_id)
        REFERENCES Game(game_id)
        ON DELETE CASCADE,  -- If game is removed, remove its teams

    -- Constraints
    CONSTRAINT chk_team_type CHECK (team_type IN ('trial', 'main', 'academy', 'casual', 'other')),
    CONSTRAINT uq_team_name_per_uni_game UNIQUE (uni_id, game_id, team_name),
    CONSTRAINT chk_nse_link_url CHECK (
        nse_link IS NULL OR
        nse_link ~* '^https?://(www\.)?nationalesports\.com/.*$'
    ),
    CONSTRAINT chk_nuel_link_url CHECK (
        nuel_link IS NULL OR
        nuel_link ~* '^https?://(www\.)?nuel\.co\.uk/.*$'
    )
);

-- Indexes
CREATE INDEX idx_team_uni_id ON Team(uni_id);
CREATE INDEX idx_team_game_id ON Team(game_id);
CREATE INDEX idx_team_uni_game ON Team(uni_id, game_id);
CREATE INDEX idx_team_type ON Team(team_type);

COMMENT ON TABLE Team IS 'Teams organized by university and game';
COMMENT ON COLUMN Team.team_type IS 'Type of team: trial, main, academy, casual, other';
COMMENT ON COLUMN Team.nse_link IS 'Optional link to National Student Esports (NSE) team page';
COMMENT ON COLUMN Team.nuel_link IS 'Optional link to National University Esports League (NUEL) team page';

-- ============================================================================
-- TABLE: TeamUser
-- ============================================================================
-- Junction table tracking team membership over time.
-- Uses composite PK (user_id, team_id, joined_at) to preserve historical data.
-- This allows users to join/leave/rejoin teams while maintaining full history.
-- ============================================================================
CREATE TABLE TeamUser (
    user_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    left_at TIMESTAMP,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    -- Composite Primary Key (preserves history)
    PRIMARY KEY (user_id, team_id, joined_at),

    -- Foreign Keys
    CONSTRAINT fk_tu_user
        FOREIGN KEY (user_id)
        REFERENCES "User"(user_id)
        ON DELETE CASCADE,  -- If user is deleted, remove their team memberships

    CONSTRAINT fk_tu_team
        FOREIGN KEY (team_id)
        REFERENCES Team(team_id)
        ON DELETE CASCADE,  -- If team is deleted, remove all memberships

    -- Constraints
    CONSTRAINT chk_tu_dates CHECK (left_at IS NULL OR left_at > joined_at),
    CONSTRAINT chk_tu_active_dates CHECK (
        (is_active = TRUE AND left_at IS NULL) OR
        (is_active = FALSE AND left_at IS NOT NULL)
    )
);

-- Indexes for common queries
CREATE INDEX idx_tu_user_id ON TeamUser(user_id);
CREATE INDEX idx_tu_team_id ON TeamUser(team_id);
CREATE INDEX idx_tu_is_active ON TeamUser(team_id, is_active) WHERE is_active = TRUE;
CREATE INDEX idx_tu_joined_at ON TeamUser(joined_at DESC);

COMMENT ON TABLE TeamUser IS 'Historical tracking of team memberships';
COMMENT ON COLUMN TeamUser.joined_at IS 'Part of PK to allow users to rejoin teams over time';
COMMENT ON COLUMN TeamUser.is_active IS 'Whether this team membership is currently active';

-- ============================================================================
-- SUMMARY OF CASCADE DECISIONS
-- ============================================================================
-- University deletion → Cascades to: User, CommitteeRole, Team
--   Rationale: University is the root entity; if removed, all dependent data should be cleaned up
--
-- User deletion → Cascades to: UserCommitteeRole, TeamUser
--   Rationale: User memberships/roles are meaningless without the user
--
-- CommitteeRole deletion → Cascades to: UserCommitteeRole
--   Rationale: Role assignments are meaningless without the role definition
--
-- Game deletion → Cascades to: Team
--   Rationale: If a game is removed from the platform, its teams should be removed
--
-- Team deletion → Cascades to: TeamUser
--   Rationale: Team memberships are meaningless without the team
-- ============================================================================
