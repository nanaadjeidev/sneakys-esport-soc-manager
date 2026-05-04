---
phase: 11
slug: code-quality-and-architecture-cleanup
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-15
---

# Phase 11 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (server-side) |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `cd server && TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run tests/app/adminRoutes.test.js` |
| **Full suite command** | `cd server && TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~30s (quick), ~90s (full) |

---

## Sampling Rate

- **After every sub-router created:** Run quick run command (admin tests only)
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~30 seconds (quick), ~90 seconds (full)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Outcome | Test Type | Automated Command | Status |
|---------|------|------|---------|-----------|-------------------|--------|
| Wave 0 | 01 | 0 | discordRoutes.test.js confirmed | manual check | `ls server/tests/app/discordRoutes.test.js` | ⬜ pending |
| Wave 0 | 01 | 0 | adminRoutes.test.js domain coverage confirmed | manual check | `grep -c "it(" server/tests/app/adminRoutes.test.js` | ⬜ pending |
| sendError utility | 02 | 1 | No new failures from error helper | integration | Quick run command | ⬜ pending |
| auth.js created | 03 | 1 | Auth functions exist in new location | integration | Quick run command | ⬜ pending |
| admin split (each sub-router) | 04 | 2 | Admin tests still pass after each file | integration | Quick run command | ⬜ pending |
| admin index.js wired | 04 | 2 | Full admin test suite green | integration | Quick run command | ⬜ pending |
| Auth import updates | 05 | 3 | discord + mail routes tests pass | integration | `npx vitest run tests/app/discordRoutes.test.js` | ⬜ pending |
| Final gate | 06 | 4 | All 494+ server tests pass | integration | Full suite command | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] Confirm `server/tests/app/discordRoutes.test.js` exists (needed for auth middleware move validation)
- [ ] Confirm `adminRoutes.test.js` covers key domain sections (check test count ≥ 60)

*These are confirmations, not new test stubs — existing infrastructure is expected to cover phase outcomes.*

---

## Manual-Only Verifications

| Behavior | Why Manual | Test Instructions |
|----------|------------|-------------------|
| No API contract changes visible to client | Test suite covers routes but not full E2E client behavior | Make one request to `/api/admin/universities` via browser/curl and confirm response shape unchanged |
| AGENTS.md updated with 1000-line rule + error shape convention | Documentation check | `grep "1000" AGENTS.md` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
