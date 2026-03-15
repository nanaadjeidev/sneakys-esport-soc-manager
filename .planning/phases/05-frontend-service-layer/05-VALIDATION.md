---
phase: 5
slug: frontend-service-layer
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-15
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.0.18 |
| **Config file** | `client/vite.config.js` (test section) |
| **Quick run command** | `cd client && npx vitest run` |
| **Full suite command** | `cd client && npx vitest run --coverage` |
| **Estimated runtime** | ~30 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd client && npx vitest run`
- **After every plan wave:** Run `cd client && npx vitest run --coverage && cd client && npx eslint src --ext .ts,.tsx,.jsx`
- **Before `/gsd:verify-work`:** Full suite green + zero ESLint errors
- **Max feedback latency:** ~30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 5-W0-01 | W0 | 0 | ARCH-02 | unit | `cd client && npx vitest run src/tests/services/api.test.ts` | ❌ W0 | ⬜ pending |
| 5-W0-02 | W0 | 0 | ARCH-02 | lint | `cd client && npx eslint src --ext .ts,.tsx,.jsx` | ❌ W0 | ⬜ pending |
| 5-W0-03 | W0 | 0 | ARCH-02 | unit | `cd client && npx vitest run src/tests/components/MultiSelectCharacters.test.tsx` | ✅ (needs update) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `client/src/tests/services/api.test.ts` — unit tests for `parseResponse<T>` and all four error classes; covers ARCH-02
- [ ] `client/eslint.config.js` — fetch-ban rule preventing direct `fetch('/api/...')` in component files; covers enforcement aspect of ARCH-02
- [ ] ESLint install: `cd client && npm install --save-dev eslint @typescript-eslint/eslint-plugin @typescript-eslint/parser` — if not already present

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| No raw `fetch()` call survives in any component file | ARCH-02 | ESLint only catches syntax-level; grep confirms full codebase coverage | Run `grep -rn "fetch('/api" client/src --include="*.ts" --include="*.tsx" --exclude-dir=services` — expect 0 results |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
