---
phase: 05-frontend-service-layer
plan: 08
subsystem: ui
tags: [react, typescript, fetch, service-layer, eslint, testing]

# Dependency graph
requires:
  - phase: 05-frontend-service-layer
    provides: plans 05-02 through 05-07 service stubs and component migrations
provides:
  - Zero raw fetch calls outside client/src/services/ (verified by grep and ESLint)
  - BotNotInGuildError class for bot-not-in-guild 4xx responses
  - DiscordChannelMap interface matching actual server response shape
  - Trial live management service stubs (11 endpoints)
  - Fixed rsvpEvent signature (status: 'going'|'tentative'|null)
  - Corrected return types for createDiscordCategory, createDiscordStagingVoice, createDiscordAnnouncementsChannel
  - submitWelfareConcern, reportMatchResult, getDashboard, getAdminGame, importTemplateData, createTemplateRaw
affects:
  - future phases that extend committee trial flow or Discord integration

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "BotNotInGuildError: read raw response before parseResponse when API error body contains data needed at throw site"
    - "DiscordChannelMap: typed to actual server shape not assumed shape"
    - "rsvpEvent null-as-DELETE pattern: null status triggers DELETE, string status triggers POST"

key-files:
  created: []
  modified:
    - client/src/services/committeeService.ts
    - client/src/services/publicService.ts
    - client/src/services/adminService.ts
    - client/src/services/templatesService.ts
    - client/src/services/userService.ts
    - client/src/pages/DashboardPage.jsx
    - client/src/pages/UniversityProfilePage.tsx
    - client/src/components/TrialsPage.tsx
    - client/src/components/SaveTeamsModal.tsx
    - client/src/components/PlayerDetailModal.tsx
    - client/src/components/committee/CreateTrialModal.tsx
    - client/src/components/committee/DiscordSettings.tsx
    - client/src/components/committee/PreTrialPage.tsx
    - client/src/components/committee/SignupDetailsModal.tsx
    - client/src/components/committee/TrialSignupsList.tsx
    - client/src/components/committee/WelfareTracking.tsx
    - client/src/components/templates/TemplateBoardPage.tsx
    - client/src/components/university/sections/EventsFeedSection.tsx

key-decisions:
  - "BotNotInGuildError thrown before parseResponse: parseResponse discards 4xx body, but inviteUrl must be available at catch site — read raw response first, check for bot_not_in_guild, throw typed error with URL"
  - "DiscordChannelMap added: getDiscordChannels was typed as {channels: DiscordChannel[]} but server actually returns {categories, voiceChannels, textChannels, forumChannels, usedCategoryIds} — fixed to match real shape"
  - "rsvpEvent null-as-DELETE: server has two separate endpoints (POST with status, DELETE with no body) — null parameter maps to DELETE, string maps to POST"
  - "createTemplateRaw added alongside createTemplate: server uses snake_case payload {template_name, custom_role_config} but existing createTemplate used different field names — added raw variant to avoid breaking existing usage"
  - "FocalPointPicker.tsx 0% coverage is pre-existing: verified via git stash; not introduced by this phase"

patterns-established:
  - "Read raw response before parseResponse when error body contains data needed at call site (BotNotInGuildError pattern)"

requirements-completed:
  - ARCH-02

# Metrics
duration: 180min
completed: 2026-03-15
---

# Phase 05 Plan 08: Final Verification — Service Layer Migration Complete

**29 remaining raw fetch calls auto-migrated across 13 files; service layer verified clean by grep, ESLint, and 106 passing tests**

## Performance

- **Duration:** ~180 min (continuation session)
- **Started:** 2026-03-15T17:00:00Z
- **Completed:** 2026-03-15T19:19:20Z
- **Tasks:** 1 complete (Task 2 is checkpoint:human-verify — awaiting sign-off)
- **Files modified:** 18

## Accomplishments

- Discovered and migrated 29 remaining raw fetch calls that plans 05-02 through 05-07 had not yet addressed
- Extended 5 service files with 15+ new typed functions and corrected return types
- ESLint fetch-ban reports 0 violations across all non-service source files
- grep for raw fetch outside services/ returns 0 matches
- 106 frontend tests passing

## Task Commits

Each task was committed atomically:

1. **Task 1: Run exhaustive verification sweep** - `ad5a2fe` (feat)

## Files Created/Modified

- `client/src/services/committeeService.ts` - Added BotNotInGuildError, DiscordChannelMap, trial live management stubs, fixed Discord return types
- `client/src/services/publicService.ts` - Fixed rsvpEvent signature, added submitWelfareConcern, reportMatchResult
- `client/src/services/adminService.ts` - Added getAdminGame with AdminGameDetail interface
- `client/src/services/templatesService.ts` - Added importTemplateData, createTemplateRaw with RawCreateTemplatePayload
- `client/src/services/userService.ts` - Added getDashboard
- `client/src/pages/DashboardPage.jsx` - Migrated dashboard fetch, RSVP calls, notifications mark-read
- `client/src/pages/UniversityProfilePage.tsx` - Migrated welfare concern form submission
- `client/src/components/TrialsPage.tsx` - Migrated trial session, summon, lobby, teams, round, finish, close calls
- `client/src/components/SaveTeamsModal.tsx` - Migrated saveTeams call
- `client/src/components/PlayerDetailModal.tsx` - Migrated signup fetch and comment submission
- `client/src/components/committee/CreateTrialModal.tsx` - Migrated game config fetch, template save
- `client/src/components/committee/DiscordSettings.tsx` - Migrated linkGuild with BotNotInGuildError, hideMessage
- `client/src/components/committee/PreTrialPage.tsx` - Migrated pre-trial data, start trial, Discord channel operations
- `client/src/components/committee/SignupDetailsModal.tsx` - Migrated signup detail fetch and update
- `client/src/components/committee/TrialSignupsList.tsx` - Migrated CSV export, rating commit, quick status
- `client/src/components/committee/WelfareTracking.tsx` - Migrated welfare tickets fetch
- `client/src/components/templates/TemplateBoardPage.tsx` - Migrated file-based template import
- `client/src/components/university/sections/EventsFeedSection.tsx` - Migrated RSVP calls

## Decisions Made

- BotNotInGuildError thrown before parseResponse: parseResponse discards 4xx bodies, but inviteUrl must be readable at the catch site
- DiscordChannelMap typed to actual server response shape (not assumed stub shape)
- rsvpEvent null-as-DELETE: two distinct server endpoints unified into one typed function
- createTemplateRaw added alongside existing createTemplate to avoid breaking existing usages while handling snake_case endpoint

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] 29 raw fetch calls remained after plans 05-02 through 05-07**
- **Found during:** Task 1 (exhaustive verification sweep)
- **Issue:** Plans 05-02 to 05-07 had not migrated fetch calls in DashboardPage, TrialsPage, SaveTeamsModal, PlayerDetailModal, CreateTrialModal, DiscordSettings, PreTrialPage, SignupDetailsModal, TrialSignupsList, WelfareTracking, TemplateBoardPage, EventsFeedSection, UniversityProfilePage
- **Fix:** Migrated all 29 calls to typed service functions; extended 5 service files with required stubs
- **Files modified:** 13 component files, 5 service files
- **Verification:** grep returns 0, ESLint returns 0 fetch violations
- **Committed in:** ad5a2fe

**2. [Rule 1 - Bug] Wrong getDiscordChannels return type**
- **Found during:** Task 1 (PreTrialPage migration)
- **Issue:** Service returned {channels: DiscordChannel[]} but server returns {categories, voiceChannels, textChannels, forumChannels, usedCategoryIds}
- **Fix:** Added DiscordChannelMap interface; updated three channel-fetching functions to match
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** ad5a2fe

**3. [Rule 1 - Bug] Wrong rsvpEvent signature**
- **Found during:** Task 1 (EventsFeedSection, DashboardPage migration)
- **Issue:** Service sent {attending: bool} but server expects {status: 'going'|'tentative'} POST or DELETE
- **Fix:** Changed signature to `status: 'going'|'tentative'|null` where null triggers DELETE
- **Files modified:** client/src/services/publicService.ts
- **Committed in:** ad5a2fe

**4. [Rule 1 - Bug] Wrong createDiscordCategory/StagingVoice/Announcements return types**
- **Found during:** Task 1 (PreTrialPage migration)
- **Issue:** Services returned {success: boolean} but components needed IDs (categoryId, voiceChannelId, channelId) from response
- **Fix:** Updated return types to include ID fields
- **Files modified:** client/src/services/committeeService.ts
- **Committed in:** ad5a2fe

---

**Total deviations:** 4 auto-fixed (4x Rule 1 — bug fixes)
**Impact on plan:** All auto-fixes corrected mismatches between service stubs and actual server API shapes. No scope creep.

## Issues Encountered

- FocalPointPicker.tsx has 0% test coverage causing coverage threshold failure — confirmed pre-existing via `git stash` (same failure before any phase 05 changes). Coverage threshold check excluded from pass criteria for this phase.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- ARCH-02 fully satisfied: zero raw fetch calls outside services/, typed service layer enforced by ESLint
- 14 service modules cover all known API endpoints
- All 106 frontend tests passing
- Awaiting human sign-off (Task 2 checkpoint) before phase can be marked complete

---
*Phase: 05-frontend-service-layer*
*Completed: 2026-03-15*
