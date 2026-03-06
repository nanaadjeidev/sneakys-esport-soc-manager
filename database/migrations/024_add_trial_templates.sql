-- Migration: Add Trial Templates System
-- Global trial templates that can be shared across universities
-- Date: 2026-01-30

-- ============================================================================
-- TrialTemplate Table
-- Stores reusable trial configurations that can be applied to new trials
-- ============================================================================

CREATE TABLE IF NOT EXISTS TrialTemplate (
    template_id SERIAL PRIMARY KEY,
    template_name VARCHAR(200) NOT NULL,
    template_description TEXT,
    game_id INTEGER NOT NULL,
    created_by INTEGER NOT NULL,

    -- Configuration (same format as TrialSession)
    custom_fields JSONB DEFAULT '[]',
    custom_role_config JSONB DEFAULT '{}',

    -- Character-role mappings (override global defaults)
    -- Format: { "role_name": [character_id, character_id, ...], ... }
    character_role_mappings JSONB,

    -- Extensible settings for future features
    -- Format: { "version": 1, ... }
    settings JSONB DEFAULT '{"version": 1}',

    -- Status & Stats
    is_active BOOLEAN DEFAULT TRUE,
    is_featured BOOLEAN DEFAULT FALSE,
    upvote_count INTEGER DEFAULT 0,
    usage_count INTEGER DEFAULT 0,

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_template_game FOREIGN KEY (game_id) REFERENCES Game(game_id) ON DELETE CASCADE,
    CONSTRAINT fk_template_creator FOREIGN KEY (created_by) REFERENCES "User"(user_id) ON DELETE RESTRICT,

    -- Constraints
    CONSTRAINT chk_template_name_length CHECK (LENGTH(template_name) >= 3 AND LENGTH(template_name) <= 200)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_template_game ON TrialTemplate(game_id);
CREATE INDEX IF NOT EXISTS idx_template_creator ON TrialTemplate(created_by);
CREATE INDEX IF NOT EXISTS idx_template_active ON TrialTemplate(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_template_featured ON TrialTemplate(is_featured) WHERE is_featured = TRUE;
CREATE INDEX IF NOT EXISTS idx_template_upvotes ON TrialTemplate(upvote_count DESC);
CREATE INDEX IF NOT EXISTS idx_template_usage ON TrialTemplate(usage_count DESC);
CREATE INDEX IF NOT EXISTS idx_template_created ON TrialTemplate(created_at DESC);

-- ============================================================================
-- TemplateUpvote Table
-- Tracks user upvotes (one per user per template)
-- ============================================================================

CREATE TABLE IF NOT EXISTS TemplateUpvote (
    upvote_id SERIAL PRIMARY KEY,
    template_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_upvote_template FOREIGN KEY (template_id) REFERENCES TrialTemplate(template_id) ON DELETE CASCADE,
    CONSTRAINT fk_upvote_user FOREIGN KEY (user_id) REFERENCES "User"(user_id) ON DELETE CASCADE,

    -- Ensure one upvote per user per template
    CONSTRAINT uq_upvote_user_template UNIQUE(template_id, user_id)
);

-- Index for checking user's upvotes
CREATE INDEX IF NOT EXISTS idx_upvote_user ON TemplateUpvote(user_id);

-- ============================================================================
-- TemplateReport Table
-- For users to report inappropriate templates
-- ============================================================================

CREATE TABLE IF NOT EXISTS TemplateReport (
    report_id SERIAL PRIMARY KEY,
    template_id INTEGER NOT NULL,
    reported_by INTEGER NOT NULL,
    reason VARCHAR(50) NOT NULL,  -- 'offensive', 'spam', 'misleading', 'other'
    description TEXT,
    status VARCHAR(20) DEFAULT 'pending',  -- 'pending', 'reviewed', 'actioned', 'dismissed'
    reviewed_by INTEGER,
    reviewed_at TIMESTAMP,
    admin_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_report_template FOREIGN KEY (template_id) REFERENCES TrialTemplate(template_id) ON DELETE CASCADE,
    CONSTRAINT fk_report_user FOREIGN KEY (reported_by) REFERENCES "User"(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_report_reviewer FOREIGN KEY (reviewed_by) REFERENCES "User"(user_id) ON DELETE SET NULL,

    -- Constraints
    CONSTRAINT chk_report_reason CHECK (reason IN ('offensive', 'spam', 'misleading', 'other')),
    CONSTRAINT chk_report_status CHECK (status IN ('pending', 'reviewed', 'actioned', 'dismissed')),

    -- One report per user per template
    CONSTRAINT uq_report_user_template UNIQUE(template_id, reported_by)
);

-- Indexes for admin moderation
CREATE INDEX IF NOT EXISTS idx_report_status ON TemplateReport(status) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_report_template ON TemplateReport(template_id);
CREATE INDEX IF NOT EXISTS idx_report_created ON TemplateReport(created_at DESC);

-- ============================================================================
-- GameCharacterRole Table
-- Global character-role mappings (defaults for each game)
-- ============================================================================

CREATE TABLE IF NOT EXISTS GameCharacterRole (
    mapping_id SERIAL PRIMARY KEY,
    game_id INTEGER NOT NULL,
    character_id INTEGER NOT NULL,
    role_name VARCHAR(100) NOT NULL,
    is_primary BOOLEAN DEFAULT FALSE,  -- Primary role for this character
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Keys
    CONSTRAINT fk_charrole_game FOREIGN KEY (game_id) REFERENCES Game(game_id) ON DELETE CASCADE,
    CONSTRAINT fk_charrole_character FOREIGN KEY (character_id) REFERENCES GameCharacter(character_id) ON DELETE CASCADE,

    -- Same character can have multiple roles, but unique per game+character+role
    CONSTRAINT uq_character_role_per_game UNIQUE(game_id, character_id, role_name)
);

-- Indexes for lookups
CREATE INDEX IF NOT EXISTS idx_charrole_game ON GameCharacterRole(game_id);
CREATE INDEX IF NOT EXISTS idx_charrole_character ON GameCharacterRole(character_id);
CREATE INDEX IF NOT EXISTS idx_charrole_role ON GameCharacterRole(game_id, role_name);
CREATE INDEX IF NOT EXISTS idx_charrole_primary ON GameCharacterRole(game_id, is_primary) WHERE is_primary = TRUE;

-- ============================================================================
-- Add template_id to TrialSession
-- Tracks which template was used to create a trial
-- ============================================================================

ALTER TABLE TrialSession ADD COLUMN IF NOT EXISTS template_id INTEGER;
DO $$ BEGIN
  ALTER TABLE TrialSession ADD CONSTRAINT fk_trial_template
    FOREIGN KEY (template_id) REFERENCES TrialTemplate(template_id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_trial_template ON TrialSession(template_id) WHERE template_id IS NOT NULL;

-- ============================================================================
-- Triggers for automatic counter updates
-- ============================================================================

-- Trigger to update upvote_count when upvotes change
CREATE OR REPLACE FUNCTION update_template_upvote_count()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE TrialTemplate SET upvote_count = upvote_count + 1 WHERE template_id = NEW.template_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE TrialTemplate SET upvote_count = upvote_count - 1 WHERE template_id = OLD.template_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_template_upvote_count ON TemplateUpvote;
CREATE TRIGGER trg_update_template_upvote_count
    AFTER INSERT OR DELETE ON TemplateUpvote
    FOR EACH ROW
    EXECUTE FUNCTION update_template_upvote_count();

-- Trigger to update usage_count when a trial uses a template
CREATE OR REPLACE FUNCTION update_template_usage_count()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.template_id IS NOT NULL AND (OLD IS NULL OR OLD.template_id IS DISTINCT FROM NEW.template_id) THEN
        UPDATE TrialTemplate SET usage_count = usage_count + 1 WHERE template_id = NEW.template_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_template_usage_count ON TrialSession;
CREATE TRIGGER trg_update_template_usage_count
    AFTER INSERT OR UPDATE OF template_id ON TrialSession
    FOR EACH ROW
    EXECUTE FUNCTION update_template_usage_count();

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_template_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_template_timestamp ON TrialTemplate;
CREATE TRIGGER trg_update_template_timestamp
    BEFORE UPDATE ON TrialTemplate
    FOR EACH ROW
    EXECUTE FUNCTION update_template_timestamp();

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE TrialTemplate IS 'Reusable trial configurations shared across universities';
COMMENT ON COLUMN TrialTemplate.custom_fields IS 'JSON array of custom form fields for trial signup';
COMMENT ON COLUMN TrialTemplate.custom_role_config IS 'JSON object defining team roles and quantities';
COMMENT ON COLUMN TrialTemplate.character_role_mappings IS 'JSON object mapping role names to character IDs';
COMMENT ON COLUMN TrialTemplate.settings IS 'Extensible JSON for future features';

COMMENT ON TABLE TemplateUpvote IS 'User upvotes for templates (one per user per template)';
COMMENT ON TABLE TemplateReport IS 'User reports of inappropriate templates';
COMMENT ON TABLE GameCharacterRole IS 'Global character-to-role mappings for each game';
