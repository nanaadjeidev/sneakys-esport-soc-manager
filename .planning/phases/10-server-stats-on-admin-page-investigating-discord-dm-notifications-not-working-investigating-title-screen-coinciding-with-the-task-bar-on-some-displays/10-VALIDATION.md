---
phase: 10
slug: server-stats-on-admin-page-investigating-discord-dm-notifications-not-working-investigating-title-screen-coinciding-with-the-task-bar-on-some-displays
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-16
---

# Phase 10 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/adminRoutes.test.js server/tests/app/discordRoutes.test.js` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~25 seconds |

---

## Sampling Rate

- **After every task commit:** Run quick run command above
- **After every plan wave:** Run full suite
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~25 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 10-01-01 | 01 | 1 | Server stats API — 200 + shape | integration | `vitest run adminRoutes.test.js` | ❌ W0 | ⬜ pending |
| 10-01-02 | 01 | 1 | Server stats API — 401 for non-admin | integration | `vitest run adminRoutes.test.js` | ❌ W0 | ⬜ pending |
| 10-01-03 | 01 | 2 | ServerStats.tsx renders metrics | manual | n/a — browser verify | n/a | ⬜ pending |
| 10-02-01 | 02 | 1 | notify-unsigned uses PLATFORM_URL | integration | `vitest run discordRoutes.test.js` | ✅ update | ⬜ pending |
| 10-02-02 | 02 | 1 | notify-unsigned bulk query (single DB call) | integration | `vitest run discordRoutes.test.js` | ✅ update | ⬜ pending |
| 10-03-01 | 03 | 1 | Hero no longer overlaps Navbar | manual | n/a — browser verify | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/app/adminRoutes.test.js` — add stubs for `GET /api/admin/server-stats` (401 reject + 200 shape check)
- [ ] `server/tests/app/discordRoutes.test.js` — update `notify-unsigned` test to assert `PLATFORM_URL` value appears in DM message and that only one DB query is made

*Existing test infrastructure (vitest, createTestApp, rate-limit mock) covers all other requirements — no new files needed.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| ServerStats panel renders with live data | Server stats UI | React component — no frontend test suite | Navigate to `/admin/server-stats`, verify uptime/memory/disk sections show values; confirm 30s auto-refresh fires |
| Hero heading never overlaps Navbar | Title screen fix | CSS layout — visual regression | Open homepage at 768px–1024px viewport width; resize to simulate shorter displays; confirm heading starts below Navbar bar |
| Docker section absent on non-Docker | Server stats graceful omit | Runtime environment check | On dev machine, confirm Docker section not rendered (no `/.dockerenv`); no errors in console |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
