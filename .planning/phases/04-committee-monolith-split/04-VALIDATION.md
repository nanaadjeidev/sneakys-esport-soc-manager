---
phase: 4
slug: committee-monolith-split
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-15
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (fileParallelism: false) |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run tests/app/committeeRoutes.test.js tests/app/discordRoutes.test.js` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~60 seconds (full suite) |

---

## Sampling Rate

- **After every domain file extracted:** Run quick run command (`committeeRoutes.test.js` + `discordRoutes.test.js`)
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must be green (271 tests passing)
- **Max feedback latency:** ~60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 4-01-01 | 01 | 0 | ARCH-01 | integration | `npx vitest run tests/app/committeeRoutes.test.js` | ✅ | ⬜ pending |
| 4-01-02 | 01 | 1 | ARCH-01 | integration | `npx vitest run tests/app/committeeRoutes.test.js` | ✅ | ⬜ pending |
| 4-01-03 | 01 | 1 | ARCH-01 | integration | `npx vitest run tests/app/committeeRoutes.test.js` | ✅ | ⬜ pending |
| 4-01-04 | 01 | 1 | ARCH-01 | integration | `npx vitest run tests/app/committeeRoutes.test.js` | ✅ | ⬜ pending |
| 4-01-05 | 01 | 1 | ARCH-01 | integration | `npx vitest run tests/app/committeeRoutes.test.js` | ✅ | ⬜ pending |
| 4-01-06 | 01 | 2 | ARCH-01 | integration | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` | ✅ | ⬜ pending |
| 4-01-07 | 01 | 2 | ARCH-01 | static | `wc -l server/routes/committee/*.js \| sort -rn` | N/A | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/app/committeeRoutes.test.js` — add per-domain smoke tests (1 GET per new domain file: members, roles, teams, team-categories, trials, page, welfare, events, discord placeholder) — ARCH-01 coverage

*Note: Existing infrastructure (Vitest, 271 tests) covers the framework. Wave 0 adds per-domain smoke tests to ensure each new file is correctly wired after extraction.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| No single new route file exceeds 1,000 lines | ARCH-01 | Static check, not a runtime assertion | `wc -l server/routes/committee/*.js \| sort -rn` — verify all values ≤ 1,000 |
| `committee/discord.js` placeholder wired correctly | ARCH-01 | No existing tests for committee discord routes (all lived in committee.js) | Verify router mounts and returns 404/200 as appropriate |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
