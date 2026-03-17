# Phase 6: TypeScript Completeness - Research

**Researched:** 2026-03-15
**Domain:** TypeScript JSX-to-TSX conversion, `any` elimination, React ErrorBoundary
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**ErrorBoundary Design**
- Separate component: `client/src/components/ErrorBoundary.tsx` (class component — React error boundaries must be class-based)
- Wraps at App.tsx root level, **above** the Router and all Providers — catches even setup-phase errors
- Fallback: full-page branded screen (centered card, platform name from config as header, warning SVG icon, friendly apologetic message, two recovery options)
- Recovery options: "Reload page" button (`window.location.reload()`) + "Go to homepage" link
- User-facing message: friendly + apologetic tone — "Something went wrong. We're sorry for the interruption."
- Error details: never shown to users — no stack trace, no error message displayed
- Error logging: POST to `/api/admin/server-logs` in `componentDidCatch` with `{ level: 'error', message: error.message, stack: errorInfo.componentStack }` — fire-and-forget (POST errors swallowed silently, logged to console only)
- No reload button on the server log POST failure — just `console.error` the secondary failure
- Platform name: read from app config (same source as email headers) — no hardcoding

**JSX to TSX Conversion Scope**
- Files to convert in Phase 6 (after Phase 5 opportunistic renames): `App.jsx`, `DashboardPage.jsx`, `Homepage.jsx`, `VerifyEmail.jsx`, `AuthSuccess.jsx`
- Also: second typing pass on `Navbar.tsx` to type internal state and local interfaces (currently `.jsx`, will be renamed in Phase 5)
- **App.tsx**: rename + ErrorBoundary wrapper only — no prop typing needed (routes have no props)
- **DashboardPage.tsx / Homepage.tsx**: `const DashboardPage: React.FC = () => { ... }` — no explicit prop interface needed for prop-less components
- **VerifyEmail.tsx / AuthSuccess.tsx**: type extracted URL params as `string | null` — explicit nullability prevents runtime surprises
- **Navbar.tsx second pass**: type notification state, open/close booleans, user data shape from service types

**any Remediation Strategy**
- `catch (err: any)` → `catch (err: unknown)` with `instanceof Error` type guard before accessing `err.message`
- Structural any in prop interfaces → exact domain shapes using types from Phase 5 service files (e.g. `initial?: EventFormData`, `games: Game[]`)
- Index signatures: `{ version: number; [key: string]: any }` → `{ version: number; [key: string]: unknown }`
- Scope: only `client/src/components/templates/` and `client/src/components/committee/page/` — no expansion to other files
- Navbar.tsx: also fix any remaining `any` types during the second pass (since Phase 6 already touches it)

**CustomField Consolidation**
- `CustomField` interface currently duplicated identically in 3 files (TrialSignupPage.tsx, EditTrialModal.tsx, TemplatesManagement.tsx) — consolidate to `templatesService.ts` (created in Phase 5)
- All 3 files + `TemplateSelector.tsx`, `TemplateDetailModal.tsx`, `TemplateBoardPage.tsx` import `CustomField` from services
- `TemplatesManagement.tsx` in committee/ also updated to import from `templatesService.ts`

**TemplateSettings Interface**
- `let parsed: any` in TemplateBoardPage → `let parsed: TemplateSettings`
- `TemplateSettings` interface defined in `templatesService.ts`: `interface TemplateSettings { version: number; [key: string]: unknown }`
- `settings?: { version: number; [key: string]: any }` on template interfaces → `settings?: TemplateSettings`

**TemplatePayload Interface**
- `handleCreateTemplate` and `handleUpdateTemplate` callbacks: `(templateData: any)` → `(templateData: TemplatePayload)`
- `TemplatePayload` defined in `templatesService.ts` — co-located with service functions that accept it

**TemplateDetailModal Field Display**
- `custom_fields.map((field: any, index: number)` → typed with `CustomField`
- Each field renders: `field.label` + `field.type` as a small badge (e.g. "Rank Selector", "Text", "Select")

**Committee/Page Modal Form Interfaces**
- `EventModal.tsx`: `initial?: any` → `initial?: EventFormData` — `EventFormData` interface co-located in EventModal.tsx
- `AchievementModal.tsx`: `initial?: any` → `initial?: AchievementFormData` — co-located in AchievementModal.tsx
- `ArticleEditor.tsx`: `initial?: any` → `initial?: ArticleFormData` — co-located in ArticleEditor.tsx
- Pattern: each modal owns its form data contract — consistent with Phase 2's co-location principle
- `games: any[]` in EventModal → typed as `Game[]` using type from `publicService.ts` or `committeeService.ts`

**TeamVisibilityManager + EventsManager**
- `teamList.forEach((t: any)` and `teams.map((team: any)` → typed using Team type from Phase 5 service
- `events.map((ev: any)` and `trialEvents.map((t: any)` → typed using Event/TrialSession types from Phase 5 services

### Claude's Discretion
- Exact platform name config import path in ErrorBoundary
- SVG icon choice for ErrorBoundary fallback screen (warning triangle, consistent with Phase 5 error display)
- Exact EventFormData / AchievementFormData / ArticleFormData field lists (derive from current usage in each modal)
- Whether Navbar state types are new interfaces or imported from service return types

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| ARCH-03 | Remaining `.jsx` files converted to `.tsx` with typed props/state interfaces (App.jsx, Navbar.jsx, Homepage.jsx, SettingsPage.jsx, DashboardPage.jsx, AboutPage.jsx, VerifyEmail.jsx, AuthSuccess.jsx) | File-by-file analysis complete; typing strategy per file documented in Architecture Patterns |
| ARCH-04 | All `any` TypeScript types replaced with explicit interfaces (templates, page builder, team visibility, event modal components) | All `any` occurrences catalogued; exact replacement types identified |
| FRAG-02 | React ErrorBoundary added to App.jsx wrapping all routes — prevents full app crash on unhandled component errors | Class component pattern documented; `/api/admin/server-logs` endpoint already exists |
</phase_requirements>

---

## Summary

Phase 6 is a pure type-safety and crash-resilience pass with zero new features and zero backend changes. The work divides into three independent streams: (1) rename five `.jsx` files to `.tsx` and add types, (2) eliminate all `any` annotations in `templates/` and `committee/page/`, and (3) add a class-based `ErrorBoundary` component wrapping the App root.

The codebase is already well-positioned for this phase. The TypeScript compiler config has `strict: true` and `allowJs: true`, so renamed files are immediately subject to strict checking. Most domain types already exist in `client/src/types/universityProfile.ts` — `EventPayload`, `AchievementPayload`, `ArticlePayload` are all defined there. The `AuthContext.tsx` exports a fully-typed `User` interface. The five JSX files being converted are all prop-less top-level components, so the typing burden is minimal: no prop interfaces are needed, only state and callback return types.

All `any` occurrences are catalogued below with their exact replacements. The most impactful change is consolidating `CustomField` from three separate duplicate definitions into `templatesService.ts` (a Phase 5 artifact). Phase 5 has not started yet, so that service file does not exist at research time — the planner must account for this dependency and sequence the `templatesService.ts` stub before the `CustomField` consolidation tasks.

**Primary recommendation:** Execute as three parallel task groups — JSX conversions, `any` remediations, ErrorBoundary — with a final wave verifying TypeScript compilation passes without new errors.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| TypeScript | Already installed (strict mode) | Static typing for `.tsx` files | `tsconfig.json` already has `strict: true`, `jsx: react-jsx` |
| React | Already installed | Class component base for ErrorBoundary | React error boundaries require class components — no hooks alternative |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@vitejs/plugin-react` | Already installed | Transforms `.tsx` during dev/build | Already configured in `vite.config.js` |
| Vitest + jsdom | Already installed | Frontend unit tests | Run with `npm test` in `client/` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Class-based ErrorBoundary | `react-error-boundary` npm package | Package wraps the same class pattern — adds a dependency for no gain given the existing custom fallback UI requirement |
| Co-located form interfaces (EventFormData etc.) | Import from universityProfile.ts | `EventPayload` already exists in universityProfile.ts and covers the same fields — `EventFormData` is just `Partial<EventPayload>` for the form state; co-location keeps the modal self-contained |

**Installation:** No new packages needed. All required libraries are already installed.

---

## Architecture Patterns

### Recommended Project Structure
```
client/src/
├── components/
│   ├── ErrorBoundary.tsx        # NEW — Phase 6
│   ├── App.tsx                  # RENAMED from App.jsx
│   ├── Navbar.tsx               # Already .tsx (Phase 5 rename); second pass only
│   ├── VerifyEmail.tsx          # RENAMED from VerifyEmail.jsx
│   ├── AuthSuccess.tsx          # RENAMED from AuthSuccess.jsx
│   ├── templates/               # any elimination only
│   └── committee/page/          # any elimination only
├── pages/
│   ├── DashboardPage.tsx        # RENAMED from DashboardPage.jsx
│   ├── AboutPage.tsx            # RENAMED from AboutPage.jsx
│   └── SettingsPage.tsx         # RENAMED from SettingsPage.jsx
└── services/
    └── templatesService.ts      # Phase 5 artifact — receives CustomField, TemplatePayload, TemplateSettings
```

### Pattern 1: JSX to TSX — Prop-less Component
**What:** Rename file, change function declaration to typed React.FC
**When to use:** DashboardPage, Homepage, AboutPage, App — all have no props

```typescript
// Source: official React TypeScript docs
// Before (JSX)
const DashboardPage = () => { ... };
export default DashboardPage;

// After (TSX)
const DashboardPage: React.FC = () => { ... };
export default DashboardPage;
```

Note: `React.FC` is acceptable here. These are top-level route components, not components passed around as props where the explicit prop interface variant is required.

### Pattern 2: JSX to TSX — State Typing
**What:** Add type parameters to all `useState` calls in converted files
**When to use:** Any useState with non-trivial state shape

```typescript
// Navbar.tsx notification state
interface Notification {
  notification_id: number;
  title: string;
  body: string | null;
  is_read: boolean;
  link_url: string | null;
  created_at: string;
}

const [recentNotifs, setRecentNotifs] = useState<Notification[]>([]);
const [showDropdown, setShowDropdown] = useState<boolean>(false);
const [unreadCount, setUnreadCount] = useState<number>(0);
```

```typescript
// NavLink sub-component inside Navbar.tsx
interface NavLinkProps {
  children: React.ReactNode;
  onClick: () => void;
}
const NavLink = ({ children, onClick }: NavLinkProps) => { ... };
```

### Pattern 3: JSX to TSX — URL Param Typing
**What:** Type extracted URL params as `string | null`
**When to use:** VerifyEmail and AuthSuccess components (they receive no props but read URL state)

```typescript
// VerifyEmail.tsx — no useSearchParams, pure state component
// No URL param typing needed — VerifyEmail reads its own form state
// AuthSuccess.tsx — no params, reads from /api/auth/user
// Both convert straightforwardly with React.FC = () => { ... }
```

Note: After reading the actual files, neither `VerifyEmail.jsx` nor `AuthSuccess.jsx` use `useSearchParams` or `useParams`. The CONTEXT.md reference to "type extracted URL params" applies to any params in scope; in practice these files only need state typing.

### Pattern 4: catch(err: unknown) Type Guard
**What:** Replace `catch (err: any)` with `catch (err: unknown)` + type guard
**When to use:** All catch blocks in templates/ and committee/page/ components

```typescript
// Before
} catch (err: any) {
  setError(err.message || 'Failed');
}

// After
} catch (err: unknown) {
  setError(err instanceof Error ? err.message : 'Failed');
}
```

### Pattern 5: React Class ErrorBoundary
**What:** Class component implementing `componentDidCatch` and `getDerivedStateFromError`
**When to use:** Required — hooks cannot catch render errors; only class components can be error boundaries

```typescript
// Source: React official documentation
import React from 'react';

interface State {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    fetch('/api/admin/server-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        level: 'error',
        message: error.message,
        stack: errorInfo.componentStack,
      }),
    }).catch((e) => console.error('ErrorBoundary log failed:', e));
  }

  render() {
    if (this.state.hasError) {
      return <FallbackUI />;  // separate sub-component or inline JSX
    }
    return this.props.children;
  }
}
```

### Pattern 6: ErrorBoundary Placement in App.tsx
**What:** Wrap all providers and Router inside ErrorBoundary (above everything)
**When to use:** App.tsx root — catches errors from any provider or route component

```typescript
// App.tsx after conversion
function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <DialogProvider>
            <Router>
              <Routes>
                { /* ... routes unchanged ... */ }
              </Routes>
            </Router>
          </DialogProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
```

### Pattern 7: Co-located Form Interface
**What:** Define `EventFormData`, `AchievementFormData`, `ArticleFormData` in the modal file that owns them
**When to use:** Modal components in committee/page/ — consistent with Phase 2 co-location principle

```typescript
// EventModal.tsx
interface EventFormData {
  title: string;
  description: string;
  event_date: string;
  end_date: string;
  location: string;
  game_id: number | null;
  event_type: 'event' | 'tournament' | 'social' | 'tryout';
  link_url: string;
  is_visible: boolean;
}

interface Props {
  initial?: EventFormData;
  games: Game[];
  onSave: (data: EventPayload) => void;
  onClose: () => void;
  discordSlot?: ReactNode;
}
```

Note: `EventPayload` (from universityProfile.ts) is the outbound contract for `onSave`. `EventFormData` is the internal form state. They are structurally similar but `EventFormData` uses `string` for dates (input value) while `EventPayload` accepts the same. The co-located `EventFormData` mirrors the current field usage in each modal's `useState` call.

### Pattern 8: `set()` helper typing in modals
**What:** Replace the generic `set = (k: string, v: any) => ...` pattern with a typed alternative
**When to use:** EventModal, AchievementModal — both use this pattern

```typescript
// Before
const set = (k: string, v: any) => setForm(prev => ({ ...prev, [k]: v }));

// After — typed key constraint
const set = <K extends keyof EventFormData>(k: K, v: EventFormData[K]) =>
  setForm(prev => ({ ...prev, [k]: v }));
```

### Anti-Patterns to Avoid
- **Renaming files with `git mv` via bash instead of just renaming**: TypeScript file discovery is path-based — just rename the file and update the one import in `main.jsx` (`import App from './App'` works without extension).
- **Adding `as any` to suppress type errors during conversion**: The goal is to eliminate `any`, not relocate it. Type errors during conversion must be fixed with proper interfaces.
- **Putting ErrorBoundary inside a Provider**: If a provider throws during render, it will not be caught. ErrorBoundary must be the outermost element in the tree.
- **Using `React.ErrorInfo.componentStack` without null check**: `componentStack` can be `null` in some React versions — use `errorInfo.componentStack ?? ''` when serialising.
- **Making App.tsx a named export**: Keep the `export default App` pattern — no import changes in `main.jsx` needed.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Error boundary logic | Custom hook for catching render errors | Class component with `getDerivedStateFromError` | Hooks cannot catch errors during render — React explicitly requires class components for this |
| Platform name config | Hardcode string in ErrorBoundary | Import from `client/src/config/homeTheme.js` or a platform config constant | Platform name already in homeTheme/config — single source of truth |
| Notification type shape | Redefine in Navbar.tsx | Derive from Phase 5 service return type (notificationsService) or define inline in Navbar.tsx | When Phase 5 is complete, Navbar imports from service; interim: define inline |

**Key insight:** This phase is about imposing types on already-working code, not new functionality. Every type needed already exists somewhere — either in `universityProfile.ts`, `AuthContext.tsx`, or can be trivially derived from the component's current JSDoc/prop usage.

---

## Common Pitfalls

### Pitfall 1: Phase 5 Service Dependency
**What goes wrong:** CONTEXT.md specifies that `CustomField`, `TemplatePayload`, and `TemplateSettings` should be co-located in `templatesService.ts`. Phase 5 creates this file. If Phase 6 runs before Phase 5, the import target does not exist.
**Why it happens:** Phase 6 depends on Phase 5 per ROADMAP.md.
**How to avoid:** The planner must sequence `CustomField` consolidation tasks after `templatesService.ts` exists, OR define `CustomField` as a temporary local interface in Phase 6 and move it in Phase 5. Given the roadmap ordering, Phase 5 runs first — the planner should note this dependency clearly.
**Warning signs:** `Cannot find module '../../../services/templatesService'` TypeScript error at import time.

### Pitfall 2: `Navbar.jsx` Rename
**What goes wrong:** CONTEXT.md says "second typing pass on Navbar.tsx" and notes Phase 5 may opportunistically rename it. If Phase 5 has not run, `Navbar.jsx` still exists and Phase 6 must rename it.
**Why it happens:** The roadmap shows Phase 5 as "Not started" — Phase 6 cannot assume Phase 5 renames happened.
**How to avoid:** The plan for Phase 6 Navbar work must include the rename step unconditionally (rename `.jsx` to `.tsx` if not already done).
**Warning signs:** Build error importing Navbar as `.tsx` when the file extension is still `.jsx`.

### Pitfall 3: TypeScript Strict Mode on Converted Files
**What goes wrong:** When `allowJs: true` is set, `.jsx` files are not type-checked at the same strictness as `.tsx`. Renaming to `.tsx` subjects the file to full strict checking immediately, potentially surfacing hidden type errors (especially implicit `any` on function parameters).
**Why it happens:** `strict: true` in tsconfig but `.jsx` files escape it.
**How to avoid:** After each rename, run `npx tsc --noEmit` in the client dir before committing. Fix any new errors before moving to the next file.
**Warning signs:** Build succeeds but `tsc --noEmit` reports errors — common pattern when converting `.jsx` with implicit `any` params.

### Pitfall 4: `teams` State in TeamVisibilityManager
**What goes wrong:** `const [teams, setTeams] = useState<any[]>([])` — replacing with a typed team interface requires knowing the team shape returned by `/api/committee/:uni_id/teams`.
**Why it happens:** No Team interface exists in the committee service yet (Phase 5 creates committeeService.ts).
**How to avoid:** Define a local `CommitteeTeam` interface in TeamVisibilityManager.tsx derived from the actual API response fields used in the component (`team_id: number`, `team_name: string`, `game_name: string`, `logo_url: string | null`).
**Warning signs:** The component uses `t.team_id`, `t.team_name`, `t.game_name` — those fields define the minimum required shape.

### Pitfall 5: `set()` helper `v: any` in Modals
**What goes wrong:** Replacing `set = (k: string, v: any)` with the typed generic `<K extends keyof EventFormData>` helper is a correct move but causes TypeScript to reject calls like `set('game_id', null)` if the form state type declares `game_id: number | null` — because TypeScript's constraint narrowing can struggle with union types in this pattern.
**Why it happens:** TypeScript generic constraint inference with union value types.
**How to avoid:** Use `Partial<EventFormData>` as the form state type, or keep `v: EventFormData[K]` and ensure the call site passes correctly typed values. Alternative: use a simple `setForm(prev => ({ ...prev, [k]: v }))` with explicit casts only where needed.
**Warning signs:** "Argument of type 'null' is not assignable to parameter of type 'never'" on `set('game_id', null)`.

---

## Code Examples

### ErrorBoundary Platform Name Source

The `homeTheme.js` config does not expose a platform name string — it is a visual theme object. The platform name "Sneaky's Esports Uni Hub" is used directly in the existing `Navbar.jsx` (`span` content: "Sneaky's Esports Uni Hub") and `About Page` heading. The ErrorBoundary should import from a config constant or use the same string literal used in Navbar.

The safest approach (avoiding circular dependency) is to define a small `client/src/config/platformConfig.ts`:
```typescript
export const PLATFORM_NAME = "Sneaky's Esports Uni Hub";
```
Or read it from the existing Navbar JSX string. Claude's Discretion applies here — the CONTEXT.md notes this as a discretion area.

### Existing Event/Achievement/Article Payload Types (HIGH confidence)

The following types exist in `client/src/types/universityProfile.ts` and are the canonical source of truth for modal prop typing:

- `EventPayload` — `{ title, description, event_date, end_date, location, game_id, event_type, link_url, is_visible, create_discord_event?, discord_event_sync? }`
- `AchievementPayload` — `{ competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible }`
- `ArticlePayload` — `{ title, content, cover_image_url, is_published }`

`EventFormData` (internal form state) mirrors `EventPayload` with `string` types for datetime fields (HTML input values). `AchievementFormData` mirrors `AchievementPayload` directly. `ArticleFormData` mirrors `ArticlePayload` directly. All three are safe to co-locate as interfaces in their respective modal files.

### Catalogued `any` Occurrences to Remediate (HIGH confidence — from direct file reads)

**client/src/components/templates/**

| File | Line Pattern | Replacement |
|------|-------------|-------------|
| `TemplateSelector.tsx:18` | `custom_fields?: any[]` | `custom_fields?: CustomField[]` (import from templatesService.ts) |
| `TemplateSelector.tsx:86` | `catch (err: any)` | `catch (err: unknown)` + type guard |
| `CreateTemplateModal.tsx:176` | `catch (err: any)` | `catch (err: unknown)` + type guard |
| `TemplateDetailModal.tsx:23` | `custom_fields?: any[]` | `custom_fields?: CustomField[]` |
| `TemplateDetailModal.tsx:26` | `settings?: { version: number; [key: string]: any }` | `settings?: TemplateSettings` |
| `TemplateDetailModal.tsx:351` | `(field: any, index: number)` in map | `(field: CustomField, index: number)` |
| `TemplateBoardPage.tsx:19` | `custom_fields?: any[]` | `custom_fields?: CustomField[]` |
| `TemplateBoardPage.tsx:22` | `settings?: { version: number; [key: string]: any }` | `settings?: TemplateSettings` |
| `TemplateBoardPage.tsx:144` | `catch (err: any)` | `catch (err: unknown)` + type guard |
| `TemplateBoardPage.tsx:188` | `(templateData: any)` callback param | `(templateData: TemplatePayload)` |
| `TemplateBoardPage.tsx:256` | `(templateData: any)` callback param | `(templateData: TemplatePayload)` |
| `TemplateBoardPage.tsx:312` | `let parsed: any` | `let parsed: TemplateSettings` |

**client/src/components/committee/page/**

| File | Line Pattern | Replacement |
|------|-------------|-------------|
| `TeamVisibilityManager.tsx:28` | `useState<any[]>([])` for teams | `useState<CommitteeTeam[]>([])` (local interface) |
| `TeamVisibilityManager.tsx:58` | `(t: any)` in forEach | `(t: CommitteeTeam)` |
| `TeamVisibilityManager.tsx:138` | `(team: any)` in map | `(team: CommitteeTeam)` |
| `EventModal.tsx:6` | `initial?: any` | `initial?: EventFormData` (co-located) |
| `EventModal.tsx:7` | `games: any[]` | `games: Game[]` (from Phase 5 service or local interface) |
| `EventModal.tsx:42` | `set = (k: string, v: any)` | typed generic helper |
| `EventModal.tsx:109` | `(g: any)` in map | `(g: Game)` |
| `EventsManager.tsx:111` | `catch (err: any)` | `catch (err: unknown)` + type guard |
| `EventsManager.tsx:130` | `catch (err: any)` | `catch (err: unknown)` + type guard |
| `EventsManager.tsx:172` | `(ev: any)` in map | typed Event shape (local interface or Phase 5 service type) |
| `EventsManager.tsx:221` | `(t: any)` in map | typed TrialEvent shape (local interface) |
| `AchievementModal.tsx:15` | `initial?: any` | `initial?: AchievementFormData` (co-located) |
| `AchievementModal.tsx:40` | `set = (k: string, v: any)` | typed generic helper |
| `ImageUpload.tsx:35` | `catch (err: any)` | `catch (err: unknown)` + type guard |
| `ArticleEditor.tsx:9` | `initial?: any` | `initial?: ArticleFormData` (co-located) |

**Note:** `TeamVisibilityManager.tsx:29` has `useState<any>(null)` for `config` state — this should also be typed using a `PageConfig` interface (already exists in `universityProfile.ts`).

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `.jsx` files skip strict checking | `.tsx` files subject to `strict: true` | React 17+ / TS 4.x | Immediate type error surfacing on conversion |
| `catch (e: any)` was valid in TypeScript ≤4.0 | `catch (e: unknown)` is the correct type since TS 4.0 | TypeScript 4.0 (2020) | `useUnknownInCatchVariables` is on by default with strict mode in TS 4.4+ |
| Class-based error boundaries | Still class-based — React has no hooks equivalent | React 16.6 (2018), unchanged | Phase 6 correctly uses class component |

**Deprecated/outdated:**
- `catch (err: any)`: Technically not deprecated but defeats type safety. TypeScript 4.4+ enables `useUnknownInCatchVariables` under `strict: true`, which makes `catch(err)` type `unknown` by default — so `catch (err: any)` is an explicit opt-out from safety. Replace with `unknown` + type guard.

---

## Open Questions

1. **Phase 5 templatesService.ts not yet created**
   - What we know: CONTEXT.md says `CustomField`, `TemplatePayload`, `TemplateSettings` go into `templatesService.ts`
   - What's unclear: Phase 5 is not started — this file does not exist at research time
   - Recommendation: Planner should sequence Phase 6 template/ tasks as dependent on Phase 5 completing. If Phase 6 is planned standalone, define a temporary minimal `templatesService.ts` stub in Wave 0 with just these three interfaces exported.

2. **Navbar.jsx rename — Phase 5 opportunistic or Phase 6 mandatory**
   - What we know: CONTEXT.md says "also: second typing pass on Navbar.tsx (renamed in Phase 5, untyped state)" — phrasing implies Phase 5 does the rename
   - What's unclear: Phase 5 is "opportunistic" about renames — not guaranteed
   - Recommendation: Planner should treat the Navbar rename as a Phase 6 task, not assume Phase 5 did it. The rename and typing pass are a single atomic task.

3. **Game type for EventModal.tsx `games: any[]`**
   - What we know: Phase 5 creates `publicService.ts` or `committeeService.ts` with a `Game` type. The game shape in EventModal is `{ game_id: number; game_name: string }`
   - What's unclear: Whether Phase 5 exports a `Game` type or just the fetch function
   - Recommendation: Define a minimal local `Game` interface in EventModal.tsx (`{ game_id: number; game_name: string }`) and update to import from Phase 5 service when available. This avoids a hard Phase 5 dependency.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (via vite.config.js `test` block) |
| Config file | `client/vite.config.js` — `test.environment: 'jsdom'`, `setupFiles: './src/tests/setup.ts'` |
| Quick run command | `cd client && npm test` |
| Full suite command | `cd client && npm test -- --coverage` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ARCH-03 | .tsx files compile without type errors | static (tsc) | `cd client && npx tsc --noEmit` | N/A — tsc check |
| ARCH-04 | No `any` annotation remains in templates/ or committee/page/ | static (grep) | `grep -rn ": any" client/src/components/templates/ client/src/components/committee/page/` | N/A — grep check |
| FRAG-02 | ErrorBoundary renders fallback UI on thrown error | unit | `cd client && npm test -- src/tests/components/ErrorBoundary.test.tsx` | ❌ Wave 0 |

The existing 97 frontend tests cover `src/utils/**` and `src/components/shared/**` only. Coverage thresholds are enforced at 100% for those paths. `ErrorBoundary.tsx` lives in `src/components/` (not `shared/`) so it does NOT fall under the 100% coverage threshold — no coverage enforcement pressure.

The ErrorBoundary test should verify:
- Renders children when no error thrown
- Renders fallback UI when a child throws
- Does not show error message or stack in fallback

### Sampling Rate
- **Per task commit:** `cd client && npx tsc --noEmit` (confirms no new TS errors)
- **Per wave merge:** `cd client && npm test` (97 existing tests pass; ErrorBoundary test passes)
- **Phase gate:** `cd client && npm test && npx tsc --noEmit` both green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `client/src/tests/components/ErrorBoundary.test.tsx` — covers FRAG-02 fallback render

*(All other requirements are verified by static analysis — tsc and grep — not runtime tests)*

---

## Sources

### Primary (HIGH confidence)
- Direct file reads: `client/src/components/templates/*.tsx`, `client/src/components/committee/page/*.tsx` — all `any` occurrences catalogued
- Direct file reads: `client/src/App.jsx`, `client/src/components/Navbar.jsx`, `client/src/pages/DashboardPage.jsx`, `client/src/pages/AboutPage.jsx`, `client/src/components/VerifyEmail.jsx`, `client/src/components/AuthSuccess.jsx` — current file contents confirmed
- Direct file reads: `client/src/contexts/AuthContext.tsx`, `client/src/types/universityProfile.ts` — existing types catalogued
- Direct file read: `client/vite.config.js` — test configuration confirmed
- Direct file read: `client/tsconfig.json` — `strict: true`, `allowJs: true`, `jsx: react-jsx` confirmed
- Direct file read: `.planning/phases/06-typescript-completeness/06-CONTEXT.md` — all decisions locked

### Secondary (MEDIUM confidence)
- React official documentation pattern for class-based ErrorBoundary — stable since React 16.6, unchanged through React 19

### Tertiary (LOW confidence)
- None

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already installed, verified from package.json and vite.config.js
- Architecture: HIGH — all files read directly; no assumptions about structure
- Pitfalls: HIGH — derived from direct analysis of actual file contents and phase dependencies
- any catalogue: HIGH — compiled from direct grep output and file reads

**Research date:** 2026-03-15
**Valid until:** 2026-04-15 (stable — no moving targets; all changes are internal to the codebase)
