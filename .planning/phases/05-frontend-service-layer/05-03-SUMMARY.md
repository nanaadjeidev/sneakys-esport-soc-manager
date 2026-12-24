---
phase: 05-frontend-service-layer
plan: "03"
subsystem: ui
tags: [react, typescript, fetch, service-layer, committee, page-builder]

requires:
  - phase: 05-frontend-service-layer/05-01
    provides: committeePageService stubs (getPageConfig, updatePageConfig, getPageSections, updatePageSections, getAchievements, createAchievement, updateAchievement, deleteAchievement, getPageEvents, createPageEvent, updatePageEvent, deletePageEvent, getPageArticles, createPageArticle, updatePageArticle, publishPageArticle, deletePageArticle, uploadPageImage)
  - phase: 05-frontend-service-layer/05-02
    provides: committeeService with getCommitteeTeams, getTeamPlayers, getTeamCategories, getDiscordStatus, getDiscordEvents, importDiscordEvent

provides:
  - All 7 committee/page/ component files migrated from raw fetch() to committeePageService functions
  - UniversityPageManager confirmed already clean (no raw fetch calls)
  - New committeePageService stub: getPageArticle (single article fetch)
  - Zero raw fetch calls in client/src/components/committee/page/ directory

affects:
  - 06-typescript-completeness
  - Any future committee page builder feature work

tech-stack:
  added: []
  patterns:
    - "committee/page/ components import from committeePageService — never raw fetch"
    - "isLoading (not loading) for async state boolean naming"
    - "Error display: red border box with SVG warning icon"
    - "FormData uploads go via uploadPageImage(uniId, file, type) — service handles no Content-Type header"
    - "getUniversityTeams(String(uniId)) works for numeric ID — backend resolves by id OR url_slug"

key-files:
  created:
    - client/src/services/committeePageService.ts (getPageArticle stub added)
  modified:
    - client/src/components/committee/page/AchievementsManager.tsx
    - client/src/components/committee/page/ArticlesManager.tsx
    - client/src/components/committee/page/CropModal.tsx
    - client/src/components/committee/page/EventsManager.tsx
    - client/src/components/committee/page/ImageUpload.tsx
    - client/src/components/committee/page/PageBuilder.tsx
    - client/src/components/committee/page/TeamVisibilityManager.tsx

key-decisions:
  - "getPageArticle stub added to committeePageService — original ArticlesManager called GET /page/articles/:id which had no service function"
  - "updateAchievement returns { success: boolean } not { achievement: ... } — component uses optimistic local merge instead of server echo"
  - "updatePageArticle returns { success: boolean } — component uses optimistic local merge for article edits"
  - "PageBuilder CategorySelector uses getTeamCategories from committeeService (returns TeamCategory[] cast to CategoryOption[])"
  - "TeamsSelector uses getUniversityTeams(String(uniId)) from publicService — backend /api/university/:slug resolves numeric IDs"
  - "EventsManager removed games fetch from original (was unused in display); restored after review as EventModal accepts games prop"
  - "committee/ directory has 18 remaining raw fetch calls in non-page/ files — these are pre-existing deliberate exceptions documented in 05-02 (legacy trial signup endpoints, CSV export blob, admin/games endpoint)"

patterns-established:
  - "FormData uploads: uploadPageImage(uniId, file, type) — service omits Content-Type; browser sets multipart boundary"
  - "Optimistic local state merge for PUT operations when server returns { success: boolean } not updated entity"
  - "Type casting with 'as unknown as T' for mismatched service/component types rather than modifying shared types"

requirements-completed:
  - ARCH-02

duration: 25min
completed: 2026-03-15
---

# Phase 5 Plan 3: Committee Page/ Service Layer Migration Summary

**7 committee/page/ components migrated from raw fetch to committeePageService, eliminating all raw API calls from the page-builder subdirectory**

## Performance

- **Duration:** 25 min
- **Started:** 2026-03-15T15:56:00Z
- **Completed:** 2026-03-15T16:21:00Z
- **Tasks:** 2 (Task 1: migrate, Task 2: verify)
- **Files modified:** 8

## Accomplishments

- All 7 committee/page/ component files now call committeePageService functions instead of raw fetch
- Added missing `getPageArticle` stub to committeePageService.ts
- Zero raw fetch calls in committee/page/ directory (verified with grep)
- Frontend test suite remains green (106 tests pass)
- Standard error display pattern (SVG warning icon) and isLoading naming applied throughout

## Task Commits

1. **Task 1: Migrate committee/page/ files and UniversityPageManager** - `3fd3805` (refactor)

## Files Created/Modified

- `client/src/services/committeePageService.ts` - Added getPageArticle stub (GET /page/articles/:id)
- `client/src/components/committee/page/AchievementsManager.tsx` - Uses getAchievements, createAchievement, updateAchievement, deleteAchievement, getGames, getCommitteeTeams
- `client/src/components/committee/page/ArticlesManager.tsx` - Uses getPageArticles, getPageArticle, createPageArticle, updatePageArticle, publishPageArticle, deletePageArticle
- `client/src/components/committee/page/CropModal.tsx` - Uses uploadPageImage (blob-to-File conversion, no manual Content-Type)
- `client/src/components/committee/page/EventsManager.tsx` - Uses getPageEvents, createPageEvent, updatePageEvent, deletePageEvent, getDiscordStatus, getDiscordEvents, importDiscordEvent, getGames
- `client/src/components/committee/page/ImageUpload.tsx` - Uses uploadPageImage (no manual Content-Type)
- `client/src/components/committee/page/PageBuilder.tsx` - Uses getPageConfig, getPageSections, updatePageConfig, updatePageSections, getTeamCategories, getUniversityTeams
- `client/src/components/committee/page/TeamVisibilityManager.tsx` - Uses getPageConfig, updatePageConfig, getCommitteeTeams, getTeamPlayers

## Decisions Made

- Added `getPageArticle` to committeePageService because ArticlesManager fetched GET /page/articles/:id but no service function existed
- Used optimistic local state merge for update operations where service returns `{ success: boolean }` rather than the updated entity
- `getUniversityTeams(String(uniId))` works in TeamsSelector because the backend resolves both url_slug and numeric ID strings
- Kept type assertions (`as unknown as T`) to bridge minor mismatches between service return types and component-local interfaces

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added getPageArticle stub to committeePageService**
- **Found during:** Task 1 (ArticlesManager migration)
- **Issue:** ArticlesManager calls GET /api/committee/:uniId/page/articles/:id (single article fetch) but committeePageService had no corresponding function — migration would require keeping one raw fetch
- **Fix:** Added `getPageArticle(uniId, articleId)` function to committeePageService.ts
- **Files modified:** client/src/services/committeePageService.ts
- **Verification:** ArticlesManager now fully migrated with zero raw fetch calls
- **Committed in:** 3fd3805 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (missing service stub)
**Impact on plan:** Necessary to complete migration. No scope creep.

## Issues Encountered

- `updateAchievement` and `updatePageArticle` service stubs return `{ success: boolean }` not the updated entity, so components use optimistic local state merge (consistent with 05-02 pattern)
- committee/ directory has 18 remaining raw fetch calls in non-page/ files — these are pre-existing deliberate exceptions from 05-02 (legacy trial endpoints, CSV export blob, admin/games endpoint). The 05-03 plan targets page/ subdirectory only.
- Coverage thresholds show failures due to FocalPointPicker.tsx at 0% coverage (pre-existing; component added after test suite was set up with 100% threshold)

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- committee/page/ service layer migration complete
- Phase 05-04 (remaining frontend domains) ready to proceed
- committeePageService and committeeService fully populated with all needed stubs

---
*Phase: 05-frontend-service-layer*
*Completed: 2026-03-15*
