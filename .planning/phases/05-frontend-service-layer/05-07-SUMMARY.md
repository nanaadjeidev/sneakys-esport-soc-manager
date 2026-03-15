---
phase: 05-frontend-service-layer
plan: 07
subsystem: frontend-service-layer
tags: [service-layer, scrims, auth, teams, trials, migration]
dependency_graph:
  requires: [05-01]
  provides: [scrims-service-layer, auth-service-layer, teams-service-layer, trials-public-service-layer]
  affects: [all-frontend-components]
tech_stack:
  added: []
  patterns: [service-layer-facade, domain-error-classes, vitest-module-mocking]
key_files:
  created: []
  modified:
    - client/src/pages/ScrimsPage.tsx
    - client/src/components/scrims/ApplicationCard.tsx
    - client/src/components/scrims/MatchCard.tsx
    - client/src/components/scrims/PostRequestModal.tsx
    - client/src/components/scrims/RecordResultModal.tsx
    - client/src/components/scrims/ScrimRequestCard.tsx
    - client/src/contexts/AuthContext.tsx
    - client/src/components/AuthSuccess.jsx
    - client/src/components/VerifyEmail.jsx
    - client/src/components/Homepage.jsx
    - client/src/components/DiscordChannelPickerModal.tsx
    - client/src/components/shared/TeamHoverCard.tsx
    - client/src/components/shared/MultiSelectCharacters.tsx
    - client/src/components/TrialSignupPage.tsx
    - client/src/components/TrialsPage.tsx
    - client/src/services/trialsService.ts
    - client/src/services/authService.ts
    - client/src/services/committeeService.ts
    - client/src/tests/components/MultiSelectCharacters.test.tsx
decisions:
  - "RateLimitError class added to authService with retryAfter field to carry cooldown seconds from API"
  - "TrialLoginRequiredError and TrialEmailRequiredError added to trialsService for 401/403 differentiation in signup flow"
  - "Four Discord trial channel functions added to committeeService — getDiscordTrialChannels, setTrialDiscordCategory, createTrialStagingChannel, setTrialStagingChannel"
  - "TrialSignupPayload made fully flexible (all optional, custom_responses, index signature) to match actual submission shape"
  - "MultiSelectCharacters test refactored from global.fetch mock to vi.mock trialsService for proper unit isolation"
  - "AuthContext login() kept as () => void — initiateDiscordLogin() is synchronous redirect"
metrics:
  duration_minutes: 90
  completed_date: "2026-03-15"
  tasks_completed: 2
  tasks_total: 2
  files_changed: 19
---

# Phase 05 Plan 07: Migrate Scrims, Auth, Teams, and Trials Public to Service Layer Summary

**One-liner:** Migrated 15 components across scrims, auth, teams, and trials public domains — 44+ raw fetch calls replaced with typed service functions and domain-specific error classes.

## What Was Built

Completed the final wave of frontend service layer migration. All remaining components with raw `fetch()` calls targeting `/api/*` endpoints were updated to use the appropriate service module. A dedicated error class hierarchy was extended (RateLimitError, TrialLoginRequiredError, TrialEmailRequiredError) to support domain-specific error handling at the component boundary. The MultiSelectCharacters test was refactored from brittle `global.fetch` mocking to `vi.mock` of the trialsService module.

### Task 1: Scrims + Auth + Homepage + DiscordChannelPickerModal

**Scrims domain (6 files):**
- `ScrimsPage.tsx` — getScrimBoard, getMyMatches, getGames (publicService)
- `ApplicationCard.tsx` — respondToApplication (action value mapped 'accepted'/'declined' to 'accept'/'decline')
- `MatchCard.tsx` — respondToMatch, cancelMatch, confirmMatchResult, disputeMatchResult
- `PostRequestModal.tsx` — getScrimUniversities, getScrimTeams, postScrimRequest, postScrimInvite
- `RecordResultModal.tsx` — recordMatchResult with { winner_team_id, is_draw }
- `ScrimRequestCard.tsx` — applyToScrimBoard, deleteScrimRequest

**Auth domain (3 files):**
- `AuthContext.tsx` — replaced 3 fetch calls; getAuthUser(), authLogout(), initiateDiscordLogin(); AuthError caught to null/null, other errors to 500
- `AuthSuccess.jsx` — getAuthUser() + getMe(); mapped `user.verified` to `user.is_verified`
- `VerifyEmail.jsx` — getOpenUniversities, sendVerificationCode (with optional personalEmail), verifyCode, joinOpenUniversity; catches UniversityNotFoundError, RateLimitError by class

**Other (2 files):**
- `Homepage.jsx` — getPlatformStats() from publicService
- `DiscordChannelPickerModal.tsx` — 4 new committeeService functions for Discord trial channel setup

**Service extensions:**
- `authService.ts`: added RateLimitError class with retryAfter, updated sendVerificationCode to accept optional personalEmail
- `committeeService.ts`: added getDiscordTrialChannels, setTrialDiscordCategory, createTrialStagingChannel, setTrialStagingChannel

### Task 2: Teams + Trials Public + MultiSelectCharacters Test

**Teams domain (1 file):**
- `TeamHoverCard.tsx` — replaced lazy-fetch with teamsService.getTeamHover(); cache + lazy-load logic preserved
- TeamPage.tsx confirmed already fully migrated (no raw fetch remained)

**Trials public domain (3 files):**
- `TrialSignupPage.tsx` — getPublicTrialInfo, submitTrialSignup, getGameCharacters, getGameRanks; catches TrialLoginRequiredError / TrialEmailRequiredError
- `TrialsPage.tsx` — migrated fetchGameDataByGame to getTrialInitGame; committee-scoped fetches intentionally left
- `MultiSelectCharacters.tsx` — replaced raw fetch with getGameCharacters from trialsService

**Service extensions:**
- `trialsService.ts`: added TrialLoginRequiredError, TrialEmailRequiredError; updated getPublicTrialInfo with credentials; updated submitTrialSignup to handle 401/403; made TrialSignupPayload fully flexible

**Test update:**
- `MultiSelectCharacters.test.tsx` — refactored from global.fetch mock to `vi.mock('../../services/trialsService')` pattern; all 30 tests pass

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] TrialSignupPayload too strict for actual submission shape**
- **Found during:** Task 2 (TrialSignupPage migration)
- **Issue:** Original payload interface `{ ign, rank_id, role_id, character_ids, notes }` didn't accommodate `custom_responses` or the dynamic keys TrialSignupPage actually sends
- **Fix:** Made all fields optional, added `custom_responses: Record<string, unknown>`, added index signature `[key: string]: unknown`
- **Files modified:** client/src/services/trialsService.ts

**2. [Rule 2 - Missing functionality] getPublicTrialInfo missing credentials**
- **Found during:** Task 2 (TrialSignupPage migration)
- **Issue:** getPublicTrialInfo fetched without `credentials: 'include'`, meaning the 401 check for unauthenticated users could never fire correctly
- **Fix:** Added `{ credentials: 'include' }` to the fetch call
- **Files modified:** client/src/services/trialsService.ts

**3. [Rule 1 - Bug] AuthSuccess mapped wrong field name**
- **Found during:** Task 1 (AuthSuccess migration)
- **Issue:** AuthSuccess.jsx used `user.verified` but authService AuthUser interface uses `is_verified`
- **Fix:** Mapped to `user.is_verified` after migration
- **Files modified:** client/src/components/AuthSuccess.jsx

**4. [Rule 2 - Missing functionality] DiscordChannelPickerModal had no service stubs**
- **Found during:** Task 1 (DiscordChannelPickerModal migration)
- **Issue:** committeeService had no functions for Discord trial channel setup endpoints (4 endpoints)
- **Fix:** Added getDiscordTrialChannels, setTrialDiscordCategory, createTrialStagingChannel, setTrialStagingChannel to committeeService
- **Files modified:** client/src/services/committeeService.ts

**5. [Rule 1 - Bug] sendVerificationCode missing personalEmail parameter**
- **Found during:** Task 1 (VerifyEmail migration)
- **Issue:** VerifyEmail passes `personalEmail` to the API but authService.sendVerificationCode only accepted `universityEmail`
- **Fix:** Added optional `personalEmail?: string | null` parameter to sendVerificationCode
- **Files modified:** client/src/services/authService.ts

## Verification

- Zero raw fetch calls in all migrated scrims, auth, teams, and trials public files
- `grep -rn "fetch('/api\|fetch(\`/api"` in scrims/ and contexts/ returns empty
- Full frontend test suite: 106 tests, 7 files, all passing
- MultiSelectCharacters: 30 tests pass using trialsService mock

## Self-Check: PASSED

All key files found. Both task commits verified (b258b11, 6100fc8).
