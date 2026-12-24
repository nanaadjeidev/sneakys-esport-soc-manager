-- Migration: Add Trials Sign-Up and Management System

CREATE TABLE IF NOT EXISTS TrialSession (
    trial_session_id SERIAL PRIMARY KEY,
    uni_id INTEGER NOT NULL,
    game_id INTEGER NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'open',
    max_signups INTEGER,
    signup_deadline TIMESTAMP,
    created_by INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP,
    closed_at TIMESTAMP,
    CONSTRAINT fk_trial_uni FOREIGN KEY (uni_id) REFERENCES University(uni_id) ON DELETE CASCADE,
    CONSTRAINT fk_trial_game FOREIGN KEY (game_id) REFERENCES Game(game_id) ON DELETE CASCADE,
    CONSTRAINT fk_trial_creator FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE SET NULL,
    CONSTRAINT chk_trial_status CHECK (status IN ('open', 'in_progress', 'closed')),
    CONSTRAINT chk_trial_dates CHECK (
        (started_at IS NULL OR started_at >= created_at) AND
        (closed_at IS NULL OR closed_at >= created_at)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_trial_per_game
ON TrialSession(uni_id, game_id)
WHERE status != 'closed';

CREATE INDEX IF NOT EXISTS idx_trial_uni_game ON TrialSession(uni_id, game_id);
CREATE INDEX IF NOT EXISTS idx_trial_status ON TrialSession(status);
CREATE INDEX IF NOT EXISTS idx_trial_created_at ON TrialSession(created_at DESC);

CREATE TABLE IF NOT EXISTS TrialSignup (
    signup_id SERIAL PRIMARY KEY,
    trial_session_id INTEGER NOT NULL,
    player_name VARCHAR(100) NOT NULL,
    player_email VARCHAR(255) NOT NULL,
    user_id INTEGER,
    in_game_name VARCHAR(100),
    current_rank VARCHAR(100),
    peak_rank VARCHAR(100),
    roles_positions TEXT,
    main_characters TEXT,
    previous_experience TEXT,
    team_experience TEXT,
    availability TEXT,
    preferred_contact VARCHAR(50),
    discord_username VARCHAR(100),
    additional_notes TEXT,
    rating INTEGER,
    evaluator_notes TEXT,
    evaluated_by INTEGER,
    evaluated_at TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    signed_up_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_signup_trial FOREIGN KEY (trial_session_id) REFERENCES TrialSession(trial_session_id) ON DELETE CASCADE,
    CONSTRAINT fk_signup_user FOREIGN KEY (user_id) REFERENCES "User"(user_id) ON DELETE SET NULL,
    CONSTRAINT fk_signup_evaluator FOREIGN KEY (evaluated_by) REFERENCES "User"(user_id) ON DELETE SET NULL,
    CONSTRAINT chk_signup_status CHECK (status IN ('pending', 'accepted', 'rejected', 'waitlist')),
    CONSTRAINT chk_signup_rating CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    CONSTRAINT chk_signup_email CHECK (player_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    CONSTRAINT uq_signup_email_per_trial UNIQUE(trial_session_id, player_email)
);

CREATE INDEX IF NOT EXISTS idx_signup_trial ON TrialSignup(trial_session_id);
CREATE INDEX IF NOT EXISTS idx_signup_user ON TrialSignup(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_signup_status ON TrialSignup(status);
CREATE INDEX IF NOT EXISTS idx_signup_rating ON TrialSignup(rating) WHERE rating IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_signup_email ON TrialSignup(player_email);
CREATE INDEX IF NOT EXISTS idx_signup_timestamp ON TrialSignup(signed_up_at DESC);
CREATE INDEX IF NOT EXISTS idx_signup_trial_status_rating ON TrialSignup(trial_session_id, status, rating);

CREATE TABLE IF NOT EXISTS TrialComment (
    comment_id SERIAL PRIMARY KEY,
    signup_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    comment TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_comment_signup FOREIGN KEY (signup_id) REFERENCES TrialSignup(signup_id) ON DELETE CASCADE,
    CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES "User"(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_trial_comment_signup ON TrialComment(signup_id);
CREATE INDEX IF NOT EXISTS idx_trial_comment_created ON TrialComment(created_at DESC);
