---
phase: 3
slug: query-performance
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-15
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (already installed) |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/committeeRoutes.test.js server/tests/app/publicRoutes.test.js server/tests/app/authRoutes.test.js server/tests/app/scrimsRoutes.test.js` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~45 seconds (quick), ~90 seconds (full) |

---

## Sampling Rate

- **After every task commit:** Run quick command (4 test files, ~127 tests)
- **After every plan wave:** Run full suite
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~45 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 3-W0-01 | 01 | 0 | PERF-01 | unit | `TEST_DATABASE_URL=... npx vitest run server/tests/app/cronReminders.test.js` | ❌ W0 | ⬜ pending |
| 3-01-01 | 01 | 1 | PERF-01 | integration | quick run | ❌ W0 | ⬜ pending |
| 3-02-01 | 02 | 1 | PERF-02 | integration | quick run (committeeRoutes) | ✅ exists | ⬜ pending |
| 3-03-01 | 03 | 1 | PERF-03 | integration | quick run (committeeRoutes) | ✅ exists | ⬜ pending |
| 3-04-01 | 04 | 1 | PERF-04 | integration | quick run (committeeRoutes) | ✅ exists | ⬜ pending |
| 3-05-01 | 05 | 2 | PERF-05 | smoke | quick run (publicRoutes + authRoutes + scrimsRoutes) | ✅ exists | ⬜ pending |
| 3-06-01 | 06 | 3 | ALL | integration | full suite | ✅ exists | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/app/cronReminders.test.js` — new file; covers PERF-01 (seeded event_rsvp data, verify bulk query returns correct reminder×user rows in one query)

*PERF-02 and PERF-04 have no targeted endpoint tests — correctness is validated by the full suite remaining green after rewrite. Targeted tests are recommended as a post-phase addition (committee.js is 19% covered overall — Phase 7 will address coverage).*

*PERF-05 (SELECT * replacements) is fully covered by existing tests — response-shape assertions will catch any column omission immediately.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Event reminder cron fires correctly at wall-clock time | PERF-01 | Cron timing cannot be unit-tested reliably | Trigger manually by temporarily setting cron to `* * * * *`, seed a due reminder, observe single-query log line in Winston output |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 45s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
