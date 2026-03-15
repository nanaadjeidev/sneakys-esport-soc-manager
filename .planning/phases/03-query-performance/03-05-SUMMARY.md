# Plan 03-05 Summary - Hot-Path SELECT * Elimination

Replaced SELECT * with explicit column lists on identified hot paths (PERF-05).

## Key Changes
- Optimized queries in `public.js`, `auth.js`, and `scrims.js`.

## Verification Results
- All existing tests remain green.
