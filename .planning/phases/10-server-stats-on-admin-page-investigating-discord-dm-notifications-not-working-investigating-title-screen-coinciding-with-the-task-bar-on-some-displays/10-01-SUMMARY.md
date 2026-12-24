---
phase: 10-server-stats-on-admin-page-investigating-discord-dm-notifications-not-working-investigating-title-screen-coinciding-with-the-task-bar-on-some-displays
plan: "01"
subsystem: testing
tags: [vitest, supertest, admin, discord, server-stats, tdd]

# Dependency graph
requires:
  - phase: 07-test-coverage
    provides: test infrastructure (createTestApp, factories.js, discordRoutes.test.js)
provides:
  - Failing RED stub tests for GET /api/admin/server-stats (401 + shape assertions)
  - Updated notify-unsigned test asserting PLATFORM_URL in Discord DM message
affects:
  - plan 10-02 (must implement server-stats endpoint to turn tests GREEN)
  - plan 10-03 (must fix PLATFORM_URL in discord-integration.js to turn test GREEN)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Wave 0 stub pattern: write failing tests before implementation so each subsequent plan has a red test to turn green"

key-files:
  created: []
  modified:
    - server/tests/app/adminRoutes.test.js
    - server/tests/app/discordRoutes.test.js

key-decisions:
  - "Unauthenticated server-stats test uses ctx.app (module-level app); authenticated shape test creates inline authed app and cleans up pool - matches existing adminRoutes.test.js convention"
  - "PLATFORM_URL assertion uses fallback: process.env.PLATFORM_URL || 'sneakyunihub.com' to handle missing env var in test environments"
  - "Discord mock uses real test DB (no db.query mocking) - mock member 'user-missing' has no matching discord_id in DB so triggers the notify path"

patterns-established:
  - "Wave 0 stubs: RED tests written before implementation. Plan 10-02 turns server-stats GREEN; plan 10-03 turns PLATFORM_URL GREEN"

requirements-completed: []

# Metrics
duration: 2min
completed: 2026-03-16
---

# Phase 10 Plan 01: Wave 0 Test Stubs Summary

**Failing RED test stubs added for server-stats endpoint shape and Discord DM PLATFORM_URL fix, establishing test contracts for Wave 1 implementations**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-16T21:38:15Z
- **Completed:** 2026-03-16T21:40:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Added `Server Stats` describe block to adminRoutes.test.js with 401 (unauthenticated) and 200 shape tests
- Updated `notifies unsigned members` test in discordRoutes.test.js with `toHaveBeenCalledWith(stringContaining(PLATFORM_URL))` assertion
- Confirmed 76 previously passing tests remain GREEN; 2 new stubs are RED as expected

## Task Commits

Each task was committed atomically:

1. **Task 1: Add server-stats stub tests to adminRoutes.test.js** - `3155681` (test)
2. **Task 2: Update notify-unsigned test to assert PLATFORM_URL** - `05b9148` (test)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `server/tests/app/adminRoutes.test.js` - Added Server Stats describe block (2 test cases: 401 rejection, 200 shape with process/memory/cpu/disk/backups properties)
- `server/tests/app/discordRoutes.test.js` - Added `toHaveBeenCalledWith(stringContaining(PLATFORM_URL || 'sneakyunihub.com'))` assertion to notify-unsigned test

## Decisions Made
- The 401 test for server-stats actually PASSES already (admin middleware correctly blocks unauthenticated requests). Only the 200 shape test fails RED. This is acceptable — the endpoint path is registered but returns an empty object (`{}`), not the expected structure.
- `PLATFORM_URL` fallback set to `'sneakyunihub.com'` to match project branding from MEMORY.md.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- The plan expected both server-stats tests to fail with 404, but the unauthenticated test actually passes (returns 401 from admin middleware). This is a minor difference from the spec but the RED state is still satisfied: the authenticated shape test correctly fails because the endpoint returns `{}` instead of the expected structure. The test contract is correctly established.

## Next Phase Readiness
- Plan 10-02 must implement `GET /api/admin/server-stats` returning `{process, memory, cpu, disk, backups}` shape to turn the failing shape test GREEN
- Plan 10-03 must update `discord-integration.js` to use `PLATFORM_URL` instead of `SITE_URL` in the DM message to turn the PLATFORM_URL assertion GREEN

---
*Phase: 10-server-stats-on-admin-page-investigating-discord-dm-notifications-not-working-investigating-title-screen-coinciding-with-the-task-bar-on-some-displays*
*Completed: 2026-03-16*

## Self-Check: PASSED

- FOUND: server/tests/app/adminRoutes.test.js
- FOUND: server/tests/app/discordRoutes.test.js
- FOUND: 10-01-SUMMARY.md
- FOUND: commit 3155681
- FOUND: commit 05b9148
