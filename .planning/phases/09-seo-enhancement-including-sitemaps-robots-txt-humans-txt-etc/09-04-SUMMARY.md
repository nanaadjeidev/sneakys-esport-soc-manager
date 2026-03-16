---
phase: 09-seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc
plan: "04"
subsystem: api
tags: [seo, sitemap, robots-txt, express, postgresql]

# Dependency graph
requires:
  - phase: 09-seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc
    provides: seoRoutes.test.js scaffolded with describe.skip blocks

provides:
  - GET /robots.txt route (text/plain, 7 Disallow directives, Sitemap declaration)
  - GET /sitemap.xml route (application/xml, parallel DB queries, YYYY-MM-DD lastmod)
  - GET /humans.txt route (serves client/public/humans.txt directly)
  - All 10 seoRoutes.test.js tests passing GREEN

affects:
  - phase-10-server-stats-and-bug-fixes
  - crawlers and search engine indexing

# Tech tracking
tech-stack:
  added: []
  patterns:
    - robots.txt served via Express route (text/plain, inline template literal)
    - sitemap.xml built dynamically via Promise.all parallel pool queries
    - humans.txt served via Express sendFile (from client/public, not gitignored dist)

key-files:
  created: []
  modified:
    - server/app.js
    - server/tests/app/seoRoutes.test.js

key-decisions:
  - "Serve humans.txt via dedicated Express route (res.sendFile from client/public) rather than relying on client/dist static serving — client/dist is gitignored so the file would not be present in CI"
  - "No <priority> or <changefreq> in sitemap entries — Google ignores them per plan spec"
  - "humans.txt route inserted alongside robots.txt and sitemap.xml in app.js rather than relying on client/dist static files"

patterns-established:
  - "SEO routes (robots.txt, sitemap.xml, humans.txt) registered in server/app.js before SPA catch-all and before OG meta routes"

requirements-completed:
  - SEO-01
  - SEO-02

# Metrics
duration: 10min
completed: 2026-03-16
---

# Phase 9 Plan 04: SEO Gap Closure Summary

**GET /robots.txt, /sitemap.xml, and /humans.txt routes implemented in server/app.js; all 10 seoRoutes tests passing GREEN (474 total backend tests)**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-03-16T21:07:00Z
- **Completed:** 2026-03-16T21:15:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Added `GET /robots.txt` route with 7 Disallow directives and Sitemap declaration pointing to `/sitemap.xml`
- Added `GET /sitemap.xml` route using `Promise.all` to query university, team, user, and article tables in parallel; builds valid XML with YYYY-MM-DD lastmod dates
- Added `GET /humans.txt` route serving `client/public/humans.txt` via `res.sendFile` (avoids gitignored `client/dist` dependency)
- Unskipped all three `describe.skip` blocks in `seoRoutes.test.js` and removed unused `beforeAll` import
- Full backend suite: 474 tests, 39 test files, all passing — no regressions

## Task Commits

Each task was committed atomically:

1. **Task 1: Add /robots.txt, /sitemap.xml, /humans.txt routes to server/app.js** - `426eb7b` (feat)
2. **Task 2: Unskip seoRoutes.test.js — all 10 tests passing GREEN** - `7ba1fc5` (test)

## Files Created/Modified

- `server/app.js` - Three new route handlers inserted between PLATFORM_OG_IMAGE declaration and first OG meta route block
- `server/tests/app/seoRoutes.test.js` - Removed describe.skip, removed skip comment, removed unused beforeAll import

## Decisions Made

- Serve `humans.txt` via a dedicated Express route using `res.sendFile` pointing to `client/public/humans.txt` rather than relying on the static `client/dist/` server. The `client/dist/` directory is gitignored, so the file would be absent in CI environments.
- No `<priority>` or `<changefreq>` tags added to sitemap entries — Google ignores them per plan specification.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added GET /humans.txt Express route instead of relying on static client/dist serving**
- **Found during:** Task 1 (inserting routes into app.js)
- **Issue:** The plan stated "humans.txt already exists (client/public/humans.txt is confirmed present)" but `client/dist/` is gitignored. The static middleware serves `client/dist/`, so `humans.txt` would not be found in CI without building the client first.
- **Fix:** Added a dedicated `GET /humans.txt` Express route with `res.sendFile` pointing to `client/public/humans.txt`
- **Files modified:** `server/app.js`
- **Verification:** `GET /humans.txt` test passes GREEN
- **Committed in:** `426eb7b` (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Auto-fix necessary for CI correctness. No scope creep.

## Issues Encountered

None beyond the auto-fixed deviation above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 9 SEO routes fully implemented and tested
- Phase 10 (server stats, Discord DM fix, title screen fix) can proceed

---
*Phase: 09-seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc*
*Completed: 2026-03-16*
