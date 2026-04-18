-- 145_add_missing_indexes.sql
-- Strategic indexes for frequently JOINed columns identified in Phase 12 audit.
-- scrim_match.game_id: JOINed in scrims.js, public.js, users.js, stats.js (10+ queries)
-- scrim_match.status: Filtered as sm.status = 'completed' / sm.status NOT IN (...) in 21 occurrences
-- All statements use CONCURRENTLY IF NOT EXISTS — safe for production re-runs.
-- NOTE: CONCURRENTLY cannot run inside a transaction block.

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_scrim_match_game_id
  ON public.scrim_match(game_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_scrim_match_status
  ON public.scrim_match(status);
