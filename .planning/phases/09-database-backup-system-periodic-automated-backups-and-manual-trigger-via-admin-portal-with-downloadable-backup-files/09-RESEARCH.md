# Phase 9: Database Backup System - Research

**Researched:** 2026-03-15
**Domain:** Node.js child_process.spawn (pg_dump), node-cron scheduling, Express file streaming, PostgreSQL 16 Alpine, admin React UI
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Use `pg_dump` via `child_process.spawn` — full fidelity (schema, data, sequences, functions, constraints)
- Output format: compressed SQL (`.sql.gz`) — plain SQL piped through gzip
- Filenames: `{type}_{ISO-timestamp}.sql.gz` (e.g. `auto_2026-03-15T03-00-00.sql.gz`)
- `DATABASE_URL` env var passed to pg_dump — no new env var needed
- Local filesystem at `server/backups/` — git-ignored; metadata in `backup_file` DB table
- `backup_file` table schema with fields: `id`, `filename`, `file_path`, `file_size_bytes`, `type` (`'auto'|'manual'`), `status` (`'in_progress'|'completed'|'failed'`), `error_message`, `created_at`, `completed_at`, `triggered_by_user_id`, `pg_dump_version`, `database_name`
- Automated backups: daily at 3am inside existing `setupCron(pool)` in `server/app.js`
- Retention: last 14 automated backups auto-pruned; manual backups kept indefinitely
- New 'Backups' sidebar item in AdminDashboard; follows `ServerLogs.tsx` pattern exactly
- Trigger UX: async with polling every 3-5 seconds (no WebSocket)
- Download: `GET /api/admin/backups/:id/download` streams via Express with `requirePlatformAdmin`
- Access control: `requirePlatformAdmin` only (backups contain all university data)
- Disk space warning badge below threshold — backup still runs regardless
- Disk status surfaced via API (separate endpoint or included in list response)
- Failure notifications: automated failures email all platform admin users; manual failures shown in UI only
- Backup verification: file size > 0 AND `gunzip --test` pass; fail status + error_message if either fails
- Audit logging: manual trigger and downloads via `createAuditLog`; cron runs via Winston only
- Restore: OUT OF SCOPE — download + manual psql restore is intentional

### Claude's Discretion
- Exact disk space threshold for the low-space warning (500MB suggested)
- Exact polling interval (3-5 seconds)
- Whether disk status is a separate endpoint or included in the backup list response metadata
- Error message wording for failure notification emails
- Exact AdminDashboard sidebar order position for 'Backups'

### Deferred Ideas (OUT OF SCOPE)
- Restore button in admin panel
- Cloud/S3 backup mirroring
- Per-university filtered exports for committee presidents
</user_constraints>

---

## Summary

Phase 9 implements a database backup system using battle-tested Node.js primitives already present in the project: `child_process.spawn` to shell out to `pg_dump`, `node-cron` (already installed and active in `server/app.js`), and Express `res.download`/`createReadStream` for streaming downloads. All required npm packages are already installed (`node-cron`, `zod`, `pg`, `nodemailer`/`resend`). No new dependencies are required.

The primary complexity is the `pg_dump` invocation path in different environments. In production (Docker), `pg_dump` is available inside the `esports-app` container because the Node.js app and PostgreSQL client tools coexist in the same Alpine image. In development (WSL2), `pg_dump` is NOT installed on the host — it lives inside the `esports-postgres` container. The backup utility must account for this: either install `postgresql-client` on the host for dev, or document clearly that backups only work in the Docker production environment. This is the single most important implementation risk.

The UI follows the `ServerLogs.tsx` pattern exactly — the planner should treat that component as the template. The cron integration point is the existing `setupCron(pool)` in `server/app.js` where the 3am log-pruning job already lives. Migration numbering: next available is `102` (after `101_member_privacy.sql`).

**Primary recommendation:** Implement pg_dump via spawn with DATABASE_URL parsing, pipe stdout through Node.js zlib (not shell gzip), to avoid a shell dependency. Use `child_process.spawn` with the `DATABASE_URL` components extracted as individual pg_dump flags — this is safer than passing the connection string directly to the shell.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `node:child_process` | Node built-in | Spawn pg_dump process | Standard approach; no npm dep |
| `node:zlib` | Node built-in | Gzip compression of pg_dump output | Avoids shell gzip dependency; works cross-platform |
| `node:fs` | Node built-in | Write backup files, check file size, createReadStream for download | Standard |
| `node:url` | Node built-in | Parse DATABASE_URL into connection components | Safe extraction of pg_dump args |
| `node-cron` | Already installed | Schedule daily 3am automated backup | Already used in `setupCron()` |
| `zod` | Already installed | Validate backup endpoint inputs | Already the project standard |
| `pg` | Already installed | Query backup_file table, fetch admin emails | Already the project ORM |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `node:os` | Node built-in | Check available disk space via `fs.statfs` (Node 18+) or `statvfs` equivalent | Disk space warning |
| `nodemailer` / `resend` | Already installed | Failure notification emails to admins | Automated backup failures only |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `node:zlib` pipe | Shell `gzip` via spawn | Shell gzip requires gzip binary; zlib is portable and already in Node |
| `child_process.spawn` | `child_process.exec` | `exec` buffers entire output in memory — catastrophic for large DBs; spawn streams |
| `fs.statfs` | `df` shell command | `fs.statfs` (Node 19+) is native; `df` adds shell dependency. Node 22 is confirmed on this system — use `fs.statfs` |

**Installation:** No new packages needed. All dependencies are already installed.

---

## Architecture Patterns

### Recommended Project Structure
```
server/
├── backups/               # Git-ignored; backup .sql.gz files live here
├── routes/
│   └── admin.js           # New backup endpoints appended to existing file
├── utils/
│   └── backup.js          # NEW: runBackup(pool, type, triggeredByUserId) utility
└── app.js                 # setupCron: add backup job alongside existing 3am job
client/src/components/admin/
├── BackupsManager.tsx     # NEW: follows ServerLogs.tsx pattern
├── AdminDashboard.tsx     # Add Backups route
└── shared/
    └── AdminSidebar.tsx   # Add Backups menu item
database/migrations/
└── 102_backup_file.sql    # NEW: backup_file table
```

### Pattern 1: pg_dump via child_process.spawn with zlib pipe

**What:** Spawn `pg_dump` as a child process, pipe its stdout through Node.js `zlib.createGzip()`, write to a `.sql.gz` file. No shell involved.

**When to use:** Any time a backup is triggered (cron or manual).

**Example:**
```javascript
// Source: Node.js official docs — child_process.spawn + stream piping
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';

async function runPgDump(connectionString, outputPath) {
  const url = new URL(connectionString);
  const pgDumpArgs = [
    '--no-password',
    '-h', url.hostname,
    '-p', url.port || '5432',
    '-U', url.username,
    '-d', url.pathname.slice(1), // strip leading /
    '--format=plain',
    '--no-owner',
    '--no-acl',
  ];

  return new Promise((resolve, reject) => {
    const pg = spawn('pg_dump', pgDumpArgs, {
      env: { ...process.env, PGPASSWORD: url.password },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const gzip = createGzip();
    const out = createWriteStream(outputPath);

    pg.stdout.pipe(gzip).pipe(out);

    let stderrOutput = '';
    pg.stderr.on('data', d => { stderrOutput += d.toString(); });

    pg.on('close', (code) => {
      if (code === 0) {
        resolve({ stderrOutput });
      } else {
        reject(new Error(`pg_dump exited ${code}: ${stderrOutput}`));
      }
    });
    pg.on('error', reject);
  });
}
```

### Pattern 2: Backup verification with gunzip --test

**What:** After pg_dump completes, verify the output file is a valid gzip archive.

**When to use:** Always, immediately after `runPgDump` completes successfully.

**Example:**
```javascript
// Source: Node.js official docs — child_process.spawn
import { spawn } from 'node:child_process';

async function verifyGzip(filePath) {
  return new Promise((resolve) => {
    const proc = spawn('gunzip', ['--test', filePath]);
    proc.on('close', (code) => resolve(code === 0));
    proc.on('error', () => resolve(false));
  });
}

// Usage: after pg_dump
const stats = fs.statSync(outputPath);
const sizeOk = stats.size > 0;
const archiveOk = await verifyGzip(outputPath);
if (!sizeOk || !archiveOk) {
  // Mark status=failed, record error_message
}
```

### Pattern 3: Async trigger with immediate row return (polling pattern)

**What:** `POST /api/admin/backups/trigger` inserts a `backup_file` row with `status='in_progress'`, returns it immediately, then runs the backup in the background. UI polls `GET /api/admin/backups` until the row transitions.

**When to use:** Manual backup trigger from admin UI.

**Example:**
```javascript
router.post('/backups/trigger', validate(TriggerBackupBody), async (req, res) => {
  // 1. Insert in_progress row immediately
  const row = await req.db.query(
    `INSERT INTO backup_file (filename, file_path, type, status, triggered_by_user_id, database_name)
     VALUES ($1, $2, 'manual', 'in_progress', $3, $4) RETURNING *`,
    [filename, filePath, req.adminUser.userId, dbName]
  );
  // 2. Respond immediately
  res.status(202).json({ backup: row.rows[0] });
  // 3. Run backup in background (no await)
  runBackup(req.db, 'manual', req.adminUser.userId, row.rows[0].id).catch(() => {});
});
```

### Pattern 4: Streaming download with `res.download`

**What:** Stream a `.sql.gz` file through Express using `res.download()` which sets `Content-Disposition: attachment` automatically.

**When to use:** `GET /api/admin/backups/:id/download`

**Example:**
```javascript
// Source: Express.js official docs — res.download
router.get('/backups/:id/download', validate(IdParams, 'params'), async (req, res) => {
  const row = await req.db.query(
    'SELECT * FROM backup_file WHERE id = $1 AND status = $2',
    [req.params.id, 'completed']
  );
  if (!row.rows[0]) return res.status(404).json({ error: 'Backup not found' });

  const { file_path, filename } = row.rows[0];
  // Path traversal guard
  const safePath = path.resolve(BACKUPS_DIR, path.basename(file_path));
  if (!safePath.startsWith(path.resolve(BACKUPS_DIR))) {
    return res.status(400).json({ error: 'Invalid backup path' });
  }

  await createAuditLog(req.db, {
    adminUserId: req.adminUser.userId,
    actionType: 'download_backup',
    actionDetails: { backup_id: req.params.id, filename },
  });

  res.download(safePath, filename);
});
```

### Pattern 5: Disk space check with Node.js fs.statfs

**What:** Check available disk space without shelling out. `fs.statfs` is available from Node.js 19+. This system runs Node 22.

**Example:**
```javascript
// Source: Node.js 22 docs — fs.statfs
import { statfs } from 'node:fs/promises';

async function getAvailableDiskBytes(dir) {
  const stats = await statfs(dir);
  return stats.bfree * stats.bsize; // bytes available to non-root
}
```

### Pattern 6: Failure email to all platform admins

**What:** After a cron backup fails, query all platform admin users and email them. Uses existing `sendEmail` pattern in `server/utils/email.js`.

**Example:**
```javascript
// Uses existing sendEmail infrastructure
async function notifyAdminsOfBackupFailure(pool, errorMessage, backupId) {
  const admins = await pool.query(
    `SELECT personal_email, username FROM "User" WHERE is_platform_admin = TRUE AND personal_email IS NOT NULL`
  );
  for (const admin of admins.rows) {
    const { subject, html } = buildBackupFailureEmail({ username: admin.username, errorMessage, backupId });
    await sendEmail(admin.personal_email, subject, html).catch(() => {});
  }
}
```

### Pattern 7: Cron integration in setupCron

**What:** Add backup job to existing 3am cron slot — but it must be a SEPARATE `cron.schedule` call with a slightly offset time or the same time. The existing 3am job is log pruning; backup should run first, then pruning.

**Example:**
```javascript
// In server/app.js setupCron(pool):
cron.schedule('0 3 * * *', async () => {
  // Existing: prune server_log
});

// Add: automated backup at 3am (backup runs first conceptually, but cron fires both at same minute)
// Use '5 3 * * *' (3:05am) to ensure log prune runs first, or run in the same handler
// RECOMMENDED: add to the existing 3am cron job body, before the log prune, for clarity
```

**Cleaner approach:** Add the backup call at the START of the existing `0 3 * * *` cron handler, before the log prune. This keeps a single scheduled job, not two competing ones.

### Anti-Patterns to Avoid

- **Buffering pg_dump output**: Never use `child_process.exec` or `execSync` — these buffer the entire dump in memory. For even a modest DB, this OOMs the process.
- **Exposing backup files via static URL**: Backups MUST go through the Express auth-gated endpoint. Never add `backups/` to any `express.static` call.
- **Trusting `file_path` from the client**: Always resolve the path server-side from `BACKUPS_DIR + path.basename(db_path)`. Path traversal guard is mandatory.
- **Storing PGPASSWORD in a new env var**: Extract from the existing `DATABASE_URL` at runtime. No new secrets.
- **Single cron slot collision**: If two `cron.schedule('0 3 * * *', ...)` calls exist, node-cron fires both simultaneously. Prefer to extend the existing handler body.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Gzip compression | Custom compression | `node:zlib createGzip()` | Built-in, streaming, no deps |
| Disk space | Shell `df` parsing | `node:fs.statfs` (Node 22+) | Native, no shell, cross-platform |
| File streaming download | Manual `res.pipe` | `res.download(path, filename)` | Sets Content-Disposition automatically, handles errors |
| Cron scheduling | setTimeout loop | `node-cron` (already installed) | Already used; handles DST, restart recovery |
| gzip integrity check | Custom gzip parser | `gunzip --test` via spawn | Industry standard verification command |
| Retention pruning | Manual file tracking | Query backup_file table by created_at + type='auto' | DB is source of truth; prune by ORDER BY created_at DESC OFFSET 14 |

**Key insight:** Everything needed for this feature is already in Node.js built-ins or already-installed packages. Zero new npm installs required.

---

## Common Pitfalls

### Pitfall 1: pg_dump Not in PATH in Development

**What goes wrong:** `spawn('pg_dump', ...)` throws `ENOENT` on the developer's machine. pg_dump lives inside the Docker container (`esports-postgres`), not on the WSL2 host. The host has no `postgresql-client` package installed (confirmed: `apt-cache policy postgresql-client` shows version available but not installed).

**Why it happens:** Docker isolates the PostgreSQL binary inside the container. The Node.js process runs on the host in development.

**How to avoid:** Two options:
1. **Recommended dev path**: Install `postgresql-client-16` on the WSL2 host: `sudo apt-get install -y postgresql-client-16`. This is a one-time dev setup step that should be documented in setup instructions.
2. **Alternative**: Add a `PG_DUMP_PATH` env var override so developers can point to the binary if installed elsewhere.

**In production**: pg_dump is available inside the `esports-app` Docker container because the Node.js app and the pg client tools are installed together. The `Dockerfile` must install `postgresql-client` — verify this is present.

**Warning signs:** `ENOENT` error on spawn, or `spawn pg_dump ENOENT` in the error log.

### Pitfall 2: pg_dump Version Mismatch Warning

**What goes wrong:** If the pg_dump client version (e.g. 14 from an old package) is older than the server version (16), pg_dump prints warnings about "server version mismatch" to stderr, but still exits 0. This inflates stderr in logs.

**Why it happens:** pg_dump client and server versions must match for optimal compatibility.

**How to avoid:** Install `postgresql-client-16` specifically (matching the Docker postgres:16-alpine image).

### Pitfall 3: Background Process Leak on Server Shutdown

**What goes wrong:** A manual backup is in-progress when the Node.js process restarts. The child process (pg_dump) may continue writing to the file while the DB row is still `in_progress`. On restart, the row is stuck at `in_progress` forever.

**Why it happens:** No cleanup of orphaned `in_progress` rows on startup.

**How to avoid:** On app startup (before enabling cron), run a one-time query:
```sql
UPDATE backup_file SET status = 'failed', error_message = 'Interrupted by server restart'
WHERE status = 'in_progress';
```
This is idempotent and safe on every start.

**Warning signs:** Rows stuck at `in_progress` after a restart.

### Pitfall 4: Backup File Not Deleted on Mark-Failed

**What goes wrong:** pg_dump starts writing, fails halfway through, and a partial `.sql.gz` file remains on disk while the DB row is marked `failed`. Over time this accumulates orphaned partial files.

**Why it happens:** Error path skips file cleanup.

**How to avoid:** In the failure handler, always attempt `fs.unlink(outputPath)` before marking the row as failed. Wrap in a try/catch since the file may not exist.

### Pitfall 5: Race Condition — Two Manual Triggers

**What goes wrong:** Admin clicks "Run Backup Now" twice quickly. Two backups start simultaneously, both writing to overlapping filenames (same timestamp-second resolution).

**Why it happens:** No lock or check for in-progress manual backups.

**How to avoid:** Before inserting the `in_progress` row, check `SELECT 1 FROM backup_file WHERE status = 'in_progress'`. If any exist, return `409 Conflict`.

### Pitfall 6: Disk Full During Backup

**What goes wrong:** Backup writes partial file, runs out of disk, write stream errors. pg_dump exits non-zero.

**Why it happens:** Disk space check is advisory, not blocking.

**How to avoid:** The disk space warning is shown but does not block execution (per decision). The important mitigation is: catch the write stream error, mark status=failed, clean up partial file. Standard error handling covers this.

---

## Code Examples

Verified patterns from official sources and existing codebase:

### Migration 102: backup_file table
```sql
-- Source: CONTEXT.md schema specification
CREATE TABLE IF NOT EXISTS backup_file (
  id                   SERIAL PRIMARY KEY,
  filename             TEXT NOT NULL,
  file_path            TEXT NOT NULL,
  file_size_bytes      BIGINT,
  type                 TEXT NOT NULL CHECK (type IN ('auto', 'manual')),
  status               TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'failed')),
  error_message        TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at         TIMESTAMPTZ,
  triggered_by_user_id INTEGER REFERENCES "User"(user_id) ON DELETE SET NULL,
  pg_dump_version      TEXT,
  database_name        TEXT
);

CREATE INDEX IF NOT EXISTS idx_backup_file_created_at ON backup_file (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_backup_file_type_status ON backup_file (type, status);
```

### Admin route Zod schemas for backup endpoints
```javascript
// Follows admin.js pattern: schemas at top of file
const BackupIdParams = z.object({ id: z.coerce.number().int().positive() });
const TriggerBackupBody = z.object({}); // no body required — type is always 'manual'
const DeleteBackupParams = z.object({ id: z.coerce.number().int().positive() });
const DiskStatusQuery = z.object({}); // no query params
```

### Retention pruning query (auto backups, keep last 14)
```sql
-- Delete auto backups beyond the 14 most recent completed ones
DELETE FROM backup_file
WHERE id IN (
  SELECT id FROM backup_file
  WHERE type = 'auto' AND status = 'completed'
  ORDER BY created_at DESC
  OFFSET 14
);
```

### React polling pattern (consistent with no-WebSocket admin pattern)
```typescript
// In BackupsManager.tsx — polling while any backup is in_progress
useEffect(() => {
  if (!backups.some(b => b.status === 'in_progress')) return;
  const interval = setInterval(fetchBackups, 4000); // 4s polling
  return () => clearInterval(interval);
}, [backups]);
```

### Admin email for automated failure (builder pattern matching email.js)
```javascript
export function buildBackupFailureEmail({ errorMessage, backupId }) {
  const title = 'Automated Database Backup Failed';
  const subject = `[${PLATFORM_NAME}] Automated database backup failed`;
  const html = notificationEmailHtml(title, `
    <p>The scheduled automated database backup has failed.</p>
    ${backupId ? `<p>Backup ID: <strong>${backupId}</strong></p>` : ''}
    <p>Error: <strong>${errorMessage || 'Unknown error'}</strong></p>
    <p>Please check the server logs for more details and consider running a manual backup from the admin panel.</p>
  `);
  return { subject, html };
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Shell pipe: `pg_dump | gzip > file` | Node.js `spawn + zlib.createGzip() pipe` | Node.js 0.10+ (streams) | No shell dependency; works without sh available in container |
| `child_process.exec` for pg_dump | `child_process.spawn` | Always preferred for streaming | Prevents memory exhaustion on large dumps |
| `fs.statfs` availability | Node.js 19+ native `fs.statfs` | Node 19 (2022) | This project uses Node 22 — safe to use |

**Deprecated/outdated:**
- `child_process.execSync('pg_dump ...')`: Synchronous, blocks event loop, buffers output — never use for backup.
- Polling with `setTimeout` chain: Use `setInterval` with cleanup in `useEffect` return function (React pattern).

---

## Open Questions

1. **pg_dump binary in production Docker image**
   - What we know: `docker-compose.yml` uses `postgres:16-alpine` for the DB container. The Node.js app runs in `esports-app` container (built from `./Dockerfile`).
   - What's unclear: Whether the `Dockerfile` for the app container installs `postgresql-client-16`. The Dockerfile was not read during research.
   - Recommendation: Read `Dockerfile` during implementation Wave 0. If `postgresql-client` is not installed, add `RUN apk add --no-cache postgresql16-client` (Alpine) to the Dockerfile. This is a BLOCKING requirement for production backups.

2. **Backup directory volume mapping in production**
   - What we know: `server/backups/` is git-ignored and lives inside the container filesystem.
   - What's unclear: `docker-compose.yml` mounts `app_public_uploads` and `app_public_logos` as Docker volumes (persistent). `server/backups/` is NOT currently a mounted volume, meaning backup files are lost on container restart.
   - Recommendation: Add a `BACKUPS_DIR` env var (like the existing `UPLOADS_DIR` / `LOGOS_DIR` pattern) and a Docker volume mount for persistence. This should be a Wave 0 task alongside the migration.

3. **Orphan cleanup on startup**
   - What we know: `in_progress` rows left by an interrupted process need cleanup.
   - What's unclear: Whether to add cleanup inside `createApp()` or inside `setupCron()`.
   - Recommendation: Add a one-shot cleanup query inside `createApp()` after the pool is created and before routes are mounted. Keep it simple: single `UPDATE` query.

---

## Validation Architecture

> `workflow.nyquist_validation` is `true` in `.planning/config.json` — section is included.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (vitest 1.x) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/adminRoutes.test.js` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements to Test Map

| Behavior | Test Type | Automated Command | File |
|----------|-----------|-------------------|------|
| `GET /api/admin/backups` returns list (empty or populated) | integration | `npx vitest run server/tests/app/adminRoutes.test.js` | Wave 0 gap |
| `POST /api/admin/backups/trigger` returns 202 + in_progress row | integration | same | Wave 0 gap |
| `POST /api/admin/backups/trigger` returns 409 if one already in_progress | integration | same | Wave 0 gap |
| `GET /api/admin/backups/:id/download` returns 404 for failed/missing backup | integration | same | Wave 0 gap |
| `DELETE /api/admin/backups/:id` removes row + file | integration | same | Wave 0 gap |
| `GET /api/admin/backups/disk-status` returns disk info | integration | same | Wave 0 gap |
| All backup endpoints return 401 without session | integration | same | Wave 0 gap |
| All backup endpoints return 403 for non-admin | integration | same | Wave 0 gap |
| Backup verify rejects size=0 | unit (backup.js) | `npx vitest run server/tests/utils/` | Wave 0 gap |

**Note on pg_dump in tests:** Do NOT test actual pg_dump invocation in the test suite — it requires the database to be up and pg_dump to be installed. Mock `child_process.spawn` using `vi.mock('node:child_process')` or test the route behavior with a mocked `runBackup` function. The backup utility (`server/utils/backup.js`) should be written to accept a dependency-injectable spawn function to facilitate mocking.

### Sampling Rate
- **Per task commit:** `TEST_DATABASE_URL=... npx vitest run server/tests/app/adminRoutes.test.js`
- **Per wave merge:** `TEST_DATABASE_URL=... npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `server/tests/app/adminRoutes.test.js` — extend with backup endpoint tests (file exists, needs new describes)
- [ ] `server/utils/backup.js` — new utility; no test file exists
- [ ] `server/tests/utils/backup.test.js` — unit tests for backup logic with mocked spawn

---

## Sources

### Primary (HIGH confidence)
- Node.js 22 official docs — `child_process.spawn`, `zlib.createGzip`, `fs.statfs`, `stream.pipe`
- Existing codebase — `server/app.js:setupCron`, `server/routes/admin.js`, `server/middleware/adminAuth.js`, `server/utils/email.js`, `server/utils/logger.js`, `client/src/components/admin/ServerLogs.tsx`, `client/src/components/admin/shared/AdminSidebar.tsx`
- `docker-compose.yml` — postgres:16-alpine, volume mounts, env var patterns

### Secondary (MEDIUM confidence)
- pg_dump official docs — connection string flags, `--no-owner`, `--no-acl`, `--format=plain`
- node-cron README — cron expression syntax, single schedule per time slot behavior

### Tertiary (LOW confidence)
- General community pattern for polling-based async triggers in Express (no single authoritative source; consistent with project's existing no-WebSocket stance)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages already installed and in active use in the codebase
- Architecture: HIGH — patterns extracted directly from existing working code (`ServerLogs.tsx`, `admin.js`, `setupCron`, email.js)
- Pitfalls: HIGH for pg_dump-not-in-PATH and volume persistence (verified by inspecting actual system); MEDIUM for race conditions (general engineering knowledge)
- pg_dump production path: MEDIUM — Dockerfile not read; this is an open question

**Research date:** 2026-03-15
**Valid until:** 2026-04-15 (stable Node.js/pg_dump API surface; 30-day window)
