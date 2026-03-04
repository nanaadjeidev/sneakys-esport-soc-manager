-- Migration: Add Trials Sign-Up and Management System
-- This allows universities to run player trials for specific games
-- Date: 2026-01-07

-- ============================================================================
-- TrialSession Table
-- Stores trial sessions - one active trial per game per university
-- ============================================================================

CREATE TABLE TrialSession (
    trial_session_id SERIAL PRIMARY KEY,
    uni_id INTEGER NOT NULL,
    game_id INTEGER NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'open',  -- 'open', 'in_progress', 'closed'
    max_signups INTEGER,  -- NULL = unlimited signups
    signup_deadline TIMESTAMP,  -- NULL = no deadline
    created_by INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP,  -- When "Start Trials" was clicked
    closed_at TIMESTAMP,   -- When trial was closed

    -- Foreign Keys
    CONSTRAINT fk_trial_uni FOREIGN KEY (uni_id) REFERENCES University(uni_id) ON DELETE CASCADE,
    CONSTRAINT fk_trial_game FOREIGN KEY (game_id) REFERENCES Game(game_id) ON DELETE CASCADE,
    CONSTRAINT fk_trial_creator FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE SET NULL,

    -- Constraints
    CONSTRAINT chk_trial_status CHECK (status IN ('open', 'in_progress', 'closed')),
    CONSTRAINT chk_trial_dates CHECK (
        (started_at IS NULL OR started_at >= created_at) AND
        (closed_at IS NULL OR closed_at >= created_at)
    )
);

-- Enforce one active (non-closed) trial per game per university
CREATE UNIQUE INDEX idx_one_active_trial_per_game
ON TrialSession(uni_id, game_id)
WHERE status != 'closed';

-- Indexes for performance
CREATE INDEX idx_trial_uni_game ON TrialSession(uni_id, game_id);
CREATE INDEX idx_trial_status ON TrialSession(status);
CREATE INDEX idx_trial_created_at ON TrialSession(created_at DESC);

-- ============================================================================
-- TrialSignup Table
-- Stores individual player sign-ups for trials
-- ============================================================================

CREATE TABLE TrialSignup (
    signup_id SERIAL PRIMARY KEY,
    trial_session_id INTEGER NOT NULL,

    -- Player Information (collected even if not logged in)
    player_name VARCHAR(100) NOT NULL,
    player_email VARCHAR(255) NOT NULL,
    user_id INTEGER,  -- NULL if not a registered user yet

    -- Gaming Details
    in_game_name VARCHAR(100),
    current_rank VARCHAR(100),
    peak_rank VARCHAR(100),
    roles_positions TEXT,  -- JSON array or comma-separated
    main_characters TEXT,  -- JSON array or comma-separated (agents/heroes/champions)

    -- Experience & Availability
    previous_experience TEXT,
    team_experience TEXT,  -- Previous team experience
    availability TEXT,  -- When they're available for trials
    preferred_contact VARCHAR(50),  -- 'email' or 'discord'
    discord_username VARCHAR(100),

    -- Additional Info
    additional_notes TEXT,

    -- Evaluation Fields (filled by game managers)
    rating INTEGER,  -- 1-5 stars
    evaluator_notes TEXT,
    evaluated_by INTEGER,
    evaluated_at TIMESTAMP,

    -- Status
    status VARCHAR(20) NOT NULL DEFAULT 'pending',  -- 'pending', 'accepted', 'rejected', 'waitlist'

    -- Timestamps
    signed_up_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_signup_trial FOREIGN KEY (trial_session_id) REFERENCES TrialSession(trial_session_id) ON DELETE CASCADE,
    CONSTRAINT fk_signup_user FOREIGN KEY (user_id) REFERENCES "User"(user_id) ON DELETE SET NULL,
    CONSTRAINT fk_signup_evaluator FOREIGN KEY (evaluated_by) REFERENCES "User"(user_id) ON DELETE SET NULL,

    -- Constraints
    CONSTRAINT chk_signup_status CHECK (status IN ('pending', 'accepted', 'rejected', 'waitlist')),
    CONSTRAINT chk_signup_rating CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    CONSTRAINT chk_signup_email CHECK (player_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),

    -- Prevent duplicate signups (same email per trial)
    CONSTRAINT uq_signup_email_per_trial UNIQUE(trial_session_id, player_email)
);

-- Indexes for performance
CREATE INDEX idx_signup_trial ON TrialSignup(trial_session_id);
CREATE INDEX idx_signup_user ON TrialSignup(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_signup_status ON TrialSignup(status);
CREATE INDEX idx_signup_rating ON TrialSignup(rating) WHERE rating IS NOT NULL;
CREATE INDEX idx_signup_email ON TrialSignup(player_email);
CREATE INDEX idx_signup_timestamp ON TrialSignup(signed_up_at DESC);
CREATE INDEX idx_signup_trial_status_rating ON TrialSignup(trial_session_id, status, rating);

-- ============================================================================
-- TrialComment Table
-- Comments/notes on specific signups for game manager discussion
-- ============================================================================

CREATE TABLE TrialComment (
    comment_id SERIAL PRIMARY KEY,
    signup_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    comment TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_comment_signup FOREIGN KEY (signup_id) REFERENCES TrialSignup(signup_id) ON DELETE CASCADE,
    CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES "User"(user_id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX idx_trial_comment_signup ON TrialComment(signup_id);
CREATE INDEX idx_trial_comment_created ON TrialComment(created_at DESC);
