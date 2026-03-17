---
phase: 10-server-stats-on-admin-page-investigating-discord-dm-notifications-not-working-investigating-title-screen-coinciding-with-the-task-bar-on-some-displays
plan: "03"
subsystem: api, ui
tags: [discord, notify-unsigned, PLATFORM_URL, bulk-query, homepage, mobile, svh]

# Dependency graph
requires:
  - phase: 10-01
    provides: failing RED tests for PLATFORM_URL assertion in notify-unsigned and server stats shape

provides:
  - notify-unsigned endpoint uses PLATFORM_URL env var with improved DM message copy
  - notify-unsigned uses single bulk ANY($1) query instead of N+1 per-member queries
  - Homepage hero section clears fixed Navbar on all viewport heights
  - Homepage uses 100svh to exclude mobile browser chrome from viewport calculation

affects: [discord-integration, Homepage]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Bulk DB query pattern: collect IDs in Phase A, single ANY($1) in Phase B, process with Set in Phase C"
    - "SVH viewport unit: min-h-[100svh] instead of min-h-screen for mobile browser chrome awareness"

key-files:
  created: []
  modified:
    - server/routes/discord-integration.js
    - client/src/components/Homepage.jsx

key-decisions:
  - "Use PLATFORM_URL (not SITE_URL) as the canonical platform URL in Discord DM messages"
  - "Fallback URL changed from esports-hub.com to sneakyunihub.com to match platform branding"
  - "Outer homepage wrapper also updated to min-h-[100svh] for consistency with hero section"
  - "Use roleNames map (from DB) for roleName in DM, not member.roles.cache — more reliable"

patterns-established:
  - "Three-phase bulk query pattern for iterating over external collections with DB lookups: collect → bulk-query → process"

requirements-completed: []

# Metrics
duration: 6min
completed: 2026-03-16
---

# Phase 10 Plan 03: Discord DM Fix + Homepage Hero Fix Summary

**Fixed Discord notify-unsigned PLATFORM_URL bug and N+1 query, and fixed homepage hero overlapping fixed Navbar on short desktop displays using 100svh**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-16T21:42:45Z
- **Completed:** 2026-03-16T21:49:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Discord notify-unsigned DM messages now contain the correct platform URL (PLATFORM_URL env var, not SITE_URL)
- DM copy improved to include platform name and clearer call-to-action
- N+1 per-member DB query loop replaced with single bulk `ANY($1)` query
- Added early-return guard for empty targetMembers list to avoid empty-array ANY($1) edge case
- Homepage hero section uses `min-h-[100svh]` to prevent overlap with mobile browser chrome
- `md:py-0` removed so `pt-24` navbar clearance is preserved on all desktop viewport sizes

## Task Commits

Each task was committed atomically:

1. **Task 1: PLATFORM_URL substitution + bulk query in notify-unsigned** - `d2cf147` (fix)
2. **Task 2: Hero section navbar clearance and mobile viewport height** - `82d2903` (fix)

**Plan metadata:** (final docs commit — see below)

## Files Created/Modified
- `server/routes/discord-integration.js` - PLATFORM_URL fallback, bulk ANY($1) query, improved DM copy
- `client/src/components/Homepage.jsx` - min-h-[100svh] on outer wrapper and hero section, md:pt-24 instead of md:py-0

## Decisions Made
- Used `roleNames` map (populated from DB committee roles query) instead of `member.roles.cache.get()?.name` for the DM role name — more reliable since it comes from the already-fetched DB data
- Fallback URL updated from `https://esports-hub.com` to `https://sneakyunihub.com` to match platform branding
- Outer `<div>` wrapper also updated to `min-h-[100svh]` for consistency with hero section

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- Full backend test suite shows intermittent failures when run consecutively — this is a pre-existing environment limitation (schema teardown race condition). Individual test files pass cleanly; discord tests specifically: 16/16 pass.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Phase 10 Bug fixes complete (Plans 01-03): server stats API, Discord PLATFORM_URL fix, homepage hero fix
- Plan 10-04 (human verification checkpoint) is ready — visual verification of homepage hero on short displays
