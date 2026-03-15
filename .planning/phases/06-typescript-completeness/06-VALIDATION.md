---
phase: 6
slug: typescript-completeness
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-15
---

# Phase 6 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (jsdom environment) |
| **Config file** | `client/vite.config.js` (test block) |
| **Quick run command** | `cd client && npm test` |
| **Full suite command** | `cd client && npm test -- --coverage` |
| **Estimated runtime** | ~15 seconds |

---

## Sampling Rate

- **After every task commit:** `cd client && npx tsc --noEmit` (confirms no new type errors)
- **After every plan wave:** `cd client && npm test` (all 97+ tests pass)
- **Before `/gsd:verify-work`:** `cd client && npm test && npx tsc --noEmit` both green
- **Max feedback latency:** ~15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 6-W0-01 | W0 | 0 | FRAG-02 | unit | `cd client && npm test -- src/tests/components/ErrorBoundary.test.tsx` | ❌ W0 | ⬜ pending |
| 6-01-01 | 01 | 1 | FRAG-02 | static+unit | `cd client && npx tsc --noEmit && npm test` | ✅ (after W0) | ⬜ pending |
| 6-02-01 | 02 | 2 | ARCH-03 | static | `cd client && npx tsc --noEmit` | N/A | ⬜ pending |
| 6-03-01 | 03 | 2 | ARCH-04 | static (grep) | `grep -rn ": any" client/src/components/templates/ client/src/components/committee/page/` | N/A | ⬜ pending |
| 6-04-01 | 04 | 3 | ARCH-03+04 | static | `cd client && npx tsc --noEmit` | N/A | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `client/src/tests/components/ErrorBoundary.test.tsx` — unit tests for FRAG-02:
  - Renders children when no error thrown
  - Renders fallback UI when a child throws
  - Does not show error message or stack in fallback

*All other requirements (ARCH-03, ARCH-04) are verified by static analysis — `tsc --noEmit` and `grep` — not runtime tests.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Zero `any` in target directories | ARCH-04 | grep count-to-zero confirms full elimination | `grep -rn ": any" client/src/components/templates/ client/src/components/committee/page/ \| wc -l` — expect 0 |
| All target .jsx files gone | ARCH-03 | File system check | `ls client/src/App.jsx client/src/pages/DashboardPage.jsx client/src/pages/Homepage.jsx client/src/components/VerifyEmail.jsx client/src/components/AuthSuccess.jsx 2>&1` — expect all "No such file" |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
