# Phase 6: TypeScript Completeness - Context

**Gathered:** 2026-03-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Convert remaining .jsx files (App, DashboardPage, Homepage, VerifyEmail, AuthSuccess) to .tsx with typed props/state. Do a second typing pass on Navbar.tsx (renamed in Phase 5, untyped state). Eliminate all `any` type annotations in `client/src/components/templates/` and `client/src/components/committee/page/`. Add an ErrorBoundary component wrapping the entire app in App.tsx. No new features, no new API endpoints — pure type safety and crash resilience.

Requirements: ARCH-03, ARCH-04, FRAG-02

</domain>

<decisions>
## Implementation Decisions

### ErrorBoundary Design
- Separate component: `client/src/components/ErrorBoundary.tsx` (class component — React error boundaries must be class-based)
- Wraps at App.tsx root level, **above** the Router and all Providers — catches even setup-phase errors
- Fallback: full-page branded screen (centered card, platform name from config as header, warning SVG icon, friendly apologetic message, two recovery options)
- Recovery options: "Reload page" button (`window.location.reload()`) + "Go to homepage" link
- User-facing message: friendly + apologetic tone — "Something went wrong. We're sorry for the interruption."
- Error details: never shown to users — no stack trace, no error message displayed
- Error logging: POST to `/api/admin/server-logs` in `componentDidCatch` with `{ level: 'error', message: error.message, stack: errorInfo.componentStack }` — fire-and-forget (POST errors swallowed silently, logged to console only)
- No reload button on the server log POST failure — just `console.error` the secondary failure
- Platform name: read from app config (same source as email headers) — no hardcoding

### JSX → TSX Conversion Scope
- Files to convert in Phase 6 (after Phase 5 opportunistic renames): `App.jsx`, `DashboardPage.jsx`, `Homepage.jsx`, `VerifyEmail.jsx`, `AuthSuccess.jsx`
- Also: second typing pass on `Navbar.tsx` to type internal state and local interfaces
- **App.tsx**: rename + ErrorBoundary wrapper only — no prop typing needed (routes have no props)
- **DashboardPage.tsx / Homepage.tsx**: `const DashboardPage: React.FC = () => { ... }` — no explicit prop interface needed for prop-less components
- **VerifyEmail.tsx / AuthSuccess.tsx**: type extracted URL params as `string | null` — explicit nullability prevents runtime surprises
- **Navbar.tsx second pass**: type notification state, open/close booleans, user data shape from service types

### any Remediation Strategy
- `catch (err: any)` → `catch (err: unknown)` with `instanceof Error` type guard before accessing `err.message`
- Structural any in prop interfaces → exact domain shapes using types from Phase 5 service files (e.g. `initial?: EventFormData`, `games: Game[]`)
- Index signatures: `{ version: number; [key: string]: any }` → `{ version: number; [key: string]: unknown }`
- Scope: only `client/src/components/templates/` and `client/src/components/committee/page/` — no expansion to other files
- Navbar.tsx: also fix any remaining any types during the second pass (since Phase 6 already touches it)

### CustomField Consolidation
- `CustomField` interface currently duplicated identically in 3 files (TrialSignupPage.tsx, EditTrialModal.tsx, TemplatesManagement.tsx) — consolidate to `templatesService.ts` (created in Phase 5)
- All 3 files + `TemplateSelector.tsx`, `TemplateDetailModal.tsx`, `TemplateBoardPage.tsx` import `CustomField` from services
- `TemplatesManagement.tsx` in committee/ also updated to import from `templatesService.ts`

### TemplateSettings Interface
- `let parsed: any` in TemplateBoardPage → `let parsed: TemplateSettings`
- `TemplateSettings` interface defined in `templatesService.ts`: `interface TemplateSettings { version: number; [key: string]: unknown }`
- `settings?: { version: number; [key: string]: any }` on template interfaces → `settings?: TemplateSettings`

### TemplatePayload Interface
- `handleCreateTemplate` and `handleUpdateTemplate` callbacks: `(templateData: any)` → `(templateData: TemplatePayload)`
- `TemplatePayload` defined in `templatesService.ts` — co-located with service functions that accept it

### TemplateDetailModal Field Display
- `custom_fields.map((field: any, index: number)` → typed with `CustomField`
- Each field renders: `field.label` + `field.type` as a small badge (e.g. "Rank Selector", "Text", "Select")

### Committee/Page Modal Form Interfaces
- `EventModal.tsx`: `initial?: any` → `initial?: EventFormData` — `EventFormData` interface co-located in EventModal.tsx
- `AchievementModal.tsx`: `initial?: any` → `initial?: AchievementFormData` — co-located in AchievementModal.tsx
- `ArticleEditor.tsx`: `initial?: any` → `initial?: ArticleFormData` — co-located in ArticleEditor.tsx
- Pattern: each modal owns its form data contract — consistent with Phase 2's co-location principle
- `games: any[]` in EventModal → typed as `Game[]` using type from `publicService.ts` or `committeeService.ts`

### TeamVisibilityManager + EventsManager
- `teamList.forEach((t: any)` and `teams.map((team: any)` → typed using Team type from Phase 5 service
- `events.map((ev: any)` and `trialEvents.map((t: any)` → typed using Event/TrialSession types from Phase 5 services

### Claude's Discretion
- Exact platform name config import path in ErrorBoundary
- SVG icon choice for ErrorBoundary fallback screen (warning triangle, consistent with Phase 5 error display)
- Exact EventFormData / AchievementFormData / ArticleFormData field lists (derive from current usage in each modal)
- Whether Navbar state types are new interfaces or imported from service return types

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `client/src/pages/ErrorPage.tsx`: existing 404/routing error page — ErrorBoundary uses a SEPARATE component, does NOT share ErrorPage (different error types)
- `client/src/contexts/AuthContext.tsx`: existing provider pattern — ErrorBoundary wraps above all providers including this one
- `templatesService.ts` (created in Phase 5): destination for `CustomField`, `TemplatePayload`, `TemplateSettings` interfaces
- `committeeService.ts` / `committeePageService.ts` (Phase 5): source of `Game`, `Event`, `Team` types for committee/page/ component props

### Established Patterns
- Phase 5: Types co-located in service files; components import from services — `CustomField` consolidation follows this
- Phase 2: Interfaces co-located in the file that uses them — `EventFormData` etc. co-located in their modal files
- CLAUDE.md: SVG icons (no emoji), inline Tailwind error display, no silent fails — applies to ErrorBoundary fallback
- Phase 5: `isLoading` naming — Navbar second pass uses this convention

### Integration Points
- `App.jsx` → `App.tsx`: ErrorBoundary wraps the entire component tree (above `<ThemeProvider>`, `<AuthProvider>`, `<DialogProvider>`, `<Router>`)
- `/api/admin/server-logs` POST endpoint: already exists from Phase 9 structured logging — ErrorBoundary fires into it
- `templatesService.ts`: receives `CustomField`, `TemplatePayload`, `TemplateSettings` from Phase 6
- `client/src/components/templates/*.tsx` and `client/src/components/committee/page/*.tsx`: all import types from service files post-Phase 6

</code_context>

<specifics>
## Specific Ideas

- ErrorBoundary fires to `/api/admin/server-logs` — this endpoint already exists (Phase 9). Zero backend changes needed.
- CustomField is already fully typed in TrialSignupPage.tsx — it just needs moving to templatesService.ts. No new interface design work.
- "Something went wrong. We're sorry for the interruption." + Reload + Go to homepage — clean, actionable, no technical jargon.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 06-typescript-completeness*
*Context gathered: 2026-03-15*
