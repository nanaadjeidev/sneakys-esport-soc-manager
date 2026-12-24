---
phase: 9
slug: seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-16
---

# Phase 9 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (server-side integration) |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/ogRoutes.test.js server/tests/app/seoRoutes.test.js` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~15 seconds |

Note: `app.js` is excluded from coverage thresholds in `vitest.config.js`. Tests validate behaviour, not coverage metrics, for this phase.

---

## Sampling Rate

- **After every task commit:** Run quick run command above
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 9-01-01 | 01 | 0 | SEO-01 | integration | quick run | ❌ Wave 0 | ⬜ pending |
| 9-01-02 | 01 | 0 | SEO-02 | integration | quick run | ❌ Wave 0 | ⬜ pending |
| 9-01-03 | 01 | 0 | SEO-03 | integration | quick run | ✅ exists | ⬜ pending |
| 9-02-01 | 02 | 1 | SEO-01 | integration | quick run | ❌ Wave 0 | ⬜ pending |
| 9-02-02 | 02 | 1 | SEO-02 | integration | quick run | ❌ Wave 0 | ⬜ pending |
| 9-03-01 | 03 | 1 | SEO-03 | integration | quick run | ✅ exists | ⬜ pending |
| 9-03-02 | 03 | 1 | SEO-03 | integration | quick run | ✅ exists | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/app/seoRoutes.test.js` — stubs for SEO-01 (sitemap XML structure, URL presence) and SEO-02 (robots.txt directives, humans.txt presence)
- [ ] Extend `server/tests/app/ogRoutes.test.js` — add canonical tag assertions (SEO-03) and article OG assertions (SEO-03)

*Test file for `humans.txt` is manual-only — it's a static file served by Express static middleware; no integration test needed beyond confirming `GET /humans.txt` returns 200.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| `humans.txt` content accuracy | SEO-02 | Content (developer name, tech stack) is not worth asserting in automated tests | `curl https://sneakyunihub.com/humans.txt` and verify sections |
| Article OG route fires before generic university route | SEO-03 | Route ordering is a runtime concern; integration test verifies outcome | Send Discord bot UA to `/university/:slug/articles/:article_slug` and confirm article-specific title in response |
| Trial OG includes "Trials open" when session is active | SEO-03 | Requires active trial session in test DB | Manually check a live trial page with Discord bot UA; or seed test session |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
