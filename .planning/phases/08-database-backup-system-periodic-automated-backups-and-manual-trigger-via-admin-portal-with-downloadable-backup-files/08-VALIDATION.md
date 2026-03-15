---
phase: 9
slug: database-backup-system-periodic-automated-backups-and-manual-trigger-via-admin-portal-with-downloadable-backup-files
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-15
---

# Phase 9 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (vitest 1.x) |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/adminRoutes.test.js` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~30 seconds (quick), ~90 seconds (full) |

---

## Sampling Rate

- **After every task commit:** Run quick run command (adminRoutes.test.js)
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|----------|-----------|-------------------|-------------|--------|
| 9-W0-01 | 01 | 0 | backup.test.js stub created | unit | quick run | ❌ W0 | ⬜ pending |
| 9-W0-02 | 01 | 0 | adminRoutes backup describes added | integration | quick run | ✅ (extend) | ⬜ pending |
| 9-01-01 | 01 | 1 | Migration 102 backup_file table created | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-02 | 01 | 1 | backup.js utility — runBackup with injectable spawn | unit | `TEST_DATABASE_URL=... npx vitest run server/tests/utils/backup.test.js` | ❌ W0 | ⬜ pending |
| 9-01-03 | 01 | 1 | POST /backups/trigger returns 202 + in_progress row | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-04 | 01 | 1 | POST /backups/trigger returns 409 if already in_progress | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-05 | 01 | 1 | GET /backups returns list (empty and populated) | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-06 | 01 | 1 | DELETE /backups/:id removes row + file | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-07 | 01 | 1 | GET /backups/:id/download returns 404 for failed/missing | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-08 | 01 | 1 | GET /backups/disk-status returns disk info | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-09 | 01 | 1 | All backup endpoints return 401/403 for unauth/non-admin | integration | quick run | ❌ W0 | ⬜ pending |
| 9-01-10 | 01 | 1 | Backup verification: size=0 file marked failed | unit | backup.test.js | ❌ W0 | ⬜ pending |
| 9-02-01 | 02 | 2 | Admin UI Backups panel renders without error | manual | — | N/A | ⬜ pending |
| 9-02-02 | 02 | 2 | Run Backup Now button triggers and polls to completion | manual | — | N/A | ⬜ pending |
| 9-02-03 | 02 | 2 | Download button streams .sql.gz file | manual | — | N/A | ⬜ pending |
| 9-02-04 | 02 | 2 | Failed backups shown in red, download disabled | manual | — | N/A | ⬜ pending |
| 9-02-05 | 02 | 2 | Disk space warning badge appears when space low | manual | — | N/A | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/utils/backup.test.js` — new file, unit tests for `server/utils/backup.js` with mocked `child_process.spawn`
- [ ] `server/tests/app/adminRoutes.test.js` — extend with `describe('Backup endpoints', ...)` block stubs for all 9 backup routes
- [ ] `server/utils/backup.js` — new utility file (dependency-injectable spawn for testability); Wave 0 creates the file stub so test imports resolve

*Note: Do NOT test actual pg_dump invocation — mock `child_process.spawn` via `vi.mock('node:child_process')`. The backup utility must accept an injectable spawn function.*

---

## Manual-Only Verifications

| Behavior | Why Manual | Test Instructions |
|----------|------------|-------------------|
| Run Backup Now async trigger + polling | Requires live pg_dump binary and actual DB; cannot mock end-to-end in test suite | Click 'Run Backup Now', observe spinner, wait for status to change to completed in list |
| Download streams .sql.gz file | Requires filesystem + browser download | Click download button on completed backup, verify file downloads and is a valid gzip |
| Disk space warning badge | Requires manipulating filesystem free space | Temporarily fill disk or lower threshold in env to trigger warning |
| Failure email notification | Requires email config and intentional backup failure | Force a backup failure (bad DB URL) and verify admin email received |
| Failed backup shown in red | End-to-end visual | Observe a failed backup row in the admin panel |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
