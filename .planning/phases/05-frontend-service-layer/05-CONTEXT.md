# Phase 5: Frontend Service Layer - Context

**Gathered:** 2026-03-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Replace all 319 raw `fetch('/api/...')` and `fetch(\`/api/...\`)` calls with typed service modules in `client/src/services/`. Wrap Socket.IO trial event emitters in a typed `trialsSocketService`. No new API endpoints, no new user-facing UI, no new features — pure extraction refactor. Backend test suite must remain green throughout.

Requirements: ARCH-02

</domain>

<decisions>
## Implementation Decisions

### Error Handling Contract
- Service functions throw typed error classes (not return `{ data, error }`)
- Four error classes all defined in `services/api.ts`:
  - `AuthError` — 401/403 responses
  - `ValidationError` — 400/422 responses (matches Zod errors from Phase 2)
  - `NotFoundError` — 404 responses
  - `ServerError` — 500+ responses
- Error messages normalised to standard shapes by HTTP status code (not passed through raw from server)
- 404 responses return `null` (not throw) — resource-not-found is a valid state, not an error
- Auth errors (AuthError) are reported only — service does NOT auto-redirect; component or global handler decides
- A single shared `parseResponse<T>(res: Response): Promise<T>` utility lives in `services/api.ts`; all service functions use it

### Service File Structure
- Directory: `client/src/services/`
- One file per frontend domain:
  - `api.ts` — shared `parseResponse<T>`, all four error classes, no domain logic
  - `authService.ts` — login, register, OAuth, verify code, user fetch (replaces AuthContext.tsx fetches)
  - `userService.ts` — profile, game profiles, banner/bg/accent uploads, spotlight
  - `settingsService.ts` — settings CRUD, privacy, email, active university
  - `notificationsService.ts` — mark-read, push subscription
  - `committeeService.ts` — all committee operations (teams, trials, events, welfare, page, discord, roles, tasks)
  - `scrimsService.ts` — scrim board, applications, results
  - `teamsService.ts` — team pages, hover cards, logo upload
  - `trialsService.ts` — public trial signup page
  - `adminService.ts` — all admin operations (users, universities, games, logs, backups, templates)
  - `publicService.ts` — university profile, team page, about stats (unauthenticated public data)
  - `templatesService.ts` — template board, import, games
  - `trialsSocketService.ts` — Socket.IO wrapper for trial lobby events (see below)
- Upload functions co-located in their domain service (e.g. `teamsService.uploadLogo()`, `userService.uploadBanner()`)

### trialsSocketService Design
- High-level domain methods, not low-level typed emit/on wrappers:
  - e.g. `joinLobby(sessionId)`, `submitRound(payload)`, `onScoreUpdate(cb)`, `leaveLobby()`
- Socket event names defined as a `const` object (not enum):
  ```ts
  export const TrialSocketEvents = {
    JOIN_LOBBY: 'join_lobby',
    SUBMIT_ROUND: 'submit_round',
    // ...
  } as const
  ```
- Socket connection instance: Claude's discretion — inherit current connection pattern from PreTrialPage / TrialChatPanel
- Service provides `onConnect(cb)` and `onDisconnect(cb)` callbacks; components decide how to handle disconnection
- Socket event payload types defined in `trialsSocketService.ts` (co-located, not in `types/`)

### Component Error Display
- Error display standardised as part of the fetch migration (not a separate pass)
- Standard pattern: red bordered alert box with SVG icon (Tailwind, consistent with CLAUDE.md SVG directive)
- No silent failures — all errors explained to user (enforces CLAUDE.md "no silent fails" rule)
- Loading state variable naming standardised to `isLoading` (not `loading` or other variants)
- `alert()` calls replaced with inline error state

### Migration Strategy
- Wave 0: Create `services/api.ts` (shared utility + error classes) + all service file stubs (typed functions, no callers migrated yet)
- Wave 1+: Migrate callers domain-by-domain, one plan per domain. Each plan = create service functions + swap all callers in that domain + fix error display + standardise isLoading naming
- All 319 fetch calls migrated — zero exceptions for `/api` routes
- Socket.IO migration included (trialsSocketService)

### ESLint Enforcement
- Add ESLint rule banning raw `fetch()` calls in non-service files
- Rule scope: `fetch` is only allowed in `client/src/services/**` — banned in all component, page, context, and hook files
- Applies to all file types: `.jsx`, `.tsx`, `.ts`
- Zero exceptions — every `/api` call goes through a service

### .jsx File Handling
- `.jsx` files can import `.ts`/`.tsx` service modules (Vite + TS handles interop fine)
- No JSDoc bridge needed — .jsx call sites lose type checking at call site; Phase 6 adds it when converting
- Opportunistic rename: if Phase 5 touches a `.jsx` file to swap its fetches, rename it to `.tsx` in the same commit (only when already editing that file)
- File extension renames that are NOT being edited stay in Phase 6

### Type Co-location
- API response types (e.g. `UserProfile`, `ScrimMatch`, `AdminUser`) defined in the service file that returns them
- Components import types from services: `import type { UserProfile } from '../services/userService'`
- Existing `client/src/types/` files: API response shapes gradually migrated to their service file as each domain is touched; complex shared domain types (TrialSession, MetricDefinition etc in `types/index.ts`) left in place if not in migration path
- No JSDoc — TypeScript signatures are the documentation (consistent with CLAUDE.md)

### Claude's Discretion
- Exact HTTP status-to-message normalisation mappings (e.g. 503 → "Service unavailable")
- Whether to split `committeeService.ts` further if it exceeds ~1,200 lines (planner estimates)
- Socket.io-client connection instance pattern (inherit from existing PreTrialPage usage)
- Exact red alert box component (reuse or inline Tailwind classes)
- Order of service files created in Wave 0

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `client/src/types/universityProfile.ts`: University and team type definitions — may be partially migrated to `publicService.ts` during migration
- `client/src/types/index.ts`: TrialSession, MetricDefinition, RoleSlot, PlayerSlot etc — leave in place (complex domain types, not API response shapes)
- `client/src/contexts/AuthContext.tsx`: 3 fetch calls (`/api/auth/user`, `/api/auth/...`) — migrate to `authService.ts`; AuthContext keeps state management, loses fetch responsibility
- `client/src/components/Navbar.jsx`: 5 fetch calls (`/api/notifications/...`, `/api/auth/...`) — migrate to `notificationsService.ts` + `authService.ts`; opportunistic rename to `.tsx`

### Scale
- 319 total fetch calls: 81 string literals + 238 template literals
- 30+ files contain fetch calls; heaviest files: SettingsPage.jsx (11), UserProfilePage.tsx (9), UniversitiesManager.tsx (4+), TemplateBoardPage.tsx (4)
- ~12 committee component files all need committeeService

### Established Patterns
- Phase 2: Zod schemas co-located in the file that uses them — same locality principle applies to service response types
- Phase 4: No shared helpers between domain files — each service imports what it needs independently
- CLAUDE.md: SVG icons, no emoji, centralise API calls in service layer, no business logic in UI components
- All existing route files use `validate(schema)` middleware — service layer is the client-side equivalent

### Integration Points
- `client/src/contexts/AuthContext.tsx` — will call `authService` instead of direct fetch
- `client/src/components/committee/` (~12 files) — all import from `committeeService.ts`
- `client/src/components/admin/` (~10 files) — all import from `adminService.ts`
- `client/src/pages/UniversityProfilePage.tsx` + `TeamPage.tsx` — import from `publicService.ts`
- `client/src/components/trials/` / `PreTrialPage.tsx` / `TrialChatPanel.tsx` — import from `trialsSocketService.ts`

</code_context>

<specifics>
## Specific Ideas

- `services/api.ts` is the foundation: `parseResponse<T>`, four error classes, one import for all service files
- Committee service covers ALL committee operations (teams, trials, events, welfare, page, discord, roles, tasks) in one file — mirrors the thin index pattern from Phase 4
- ESLint rule: `fetch` only allowed inside `client/src/services/**` — this is the architectural guardrail that prevents regression
- Standard error component: red bordered box with SVG warning icon (inline Tailwind, not a shared component unless reuse is natural)
- `isLoading` naming convention applies to all new and touched code in this phase

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 05-frontend-service-layer*
*Context gathered: 2026-03-15*
