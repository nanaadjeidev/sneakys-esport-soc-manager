-- 106: Allow re-reporting once a previous report is resolved or dismissed.
-- Replace the blanket unique constraint with a partial unique index
-- that only blocks duplicates while the report is still active.
ALTER TABLE platform_report DROP CONSTRAINT IF EXISTS uq_platform_report_unique;

CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_report_active
  ON platform_report (report_type, target_id, reported_by)
  WHERE status IN ('open', 'reviewing');
