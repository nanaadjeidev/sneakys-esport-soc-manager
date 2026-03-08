---
phase: 8
slug: trial-session-fixes
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-08
---

# Phase 8 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (server) |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run server/tests/app/trialsRoutes.test.js server/tests/app/committeeRoutes.test.js` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~45 seconds |

---

## Sampling Rate

- **After every task commit:** Run quick run command (trials + committee route tests)
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~45 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Fix | Test Type | Automated Command | Status |
|---------|------|------|-----|-----------|-------------------|--------|
| 8-01-01 | 01 | 1 | Lobby state reset (SQL fix) | integration | `TEST_DATABASE_URL=... npx vitest run server/tests/app/committeeRoutes.test.js -t "trial"` | ⬜ pending |
| 8-01-02 | 01 | 1 | VC cleanup (wrapper method) | unit (mock) | `TEST_DATABASE_URL=... npx vitest run server/tests/app/committeeRoutes.test.js -t "finish"` | ⬜ pending |
| 8-01-03 | 01 | 1 | Seed template migration | db verification | Direct DB query post-migration | ⬜ pending |
| 8-02-01 | 02 | 2 | Socket presence cleanup | manual | Open trial page, open Rate modal, navigate away — verify no ghost presence | ⬜ pending |
| 8-02-02 | 02 | 2 | Flex metric exclusion | manual | Open Rate modal for Flex player — verify no metric inputs appear | ⬜ pending |
| 8-02-03 | 02 | 2 | Rate button UI (per-team) | manual | Start a trial match — verify Rate button appears per team, not global Manage | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements.

- No new test files required
- Server-side fixes (lobby state, VC cleanup) are covered by existing `committeeRoutes.test.js` and `trialsRoutes.test.js`
- Client-side fixes (socket cleanup, Flex exclusion, Rate UI) require manual verification — no frontend test harness exists

---

## Manual-Only Verifications

| Behavior | Why Manual | Test Instructions |
|----------|------------|-------------------|
| Socket presence ghost fix | No socket test harness | Open trial page with 2 browser sessions. Open Rate modal in session 1 — session 2 should see "is managing". Navigate away in session 1 — session 2 presence indicator must clear within 2s |
| Flex metric exclusion | React component — no jsdom | Start trial with Flex role. Open Rate modal. Confirm metric rating inputs do NOT appear for Flex-slotted players |
| Per-team Rate button | React UI interaction | Start a trial match. Claim a team. Confirm Rate button appears for claimed team only; unclaimed team shows other operator's claim |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 45s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
