---
phase: 05-frontend-service-layer
plan: 01
subsystem: ui
tags: [typescript, eslint, fetch, service-layer, api]

requires: []
provides:
  - "client/src/services/ directory with 14 typed service files"
  - "parseResponse<T> utility and four typed error classes in api.ts"
  - "ESLint 9.x flat config with fetch-ban rule for non-service files"
  - "trialsSocketService.ts re-exports useTrialSocket + TrialSocketEvents const"
affects:
  - "05-frontend-service-layer (all subsequent wave plans)"
  - "06-typescript-completeness"

tech-stack:
  added:
    - "eslint ^9.x (flat config format)"
    - "@eslint/js"
    - "@typescript-eslint/eslint-plugin"
    - "@typescript-eslint/parser"
  patterns:
    - "parseResponse<T>: single shared response handler — returns null for 404, throws typed errors for 400/401/403/422/500+"
    - "Service file per domain: one file per frontend domain under client/src/services/"
    - "credentials: include on all authenticated endpoints; omitted on public endpoints"
    - "FormData uploads: no Content-Type header set (browser sets multipart boundary)"
    - "TrialSocketEvents as const object (not enum) for tree-shakeable event names"

key-files:
  created:
    - "client/src/services/api.ts"
    - "client/src/services/authService.ts"
    - "client/src/services/userService.ts"
    - "client/src/services/settingsService.ts"
    - "client/src/services/notificationsService.ts"
    - "client/src/services/committeeService.ts"
    - "client/src/services/committeePageService.ts"
    - "client/src/services/scrimsService.ts"
    - "client/src/services/teamsService.ts"
    - "client/src/services/trialsService.ts"
    - "client/src/services/adminService.ts"
    - "client/src/services/publicService.ts"
    - "client/src/services/templatesService.ts"
    - "client/src/services/trialsSocketService.ts"
    - "client/src/tests/services/api.test.ts"
    - "client/eslint.config.js"
  modified:
    - "client/package.json (eslint devDependencies added)"

key-decisions:
  - "committeeService split from committeePageService: page builder, achievements, events, articles go to committeePageService to keep committeeService manageable"
  - "trialsSocketService.ts is a thin re-export only — UseTrialSocketOptions/UseTrialSocketReturn types were internal to useTrialSocket.ts and not exported, so only useTrialSocket hook and TrialSocketEvents const are exported"
  - "404 returns null from parseResponse<T>, not throws NotFoundError — resource-not-found is a valid state for profile pages"

patterns-established:
  - "Pattern: parseResponse<T> — all service functions wrap fetch() + parseResponse; never return raw Response"
  - "Pattern: ESLint fetch-ban — no-restricted-globals 'fetch' in src/**/*.{ts,tsx,js,jsx} excluding src/services/**"
  - "Pattern: Domain service files — one file per API domain, types co-located in service file"

requirements-completed:
  - ARCH-02

duration: 35min
completed: 2026-03-15
---

# Phase 05 Plan 01: Service Layer Foundation Summary

**14 typed service files in client/src/services/ — parseResponse<T> with four typed error classes, domain stubs for all 319 fetch call targets, ESLint 9.x fetch-ban enforcement**

## Performance

- **Duration:** ~35 min
- **Started:** 2026-03-15T14:48:00Z
- **Completed:** 2026-03-15T14:57:00Z
- **Tasks:** 3
- **Files modified:** 16 created + 2 modified (package.json, package-lock.json)

## Accomplishments

- Created parseResponse<T> foundation with four typed error classes (AuthError, ValidationError, NotFoundError, ServerError), all verified with 9 unit tests using TDD (RED then GREEN)
- Created 13 typed domain service stubs covering all API domains: auth, user, settings, notifications, scrims, teams, trials, templates, public, admin, committee (split into committeeService + committeePageService), and trialsSocketService
- Installed ESLint 9.x with TypeScript plugin and flat config enforcing fetch-ban in all non-service files; services/ directory is allowed

## Task Commits

1. **Task 1: Create services/api.ts and api.test.ts** - `5b697eb` (feat + test, TDD)
2. **Task 2: Create all 12 domain service stubs + trialsSocketService** - `1086dc2` (feat)
3. **Task 3: Install ESLint and create fetch-ban config** - `939b4db` (chore)

## Files Created/Modified

- `client/src/services/api.ts` - parseResponse<T> + AuthError, ValidationError, NotFoundError, ServerError
- `client/src/tests/services/api.test.ts` - 9 unit tests for parseResponse<T> and all error classes
- `client/src/services/authService.ts` - /api/auth/* (login, logout, verify, open-universities, discord-guilds)
- `client/src/services/userService.ts` - /api/users/* (profile, game-profile, banner/bg/accent uploads, spotlight)
- `client/src/services/settingsService.ts` - /api/settings/* (CRUD, privacy, active-university)
- `client/src/services/notificationsService.ts` - /api/notifications/* (count, list, mark-read, push subscription)
- `client/src/services/scrimsService.ts` - /api/scrims/* (board, apply, request, invite, result, confirm, dispute)
- `client/src/services/teamsService.ts` - /api/teams/* (get, logo upload/delete, description, report)
- `client/src/services/trialsService.ts` - /api/trials/public/* and /api/trials/games/* (signup, characters, ranks)
- `client/src/services/templatesService.ts` - /api/templates/* (CRUD, favourite, export, import, report)
- `client/src/services/publicService.ts` - /api/university/*, /api/stats, /api/games (profile, teams, events, articles, achievements, committee, rsvp, report)
- `client/src/services/adminService.ts` - /api/admin/* (users, universities, games, teams, templates, reports, logs, backups, committee-roles)
- `client/src/services/committeeService.ts` - /api/committee/* core (members, roles, teams, categories, tasks, trials, welfare, discord, events, handover, audit-log)
- `client/src/services/committeePageService.ts` - /api/committee/*/page/* (config, sections, achievements, events, articles, image upload)
- `client/src/services/trialsSocketService.ts` - TrialSocketEvents const + re-export of useTrialSocket hook
- `client/eslint.config.js` - ESLint 9.x flat config with fetch-ban rule

## Decisions Made

- committeeService split from committeePageService to keep file sizes manageable — page builder/content management goes to committeePageService
- trialsSocketService.ts is thin re-export only — UseTrialSocketOptions/UseTrialSocketReturn are internal (unexported) in useTrialSocket.ts, so only the hook and TrialSocketEvents const are exported
- 404 returns null from parseResponse (not throws) — resource-not-found is a valid state for profile pages

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None — all tasks completed without blockers.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- Service layer foundation complete. All 14 typed service files exist in client/src/services/
- ESLint fetch-ban installed and running — will flag violations as Wave 1+ migration plans migrate callers
- Wave 1 (committeeService migration, ~143 fetch calls) is next — all stubs are ready to receive callers
- TypeScript reports zero errors in services/ directory

---
*Phase: 05-frontend-service-layer*
*Completed: 2026-03-15*
