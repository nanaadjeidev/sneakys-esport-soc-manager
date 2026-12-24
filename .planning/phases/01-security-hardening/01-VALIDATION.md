---
phase: 1
slug: security-hardening
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-08
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose 2>&1 \| tail -20` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~30 seconds |

---

## Sampling Rate

- **After every task commit:** Run targeted test for the requirement just changed
- **After every plan wave:** Run `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 1-01-01 | 01 | 1 | SEC-01, SEC-04 | unit | `TEST_DATABASE_URL=... npx vitest run tests/app/basicRoutes.test.js` | ✅ extend existing | ⬜ pending |
| 1-02-01 | 02 | 1 | OBS-01 | manual/grep | `grep -rn "console\.(log\|error)" server/index.js server/services/discordBot/index.js` | n/a | ⬜ pending |
| 1-02-02 | 02 | 1 | OBS-01 | integration | `TEST_DATABASE_URL=... npx vitest run` (full suite) | ✅ existing | ⬜ pending |
| 1-03-01 | 03 | 2 | SEC-02 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/committeeRoutes.test.js` | ✅ extend existing | ⬜ pending |
| 1-03-02 | 03 | 2 | SEC-05 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/trialsRoutes.test.js` | ✅ extend existing | ⬜ pending |
| 1-04-01 | 04 | 3 | SEC-03 | unit | `TEST_DATABASE_URL=... npx vitest run tests/middleware/permissions.test.js` | ✅ extend existing | ⬜ pending |
| 1-05-01 | 05 | 4 | SEC-06 | unit | `TEST_DATABASE_URL=... npx vitest run tests/utils/sanitize.test.js` | ❌ Wave 0 | ⬜ pending |
| 1-05-02 | 05 | 4 | SEC-06 | integration | `TEST_DATABASE_URL=... npx vitest run` (full suite) | ✅ existing | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/utils/sanitize.test.js` — unit test stubs for sanitizeText helper covering: null passthrough, plain text passthrough, HTML stripped, nested tags stripped, encoded entities stripped (covers SEC-06)

*All other test infrastructure is in place — 26 test files, vitest configured, DB test environment operational.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| No console calls in server/index.js and discordBot/index.js | OBS-01 | Grep-based code review, not runtime behavior | `grep -rn "console\.(log\|error)" server/index.js server/services/discordBot/index.js` must return zero matches |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
