---
phase: 09-seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc
plan: "05"
subsystem: api
tags: [seo, og-meta, canonical, express, postgresql]

# Dependency graph
requires:
  - phase: 09-seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc
    provides: GET /robots.txt, /sitemap.xml, /humans.txt routes; seoRoutes.test.js GREEN

provides:
  - buildOgHtml() outputs rel="canonical" in all OG bot responses
  - GET /university/:slug/articles/:article_slug — article-specific OG route (registered before generic university route)
  - GET /universities — dynamic OG with live university count from DB
  - Trial OG description conditionally includes "Trials open" + session date
  - ogRoutes.test.js extended to 8 tests (canonical, article OG, universities dynamic)

affects:
  - phase-10-server-stats-and-bug-fixes
  - Discord/Slack/Twitter link previews for all platform URLs

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Canonical tag emitted from shared buildOgHtml() helper so all OG routes get it automatically
    - Article OG route registered before generic university route (Express route order enforces specificity)
    - Dynamic university count OG route replaces static STATIC_OG_PAGES entry with async pool.query
    - Trial OG description extended with status-aware note (isOpen + sessionDate)

key-files:
  created: []
  modified:
    - server/app.js
    - server/tests/app/ogRoutes.test.js

key-decisions:
  - "Add canonical tag inside buildOgHtml() helper rather than per-route — one change covers all OG responses automatically"
  - "Register article OG route before the generic /university/:slug route array to ensure article URLs are matched first"
  - "Remove /universities from STATIC_OG_PAGES and replace with a dedicated async route that queries COUNT(*) from university table"
  - "Trial OG status note only added when session is open; no change to description when closed or no session found"

patterns-established:
  - "Specific OG routes must be registered before generic wildcard routes in server/app.js"
  - "Dynamic OG content (counts, live status) uses async route handlers with pool.query, not static config objects"

requirements-completed:
  - SEO-03

# Metrics
duration: ~20min
completed: 2026-03-16
---

# Phase 9 Plan 05: OG Meta Tag Enhancements Summary

**Canonical tags added to all OG responses via buildOgHtml(), article-specific OG route, dynamic universities count OG, and trial status-aware description — 8/8 ogRoutes.test.js tests GREEN, human curl verification approved**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-03-16T21:15:00Z
- **Completed:** 2026-03-16T21:35:00Z
- **Tasks:** 4 (3 auto + 1 human checkpoint)
- **Files modified:** 2

## Accomplishments

- Added `<link rel="canonical">` to `buildOgHtml()` — all bot-served OG pages now include a canonical URL automatically
- Inserted article-specific OG route (`/university/:slug/articles/:article_slug`) before the generic university route, enabling article title/content to appear in Discord/Slack previews
- Replaced static `/universities` entry in `STATIC_OG_PAGES` with an async route that queries `COUNT(*)` from the university table, producing dynamic descriptions like "Browse 1 university esports societies..."
- Enhanced trial OG description with session status: when session is open and has a date, adds "Trials open — 16 March." to the description
- Extended `ogRoutes.test.js` from 3 to 8 tests covering canonical tags on university/team/user pages, article OG route existence, and dynamic universities count assertion
- Human curl verification approved: sitemap, robots.txt, humans.txt, canonical tag, and dynamic universities OG all confirmed passing against live server

## Task Commits

Each task was committed atomically:

1. **Task 1: Add canonical tag to buildOgHtml and article OG route** - `aa7813a` (feat)
2. **Task 2: Dynamic /universities OG route and enhanced trial OG with session status** - `bf128b0` (feat)
3. **Task 3: Extend ogRoutes.test.js with canonical, article OG, and dynamic universities assertions** - `28dd741` (test)
4. **Task 4: Human verification** - approved (no code commit — checkpoint gate)

## Files Created/Modified

- `server/app.js` - Added canonical tag to `buildOgHtml()`; inserted article OG route before generic university route; removed `/universities` from `STATIC_OG_PAGES` and added async dynamic route; extended trial OG query to include `ts.status, ts.session_date` and added `statusNote` to description
- `server/tests/app/ogRoutes.test.js` - Appended 3 new describe blocks: canonical tag assertions (university, team, user), article OG route existence, universities dynamic count

## Decisions Made

- Added canonical tag to `buildOgHtml()` helper rather than per-route — single change propagates to all OG responses automatically.
- Article OG route registered before the generic university route array using Express route order — no regex needed, Express evaluates routes in order.
- `/universities` moved from static `STATIC_OG_PAGES` config object to a dedicated async handler with a DB count query — static object cannot produce dynamic content.
- Trial OG status note is appended only when the session is actively open; closed or missing sessions produce the same description as before.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 9 SEO Enhancement is now fully complete (all 5 plans delivered)
- All OG meta routes include canonical tags, dynamic content, and article-specific previews
- Phase 10 (server stats on admin page, Discord DM fix, title screen fix) can proceed

---
*Phase: 09-seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc*
*Completed: 2026-03-16*
