-- Migration 108: Committee year cohorts + per-member custom descriptions
--
-- Adds committee_year table to group committee members by academic year (e.g. "25/26").
-- Adds year_id FK on usercommitteerole to link each assignment to a cohort.
-- Adds custom_description on usercommitteerole for per-member card text on the public page.

-- Committee year cohorts
CREATE TABLE IF NOT EXISTS committee_year (
    year_id     SERIAL PRIMARY KEY,
    uni_id      INTEGER NOT NULL REFERENCES University(uni_id) ON DELETE CASCADE,
    year_label  TEXT NOT NULL,
    is_current  BOOLEAN NOT NULL DEFAULT FALSE,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at    TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_committee_year_label UNIQUE (uni_id, year_label)
);

-- Enforce at most one current year per university
CREATE UNIQUE INDEX IF NOT EXISTS uq_committee_year_current
    ON committee_year(uni_id)
    WHERE is_current = TRUE;

-- Link each committee role assignment to a year cohort (nullable for backwards compat)
ALTER TABLE usercommitteerole
    ADD COLUMN IF NOT EXISTS year_id INTEGER REFERENCES committee_year(year_id);

-- Custom description shown on public committee card
ALTER TABLE usercommitteerole
    ADD COLUMN IF NOT EXISTS custom_description TEXT;
