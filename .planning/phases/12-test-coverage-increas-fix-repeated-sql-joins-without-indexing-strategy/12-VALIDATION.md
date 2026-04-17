---
phase: 12
slug: test-coverage-increas-fix-repeated-sql-joins-without-indexing-strategy
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-17
---

# Phase 12 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --coverage` |
| **Single file** | `TEST_DATABASE_URL=... npx vitest run tests/app/admin/admin-users.test.js` |
| **Estimated runtime** | ~120 seconds (full suite with coverage) |

---

## Sampling Rate

- **After every task commit:** Run the single test file for the file being worked on
- **After every plan wave:** Run `TEST_DATABASE_URL=... npx vitest run --coverage` — check per-file % for target files
- **Before `/gsd:verify-work`:** Full suite must be green, all per-file targets met
- **Max feedback latency:** ~30 seconds per file, ~120 seconds full suite

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | Status |
|---------|------|------|-------------|-----------|-------------------|--------|
| factories | 01 | 0 | TEST-01/02/03 | unit | `TEST_DATABASE_URL=... npx vitest run tests/helpers/factories.js` | ⬜ pending |
| admin-dir | 01 | 0 | TEST-03 | structure | `ls server/tests/app/admin/` | ⬜ pending |
| migration | 01 | 0 | INDEX | migration | apply and verify with `\d scrim_match` | ⬜ pending |
| committee-members | 01 | 1 | TEST-01 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/committee/committee-members.test.js --coverage` | ⬜ pending |
| committee-meetings | 01 | 1 | TEST-01 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/committee/committee-meetings.test.js --coverage` | ⬜ pending |
| trials-live | 02 | 1 | TEST-02 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/committee/committee-trials-live.test.js --coverage` | ⬜ pending |
| trials-signups | 02 | 1 | TEST-02 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/committee/committee-trials-signups.test.js --coverage` | ⬜ pending |
| discord-routes | 03 | 2 | TEST-04 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/discordRoutes.test.js --coverage` | ⬜ pending |
| admin-users | 04 | 2 | TEST-03 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/admin/admin-users.test.js --coverage` | ⬜ pending |
| admin-universities | 04 | 2 | TEST-03 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/admin/admin-universities.test.js --coverage` | ⬜ pending |
| admin-backups | 04 | 3 | TEST-03 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/admin/admin-backups.test.js --coverage` | ⬜ pending |
| coverage-gate | 05 | 4 | TEST-01–04 | coverage | `TEST_DATABASE_URL=... npx vitest run --coverage` — verify all per-file thresholds | ⬜ pending |
| db-readme | 05 | 4 | DOCS | documentation | `cat database/README.md \| grep "Indexing Strategy"` | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/app/admin/` directory — must be created before admin test files
- [ ] 14 admin test stub files (one per sub-router) — scaffolded with describe blocks
- [ ] `createCommitteeRole`, `assignCommitteeRole`, `createTestUser` in `server/tests/helpers/factories.js`
- [ ] `database/migrations/145_add_missing_indexes.sql` — CREATE INDEX CONCURRENTLY for scrim_match.game_id and scrim_match.status
- [ ] Migrate existing `adminRoutes.test.js` tests into admin sub-files, then delete it

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Index actually improves query plan | INDEX | EXPLAIN ANALYZE cannot be automated in vitest | Run `EXPLAIN ANALYZE SELECT ... FROM scrim_match WHERE game_id = $1` in psql and verify index scan |
| database/README.md indexing section readable | DOCS | Documentation quality is subjective | Read the new section and verify it covers naming convention, which columns and why |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (admin/ dir, factories, migration)
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
