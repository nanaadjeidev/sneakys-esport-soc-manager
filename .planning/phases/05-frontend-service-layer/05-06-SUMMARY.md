---
phase: 05-frontend-service-layer
plan: 06
subsystem: ui
tags: [react, typescript, userService, settingsService, notificationsService, authService, committeeService, publicService]

# Dependency graph
requires:
  - phase: 05-frontend-service-layer
    provides: "All typed service modules (userService, settingsService, notificationsService, authService, committeeService, publicService) created in 05-01"

provides:
  - "UserProfilePage.tsx: zero raw fetch calls, uses userService for all operations"
  - "UserHoverCard.tsx: uses userService.getUserProfile with null guard"
  - "SettingsPage.tsx: renamed from .jsx, uses settingsService/notificationsService/authService"
  - "Navbar.tsx: renamed from .jsx, uses notificationsService/committeeService"
  - "userService updated: correct backend field names (rank_label, role_label, main_character_ids, full_page, headline)"
  - "settingsService updated: updateHideFromMemberList, updateEmail/Push/DiscordNotificationPreferences"
  - "notificationsService updated: correct response shapes (unread_count, public_key)"
  - "authService updated: UniversityNotFoundError class, correct joinOpenUniversity body, full VerifyCodeResponse"

affects: [any future feature touching user profiles, settings, notifications, or navbar]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Service layer fully replaces raw fetch in high-visibility components (Navbar on every page load)"
    - "UniversityNotFoundError custom error class preserves domain-specific errorType from backend"
    - "GameProfilePayload corrected to match backend schema (rank_label not rank, character_ids not main_character_ids)"

key-files:
  created:
    - "client/src/pages/SettingsPage.tsx"
    - "client/src/components/Navbar.tsx"
  modified:
    - "client/src/pages/UserProfilePage.tsx"
    - "client/src/components/shared/UserHoverCard.tsx"
    - "client/src/services/userService.ts"
    - "client/src/services/settingsService.ts"
    - "client/src/services/notificationsService.ts"
    - "client/src/services/authService.ts"

key-decisions:
  - "GameProfilePayload field names corrected to match backend: rank_label/role_label/main_character_ids/tracker_url (service had incorrect rank/ign/role/character_ids)"
  - "SpotlightPayload normalised: service now sends 'headline' field to backend (was sending 'spotlight_headline')"
  - "updateProfileBgFullPage corrected to send 'full_page' (was 'profile_bg_full_page') to match server Zod schema"
  - "UniversityNotFoundError added to authService to preserve UNIVERSITY_NOT_FOUND errorType through service boundary"
  - "NotificationCountResponse changed from {count} to {unread_count} (matches server response)"
  - "Navbar committee status check: getMyPermissions from committeeService (no raw fetch remaining)"
  - "SettingsPage and Navbar .jsx files deleted; .tsx replacements are canonical"

requirements-completed: [ARCH-02]

# Metrics
duration: 45min
completed: 2026-03-15
---

# Phase 5 Plan 6: User/Settings/Navbar Service Migration Summary

**UserProfilePage (16 calls), UserHoverCard, SettingsPage (12 calls), and Navbar (6 calls) migrated to typed services with 8 backend API contract bugs fixed along the way**

## Performance

- **Duration:** ~45 min
- **Started:** 2026-03-15T18:30:00Z
- **Completed:** 2026-03-15T18:45:00Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments
- Eliminated ~35 raw fetch calls from high-visibility files (Navbar runs on every page load)
- Renamed SettingsPage.jsx and Navbar.jsx to .tsx with full TypeScript types on all state variables
- Discovered and fixed 8 backend API contract mismatches in existing service stubs (field names, response shapes)
- Settings page now shows proper error state instead of silently failing on load
- UserHoverCard null-guards against 404 profiles (profile not found = card doesn't render)

## Task Commits

Each task was committed atomically:

1. **Task 1: Migrate UserProfilePage and UserHoverCard to userService** - `dd8aba8` (feat)
2. **Task 2: Migrate SettingsPage and Navbar; rename to .tsx** - `50eb76a` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `client/src/pages/UserProfilePage.tsx` - All fetch calls replaced with userService/publicService; isLoading naming
- `client/src/components/shared/UserHoverCard.tsx` - fetch replaced with userService.getUserProfile; null guard
- `client/src/pages/SettingsPage.tsx` - New file (replaces .jsx); all service calls, TypeScript types, proper error state
- `client/src/components/Navbar.tsx` - New file (replaces .jsx); notificationsService + committeeService
- `client/src/services/userService.ts` - Added uploadBannerImage, removeBannerImage, uploadProfileBg, removeProfileBg; fixed GameProfilePayload, SpotlightPayload, updateProfileBgFullPage, GameProfile, UserProfile, UserPrivateProfile interfaces
- `client/src/services/settingsService.ts` - Added updateHideFromMemberList, updateEmailNotificationPreferences, updatePushNotificationPreferences, updateDiscordNotificationPreferences
- `client/src/services/notificationsService.ts` - Fixed NotificationCountResponse (unread_count), NotificationsResponse (added unread_count), PushSubscriptionKeyResponse (public_key), createPushSubscription signature
- `client/src/services/authService.ts` - Added UniversityNotFoundError, fixed joinOpenUniversity body fields, expanded VerifyCodeResponse

## Decisions Made
- GameProfilePayload field names corrected to match backend schema (was `rank/ign/role/character_ids`, now `rank_label/role_label/main_character_ids`)
- SpotlightPayload normalised: service now sends `headline` not `spotlight_headline` to match backend Zod schema
- `updateProfileBgFullPage` corrected to send `{ full_page }` (server expects this, not `{ profile_bg_full_page }`)
- `UniversityNotFoundError` class added to preserve UNIVERSITY_NOT_FOUND errorType through the service boundary
- Navbar committee check uses `getMyPermissions` from committeeService — last raw fetch eliminated

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed 8 backend API contract mismatches in service stubs**
- **Found during:** Task 1 and Task 2
- **Issue:** Existing service stubs had incorrect field names vs what the server actually expects/returns: GameProfilePayload (rank/ign/role vs rank_label/role_label), SpotlightPayload (spotlight_headline vs headline), updateProfileBgFullPage ({profile_bg_full_page} vs {full_page}), NotificationCountResponse ({count} vs {unread_count}), PushSubscriptionKeyResponse ({key} vs {public_key}), joinOpenUniversity body ({uniId, universityEmail} vs {uni_id, personal_email}), createPushSubscription signature
- **Fix:** Updated all affected service functions and interfaces to match actual backend Zod schemas
- **Files modified:** userService.ts, notificationsService.ts, authService.ts
- **Verification:** Tests pass; field names verified against server route files
- **Committed in:** dd8aba8 and 50eb76a

---

**Total deviations:** 1 category, 8 individual fixes (all Rule 1 — existing bugs in service stubs)
**Impact on plan:** All fixes essential for correctness — service calls would have silently sent wrong fields to backend. No scope creep.

## Issues Encountered
- UserPrivateProfile interface was missing `real_name` field — the field exists in the API response but wasn't in the type definition. Added to enable EditModal to pre-fill real name correctly.
- UserProfile interface was missing `show_real_name` — added since updateMyProfile sends it.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All 4 high-visibility files now use typed services
- Service contract bugs are now fixed — prevents silent failures in production
- Phase 05-07 can proceed with remaining files

---
*Phase: 05-frontend-service-layer*
*Completed: 2026-03-15*
