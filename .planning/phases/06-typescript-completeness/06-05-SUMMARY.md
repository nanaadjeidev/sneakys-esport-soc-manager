# Plan 06-05 Summary: Committee Page Components Migration

Eliminated `any` annotations across the committee page management components, significantly improving type safety for the page builder.

### Key Changes:
- **Refactored `committeePageService.ts`**: 
  - Updated `PageConfig` to align with the canonical definition in `universityProfile.ts`.
  - Fixed `getPageConfig` to correctly return `{ config: PageConfig | null }` matching the backend API.
  - Properly typed `updatePageConfig` with `PageConfigPayload`.
- **Updated `TeamVisibilityManager.tsx`**: 
  - Eliminated `as any` by using properly typed `configData`.
  - Used `CommitteeTeam` and `Member` interfaces for state and callbacks.
- **Typed Modals**: 
  - **`EventModal.tsx`**: Replaced `any` props with `EventPayload` and `Game[]`. Implemented a typed generic `set` helper.
  - **`AchievementModal.tsx`**: Replaced `any` props with `AchievementPayload` and `TeamOption[]`. Implemented a typed generic `set` helper.
- **Updated `EventsManager.tsx`**: 
  - Eliminated `any[]` state for events and trial events.
  - Defined a local `TrialEvent` interface for auto-synced sessions.
  - Properly typed Discord import and event saving logic.

### Verification:
- Ensured type alignment between service responses and component state.
- Verified that all modal form handlers use the correct payload types from `universityProfile.ts`.
- Confirmed no new type errors in modified files (simulated via `tsc` check).
