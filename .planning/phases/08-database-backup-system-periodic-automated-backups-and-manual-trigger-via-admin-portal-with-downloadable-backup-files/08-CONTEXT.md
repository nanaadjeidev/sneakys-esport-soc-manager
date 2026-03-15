# Phase 9: Database Backup System - Context

**Gathered:** 2026-03-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Implement a database backup system with: periodic automated backups via node-cron, a manual trigger via the admin portal, a backup management UI (list, download, delete), and downloadable .sql.gz backup files. Restore functionality is explicitly out of scope — admins restore manually using psql after downloading. No new user-facing features.

</domain>

<decisions>
## Implementation Decisions

### Backup method
- Use `pg_dump` via `child_process.spawn` — full fidelity (schema, data, sequences, functions, constraints)
- Output format: compressed SQL (`.sql.gz`) — plain SQL piped through gzip
- Filenames are timestamp-based with origin prefix: `auto_2026-03-15T03-00-00.sql.gz` vs `manual_2026-03-15T14-22-00.sql.gz`
- `DATABASE_URL` env var (already required by app) is passed to pg_dump — no new env var needed

### File storage
- Local filesystem at `server/backups/` — simple, no extra dependencies, follows existing diskStorage pattern
- Directory must be git-ignored
- Metadata tracked in a `backup_file` DB table (not filesystem-only) to support status tracking and UI queries

### backup_file table schema (extended fields)
- `id`, `filename`, `file_path`, `file_size_bytes`
- `type`: `'auto' | 'manual'`
- `status`: `'in_progress' | 'completed' | 'failed'`
- `error_message` (nullable)
- `created_at`, `completed_at` (nullable)
- `triggered_by_user_id` (FK → User, nullable — null for automated backups)
- `pg_dump_version`, `database_name`

### Schedule & retention
- Automated backups run daily at 3am — same cron slot as the existing server log pruning job in `setupCron(pool)` in `server/app.js`
- Retention: last 14 days of automated backups auto-pruned (pruning runs in same cron job after new backup completes)
- Manual backups kept indefinitely — no auto-pruning; admin must delete manually via the UI

### Admin UI
- New 'Backups' sidebar item in `AdminDashboard` alongside Server Logs, Overview, etc.
- Backup panel shows: table of backups (filename, size, type, status, created_at), a 'Run Backup Now' button, download button per row, delete button per row
- Failed backups shown in the list with a red/error badge and no download button (status=failed surfaced visually)
- Follows `ServerLogs.tsx` component pattern exactly

### Trigger UX (async with polling)
- 'Run Backup Now' button triggers backup asynchronously — HTTP request returns immediately with the new backup row (status=in_progress)
- UI polls `GET /api/admin/backups` every 3–5 seconds until the in-progress row transitions to completed or failed
- No WebSocket — polling is consistent with admin panel patterns (no Socket.IO in admin routes)

### Download security
- `GET /api/admin/backups/:id/download` streams the `.sql.gz` file through Express with `requirePlatformAdmin` check
- `Content-Disposition: attachment` header triggers browser download
- File is never exposed via a public static URL

### Access control
- All backup endpoints: `requirePlatformAdmin` only — consistent with all other admin routes
- Rationale: backups contain all universities' data; committee presidents are not granted access

### Disk space awareness
- Warning badge shown in the backup panel if available disk space drops below a threshold (e.g. 500MB)
- Backup still runs — low disk space does not block automated or manual jobs
- Check performed server-side and surfaced via a `GET /api/admin/backups/disk-status` endpoint (or included in the backup list response)

### Failure notifications
- If an automated backup fails, email all platform admin users
- Uses existing email infrastructure (`sendEmailIfPreferred` or direct send to admin accounts)
- Manual backup failures: shown in UI immediately (status=failed) — no separate email needed since admin triggered it and is watching

### Backup verification
- After pg_dump completes (exit code 0), perform basic integrity check:
  1. File size > 0
  2. `gunzip --test` integrity check on the output file
- If either check fails: mark status=failed, record error_message, do not serve for download

### Audit logging
- Manual backup trigger: recorded via `createAuditLog` middleware (already used in admin routes)
- File downloads: recorded via `createAuditLog`
- Automated backup runs: Winston structured logging only (no `req` object available in cron context)

### Restore
- Out of scope for this phase — download + manual restore with psql is the intended approach
- A restore button/feature is a separate, higher-risk capability that warrants its own phase

### Trial conflict
- Automated backups run regardless of active trial sessions
- pg_dump uses PostgreSQL MVCC — consistent snapshot without blocking active writes
- 3am low-traffic window makes conflict extremely unlikely

### Claude's Discretion
- Exact disk space threshold for the low-space warning (500MB suggested)
- Exact polling interval (3–5 seconds)
- Whether disk status is a separate endpoint or included in the backup list response metadata
- Error message wording for failure notification emails
- Exact AdminDashboard sidebar order position for 'Backups'

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/app.js:219 setupCron(pool)`: Add automated backup job here alongside existing `cron.schedule('0 3 * * *', ...)` log pruning
- `server/routes/admin.js`: All backup endpoints go here — `requirePlatformAdmin`, Zod validation, `createAuditLog` patterns already established
- `server/utils/logger.js`: Winston logger for cron job events (no `req` in cron context — use `logger.info/error` directly without `ctx(req)`)
- `server/utils/email.js`: Email infrastructure for failure notifications — use existing `sendEmailIfPreferred` or build a new builder function
- `client/src/components/admin/ServerLogs.tsx`: UI template to follow — table with filter/pagination, row actions, delete confirmation, error states
- `client/src/middleware/adminAuth.js:createAuditLog`: Available for manual trigger and download audit entries

### Established Patterns
- Zod schemas at top of route file (Phase 2 pattern), `validate(schema)` middleware from `server/middleware/validate.js`
- Admin routes: `requirePlatformAdmin` on all endpoints
- Cron jobs: `node-cron` already installed, `setupCron(pool)` in `server/app.js` is the integration point
- File uploads: `multer.diskStorage` pattern in admin.js — backup download streams in reverse (res.download / pipe)
- Migration numbering: next available is 083+ (post Phase 2 renumbering)

### Integration Points
- `server/app.js:setupCron(pool)`: Backup cron job added here
- `server/routes/admin.js`: New endpoints — `GET /backups`, `POST /backups/trigger`, `GET /backups/:id/download`, `DELETE /backups/:id`, `GET /backups/disk-status`
- `client/src/components/admin/AdminDashboard.tsx`: New 'Backups' sidebar nav item
- `server/backups/`: New directory (git-ignored) for backup files
- `database/migrations/`: New migration for `backup_file` table

</code_context>

<specifics>
## Specific Ideas

- Backup filename format: `{type}_{ISO-timestamp}.sql.gz` — e.g. `auto_2026-03-15T03-00-00.sql.gz`
- Polling: UI polls every 3–5 seconds after triggering backup; stops when status changes from `in_progress`
- Failed rows: displayed with red badge and disabled download button — admin can delete failed rows
- pg_dump integrity: `gunzip --test filename.sql.gz` exit code 0 = valid archive

</specifics>

<deferred>
## Deferred Ideas

- Restore button in admin panel — download + manual psql restore is intentional for this phase; restore UI is its own future phase
- Cloud/S3 backup mirroring — local filesystem only for now; S3 is a future enhancement if multi-server deployment happens
- Per-university filtered exports for committee presidents — requires filtered pg_dump which is complex; out of scope

</deferred>

---

*Phase: 09-database-backup-system-periodic-automated-backups-and-manual-trigger-via-admin-portal-with-downloadable-backup-files*
*Context gathered: 2026-03-15*
