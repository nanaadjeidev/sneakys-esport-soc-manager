---
phase: 7
slug: test-coverage
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-16
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (existing) |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose 2>&1 \| grep -E "✓|✗|PASS|FAIL"` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --coverage` |
| **Estimated runtime** | ~120 seconds (serial, fileParallelism: false) |

---

## Sampling Rate

- **After every task commit:** Run quick run command
- **After every plan wave:** Run full suite command with `--coverage`
- **Before `/gsd:verify-work`:** Full suite must be green with coverage thresholds met
- **Max feedback latency:** ~120 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 7-W0-factories | W0 | 0 | TEST-01..04 | unit | `npx vitest run server/tests/helpers/factories` | ❌ W0 | ⬜ pending |
| 7-W0-committee-dir | W0 | 0 | TEST-01 | integration | `npx vitest run server/tests/app/committee/` | ❌ W0 | ⬜ pending |
| 7-W0-discord-replace | W0 | 0 | TEST-04 | integration | `npx vitest run server/tests/app/discordRoutes` | ❌ W0 | ⬜ pending |
| 7-01-members | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-members` | ❌ W0 | ⬜ pending |
| 7-01-roles | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-roles` | ❌ W0 | ⬜ pending |
| 7-01-teams | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-teams` | ❌ W0 | ⬜ pending |
| 7-01-welfare | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-welfare` | ❌ W0 | ⬜ pending |
| 7-01-trials | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-trials` | ❌ W0 | ⬜ pending |
| 7-01-page | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-page` | ❌ W0 | ⬜ pending |
| 7-01-events | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-events` | ❌ W0 | ⬜ pending |
| 7-01-tasks | 01 | 1 | TEST-01 | integration | `npx vitest run committee/committee-tasks` | ❌ W0 | ⬜ pending |
| 7-02-trials | 02 | 2 | TEST-02 | integration | `npx vitest run trialsRoutes` | ✅ extends existing | ⬜ pending |
| 7-02-admin | 02 | 2 | TEST-03 | integration | `npx vitest run adminRoutes` | ✅ extends existing | ⬜ pending |
| 7-02-discord | 02 | 2 | TEST-04 | integration | `npx vitest run discordRoutes` | ❌ W0 replace | ⬜ pending |
| 7-verify-coverage | final | - | TEST-01..04 | coverage | Full suite with `--coverage` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/helpers/factories.js` — createTrial, cleanupTrial, createSignup, createWelfareTicket helpers
- [ ] `server/tests/app/committee/` — directory stub + at least one placeholder test
- [ ] `server/tests/app/discordRoutes.test.js` — replace existing 2-test file with proper vi.mock infrastructure skeleton

*No framework installation needed — Vitest and supertest already present.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Coverage percentages meet targets | TEST-01..04 | Coverage numbers reported at suite end; not machine-parseable per-file in CI | Run full suite with `--coverage`, read per-file statement % from vitest output for committee.js, trials.js, admin.js, discord-integration.js |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
