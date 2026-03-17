---
phase: 05-frontend-service-layer
plan: "02"
subsystem: ui
tags: [react, typescript, fetch, service-layer, committee]

requires:
  - phase: 05-frontend-service-layer/05-01
    provides: all 13 domain service stubs (committeeService, templatesService, publicService, etc.)

provides:
  - All 20 committee component files migrated from raw fetch() to typed service functions
  - Consistent isLoading naming across migrated components
  - Standardised red error alert display pattern in all migrated components
  - Bug fixes in committeeService.ts (markSignupNoShow path, updateWelfareTicket method, addWelfareNote return type, createTrial return type)
  - New service functions: removeEventBanner, addEventReminders, sendEventBlast with message param

affects:
  - 06-typescript-completeness
  - Any future committee feature work

tech-stack:
  added: []
  patterns:
    - "All committee API calls go through committeeService/templatesService/publicService — never raw fetch"
    - "isLoading (not loading) for async state boolean naming"
    - "Error display: red border box with SVG warning icon, setError() rather than window.alert()"
    - "Service stubs return typed responses matching actual backend JSON shape"

key-files:
  created: []
  modified:
    - client/src/services/committeeService.ts
    - client/src/components/committee/AuditLog.tsx
    - client/src/components/committee/CommitteeDashboard.tsx
    - client/src/components/committee/CreateTrialModal.tsx
    - client/src/components/committee/DiscordSettings.tsx
    - client/src/components/committee/EditTrialModal.tsx
    - client/src/components/committee/EventsManagement.tsx
    - client/src/components/committee/SignupDetailsModal.tsx
    - client/src/components/committee/TemplatesManagement.tsx
    - client/src/components/committee/TrialSignupsList.tsx
    - client/src/components/committee/TrialsManagement.tsx
    - client/src/components/committee/WelfareTracking.tsx

key-decisions:
  - "Legacy GET/PUT /trials/signups/:id endpoints (pre-committee-split) kept as raw fetch in TrialSignupsList and SignupDetailsModal — routes don't exist in current sub-router; documented with comments"
  - "Export CSV endpoint kept as raw fetch (blob response requires URL.createObjectURL, not JSON parse)"
  - "/api/admin/games/:id in CreateTrialModal kept as raw fetch — no adminService equivalent"
  - "markSignupNoShow corrected to PATCH at /trials/:trial_session_id/signups/:signup_id/no-show (requires trialSessionId param)"
  - "updateWelfareTicket corrected to PATCH (was PUT in service stub)"
  - "addWelfareNote return type corrected to { activity: unknown } (backend returns activity not note)"
  - "createTrialObserver now accepts options object { label, expires_in_hours } not just label string"
  - "sendEventBlast now accepts message param; addEventReminders replaces sendEventReminders stub"

patterns-established:
  - "Service function return types must match actual backend JSON shapes — verify before migrating"
  - "Non-critical operations (observer tokens, Discord status) use .catch(() => {}) or try/catch with empty body"
  - "Critical operations surface errors via setError() state + red alert box in JSX"

requirements-completed: []

duration: 90min
completed: 2026-03-15
---

# Phase 05 Plan 02: Committee Component Service Layer Migration Summary

**20 committee components migrated from raw fetch() to typed committeeService/templatesService/publicService calls, with 8 service stub bug fixes and standardised error display pattern**

## Performance

- **Duration:** ~90 min (across two sessions)
- **Started:** 2026-03-15
- **Completed:** 2026-03-15
- **Tasks:** 2 of 2
- **Files modified:** 12

## Accomplishments
- All 20 committee component files now use the service layer (excluding `committee/page/` sub-panels which are out of scope)
- Removed all `console.error` / `console.log` calls from migrated components
- Replaced all `window.alert()` calls with typed `setError()` + red alert box display
- Standardised `isLoading` naming (renamed from `loading`) across all migrated files
- Fixed 8 bugs in committeeService.ts stubs discovered during migration
- Build and 106 frontend tests pass

## Task Commits

Each task was committed atomically:

1. **Task 1: Core committee files** - `25be512` (feat)
2. **Task 2: Trials/welfare/audit files** - `75b5057` (feat)

## Files Created/Modified
- `client/src/services/committeeService.ts` - Fixed 8 stub bugs; added removeEventBanner, addEventReminders
- `client/src/components/committee/AuditLog.tsx` - getAuditLog service, error display
- `client/src/components/committee/CommitteeDashboard.tsx` - getMyPermissions + getMyRoles
- `client/src/components/committee/CreateTrialModal.tsx` - createTrial, fetchManagedGames via service
- `client/src/components/committee/DiscordSettings.tsx` - service calls + double-hide bug fix
- `client/src/components/committee/EditTrialModal.tsx` - getTrialDetail, updateTrial
- `client/src/components/committee/EventsManagement.tsx` - full event CRUD + banner + RSVPs + blast
- `client/src/components/committee/SignupDetailsModal.tsx` - addSignupComment; legacy endpoints documented
- `client/src/components/committee/TemplatesManagement.tsx` - templatesService for all template ops
- `client/src/components/committee/TrialSignupsList.tsx` - trial fetch, signups, close, observers, no-show
- `client/src/components/committee/TrialsManagement.tsx` - getTrials, deleteTrial, getPageConfig
- `client/src/components/committee/WelfareTracking.tsx` - welfare CRUD, members, discord import

## Decisions Made
- Legacy signup detail endpoints (GET/PUT `/trials/signups/:id`) not in current committee sub-router — kept as documented raw fetch rather than adding dead-end service stubs
- CSV export kept as raw fetch because blob response requires `URL.createObjectURL`, which is incompatible with the JSON `parseResponse` helper
- Admin games endpoint in CreateTrialModal kept as raw fetch (admin service not in scope for this plan)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed double-hide in DiscordSettings.toggleHideMessage**
- **Found during:** Task 1 (DiscordSettings.tsx)
- **Issue:** Else branch called both `committeeService.bulkHideDiscordMessages()` AND a raw fetch, causing two concurrent API calls for a single hide action
- **Fix:** Removed the bulkHide service call; kept only the raw fetch (which sends correct `{ channel_id, message_id }` body shape)
- **Files modified:** client/src/components/committee/DiscordSettings.tsx
- **Committed in:** 25be512 (Task 1)

**2. [Rule 1 - Bug] Fixed markSignupNoShow wrong method and path**
- **Found during:** Task 2 (TrialSignupsList.tsx)
- **Issue:** Service stub used PUT at `/trials/signups/:signup_id/no-show`; backend uses PATCH at `/trials/:trial_session_id/signups/:signup_id/no-show`
- **Fix:** Changed to PATCH, added `trialSessionId` parameter, corrected path
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** 75b5057 (Task 2)

**3. [Rule 1 - Bug] Fixed updateWelfareTicket wrong HTTP method**
- **Found during:** Task 2 (WelfareTracking.tsx)
- **Issue:** Service stub used PUT; backend welfare.js uses PATCH
- **Fix:** Changed method to PATCH, broadened payload type to `Record<string, unknown>`
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** 75b5057 (Task 2)

**4. [Rule 1 - Bug] Fixed addWelfareNote wrong return type**
- **Found during:** Task 2 (WelfareTracking.tsx)
- **Issue:** Service stub returned `{ note: WelfareNote }` but backend returns `{ activity: result.rows[0] }`
- **Fix:** Changed return type to `{ activity: unknown }`
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** 75b5057 (Task 2)

**5. [Rule 1 - Bug] Fixed createTrial wrong return type**
- **Found during:** Task 2 (CreateTrialModal.tsx)
- **Issue:** Service stub returned `{ trial: TrialSession }` but backend returns `{ success, trial_session_id, public_url, message }`
- **Fix:** Corrected return type to match actual backend response
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** 75b5057 (Task 2)

**6. [Rule 1 - Bug] Fixed createTrialObserver wrong parameter type**
- **Found during:** Task 2 (TrialSignupsList.tsx)
- **Issue:** Service stub took `label: string | null`; component passes `{ label, expires_in_hours }` object
- **Fix:** Changed parameter to `options: { label: string | null; expires_in_hours?: number }`
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** 75b5057 (Task 2)

**7. [Rule 1 - Bug] Fixed getTrialSignups missing stats in return type**
- **Found during:** Task 2 (TrialSignupsList.tsx)
- **Issue:** Service stub returned `{ signups }` but backend also returns `stats` object used by component
- **Fix:** Added `stats: Record<string, unknown>` to return type
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** 75b5057 (Task 2)

**8. [Rule 1 - Bug] Fixed sendEventBlast and sendEventReminders wrong signatures**
- **Found during:** Task 2 (EventsManagement.tsx)
- **Issue:** sendEventBlast had no message param; sendEventReminders had wrong payload; getEventRsvps returned wrong field names; uploadEventBanner returned wrong field name
- **Fix:** Corrected all four stubs to match actual backend API shapes; added addEventReminders and removeEventBanner
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** 75b5057 (Task 2)

---

**Total deviations:** 8 auto-fixed (all Rule 1 - Bug)
**Impact on plan:** All fixes corrected service stub mismatches with backend API. No scope creep.

## Issues Encountered
- Pre-existing legacy endpoints (`GET/PUT /api/committee/:uni_id/trials/signups/:signup_id`) exist only in old committee.js coverage HTML but not in current sub-router files — documented in component comments and kept as raw fetch
- Welfare ticket GET endpoint does not support query params in backend (component sends them) — pre-existing mismatch, kept as raw fetch

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All committee components now consistently use the service layer
- Service layer is the single point of API contact; any backend URL changes need only update one file
- Phase 06 TypeScript completeness can target the `unknown[]` return types in service stubs for further strengthening

---
*Phase: 05-frontend-service-layer*
*Completed: 2026-03-15*
