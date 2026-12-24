-- Migration: Add validation to ensure characters match the trial's game
-- Purpose: Prevent cross-game character assignments (e.g., Valorant agents in Splatoon trials)

-- Create a function to validate character IDs match the trial's game
CREATE OR REPLACE FUNCTION validate_trial_character_ids()
RETURNS TRIGGER AS $$
DECLARE
    trial_game_id INTEGER;
    invalid_chars INTEGER;
BEGIN
    -- Get the game_id for this trial
    SELECT game_id INTO trial_game_id
    FROM TrialSession
    WHERE trial_session_id = NEW.trial_session_id;

    -- If custom_responses contains main_characters, validate them
    IF NEW.custom_responses ? 'main_characters' THEN
        -- Check if any character IDs don't belong to the trial's game
        SELECT COUNT(*) INTO invalid_chars
        FROM jsonb_array_elements_text(
            NEW.custom_responses->'main_characters'->'character_ids'
        ) AS char_id
        WHERE NOT EXISTS (
            SELECT 1 FROM GameCharacter
            WHERE character_id = char_id::INTEGER
            AND game_id = trial_game_id
        );

        IF invalid_chars > 0 THEN
            RAISE EXCEPTION 'Invalid character IDs: Characters must belong to the game % (found % invalid)',
                trial_game_id, invalid_chars;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to run validation before insert or update
DROP TRIGGER IF EXISTS trg_validate_trial_characters ON TrialSignup;
CREATE TRIGGER trg_validate_trial_characters
    BEFORE INSERT OR UPDATE ON TrialSignup
    FOR EACH ROW
    EXECUTE FUNCTION validate_trial_character_ids();

COMMENT ON FUNCTION validate_trial_character_ids() IS
    'Validates that character IDs in trial signups belong to the correct game';
COMMENT ON TRIGGER trg_validate_trial_characters ON TrialSignup IS
    'Ensures character selections match the trial game before insert/update';
