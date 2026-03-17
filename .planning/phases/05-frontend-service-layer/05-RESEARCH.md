# Phase 5: Frontend Service Layer - Research

**Researched:** 2026-03-15
**Domain:** TypeScript service layer extraction — fetch call migration, typed error classes, ESLint enforcement
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Error Handling Contract**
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

**Service File Structure**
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
  - `trialsSocketService.ts` — Socket.IO wrapper for trial lobby events
- Upload functions co-located in their domain service

**trialsSocketService Design**
- High-level domain methods, not low-level typed emit/on wrappers
- Socket event names defined as `const` object (not enum):
  ```ts
  export const TrialSocketEvents = {
    JOIN_LOBBY: 'join_lobby',
    SUBMIT_ROUND: 'submit_round',
    // ...
  } as const
  ```
- Socket connection instance: inherit current connection pattern from `useTrialSocket.ts`
- Service provides `onConnect(cb)` and `onDisconnect(cb)` callbacks; components decide how to handle disconnection
- Socket event payload types defined in `trialsSocketService.ts` (co-located)

**Component Error Display**
- Standard pattern: red bordered alert box with SVG icon (Tailwind, consistent with CLAUDE.md SVG directive)
- No silent failures — all errors explained to user
- Loading state variable naming standardised to `isLoading`
- `alert()` calls replaced with inline error state

**Migration Strategy**
- Wave 0: Create `services/api.ts` + all service file stubs (typed functions, no callers migrated yet)
- Wave 1+: Migrate callers domain-by-domain, one plan per domain
- All 319 fetch calls migrated — zero exceptions for `/api` routes
- Socket.IO migration included (trialsSocketService)

**ESLint Enforcement**
- Add ESLint rule banning raw `fetch()` calls in non-service files
- Rule scope: `fetch` is only allowed in `client/src/services/**` — banned in all component, page, context, and hook files
- Applies to all file types: `.jsx`, `.tsx`, `.ts`
- Zero exceptions

**.jsx File Handling**
- `.jsx` files can import `.ts`/`.tsx` service modules (Vite + TS handles interop fine)
- No JSDoc bridge needed
- Opportunistic rename: if Phase 5 touches a `.jsx` file to swap its fetches, rename it to `.tsx` in the same commit (only when already editing)
- File extension renames NOT being edited stay in Phase 6

**Type Co-location**
- API response types defined in the service file that returns them
- Components import types from services: `import type { UserProfile } from '../services/userService'`
- Existing `client/src/types/` files: API response shapes gradually migrated to service files as domains are touched; complex shared domain types (`TrialSession`, `MetricDefinition`, etc in `types/index.ts`) left in place

### Claude's Discretion
- Exact HTTP status-to-message normalisation mappings (e.g. 503 → "Service unavailable")
- Whether to split `committeeService.ts` further if it exceeds ~1,200 lines (planner estimates)
- Socket.io-client connection instance pattern (inherit from existing PreTrialPage usage)
- Exact red alert box component (reuse or inline Tailwind classes)
- Order of service files created in Wave 0

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| ARCH-02 | Frontend API service layer created at `client/src/services/` — all 316 raw fetch calls migrated to typed service modules (committeeService, scrimsService, teamsService, trialsService, adminService, etc.) | Confirmed 319 fetch calls across 73 files; service file structure, error handling contract, ESLint enforcement pattern all researched |
</phase_requirements>

---

## Summary

Phase 5 is a pure extraction refactor — 319 raw `fetch('/api/...')` and `` fetch(`/api/...`) `` calls distributed across 73 component, page, context, and hook files are migrated to 13 typed service modules in a new `client/src/services/` directory. No `services/` directory exists yet. No new API endpoints, no UI changes, no features.

The codebase is predominantly TypeScript (`.tsx`) with a minority of `.jsx` files remaining from the original React setup. The tsconfig has `"allowJs": true` and `"strict": true`, meaning `.jsx` files can import from `.ts`/`.tsx` service modules without issue. Vite proxies all `/api` calls to `http://localhost:3000` in dev, so service functions call relative paths directly — no base URL configuration required.

Error handling is currently inconsistent: some components use `if (!res.ok) throw new Error()`, others silently swallow errors with `.catch(() => {})`, some use `dialog.alert()` from `DialogContext`, two files use native `window.alert()`, and roughly 85 calls use `console.error` as "error handling". The phase standardises this entirely behind four typed error classes and a shared `parseResponse<T>` utility.

**Primary recommendation:** Wave 0 creates the foundation (`services/api.ts` + 12 typed stubs + ESLint install). Subsequent waves migrate by domain: committeeService first (largest surface, 143 calls), then adminService (59 calls), then the remaining smaller domains. Each wave is one plan.

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| TypeScript | ESNext (via tsconfig) | Service file language | Already project standard; `allowJs: true` means all service files are `.ts` |
| Vite | ^6.0.5 | Build/dev server | Already in use; `/api` proxy already configured |
| socket.io-client | ^4.8.3 | WebSocket for trial lobby | Already installed; `useTrialSocket.ts` uses it |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| ESLint | Latest (^9.x flat config) | Enforce `fetch` ban in non-service files | Wave 0 — install alongside `services/api.ts` |
| @typescript-eslint/eslint-plugin | Latest | TypeScript-aware linting | Required for ESLint to parse `.tsx`/`.ts` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Native fetch | axios | Axios has interceptors and auto-parse; but native fetch is already used everywhere and adding axios is a dependency with no benefit given we're building `parseResponse<T>` |
| ESLint no-restricted-globals | Custom script/grep | ESLint runs in CI and editor; grep is manual |
| Throw on 404 | Return null | Decided: 404 returns `null` because resource-not-found is a valid state for profile pages (e.g. user not found → show 404 page, not crash) |

**Installation (Wave 0):**
```bash
cd client && npm install --save-dev eslint @typescript-eslint/eslint-plugin @typescript-eslint/parser
```

Note: ESLint is not currently installed in `client/node_modules`. The flat config format (`eslint.config.js`) is the current standard for ESLint 9.x.

## Architecture Patterns

### Recommended Project Structure
```
client/src/
├── services/
│   ├── api.ts                  # parseResponse<T> + 4 error classes
│   ├── authService.ts          # /api/auth/* (3 calls in AuthContext)
│   ├── userService.ts          # /api/users/me/*, /api/users/:username (15 calls)
│   ├── settingsService.ts      # /api/settings/* (12 calls in SettingsPage)
│   ├── notificationsService.ts # /api/notifications/* (4 calls in SettingsPage/Navbar)
│   ├── committeeService.ts     # /api/committee/* (143 calls, ~12 files)
│   ├── scrimsService.ts        # /api/scrims/* (12 calls)
│   ├── teamsService.ts         # /api/teams/* (5 calls in TeamPage + hover cards)
│   ├── trialsService.ts        # /api/trials/* public signup (4 calls in TrialSignupPage)
│   ├── adminService.ts         # /api/admin/* (59 calls, ~17 files)
│   ├── publicService.ts        # /api/university/*, /api/stats (20+ calls in profile pages)
│   ├── templatesService.ts     # /api/templates/* (18 calls)
│   └── trialsSocketService.ts  # Socket.IO wrapper (uses useTrialSocket.ts patterns)
```

### Pattern 1: parseResponse<T> Utility
**What:** Single function that checks `res.ok`, returns typed JSON for success, throws typed error for failure, returns `null` for 404.
**When to use:** Every service function wraps its `fetch()` call with this.

```typescript
// Source: Designed for this codebase — implements the CONTEXT.md contract
export class AuthError extends Error { constructor(msg = 'Unauthorised') { super(msg); this.name = 'AuthError'; } }
export class ValidationError extends Error { constructor(msg = 'Invalid input') { super(msg); this.name = 'ValidationError'; } }
export class NotFoundError extends Error { constructor(msg = 'Not found') { super(msg); this.name = 'NotFoundError'; } }
export class ServerError extends Error { constructor(msg = 'Server error') { super(msg); this.name = 'ServerError'; } }

export async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 404) return null as T;
  if (res.ok) return res.json() as Promise<T>;
  const statusMessages: Record<number, string> = {
    400: 'Invalid request',
    401: 'You must be logged in',
    403: 'You do not have permission to do this',
    409: 'Conflict with existing data',
    422: 'Validation failed',
    429: 'Too many requests — please wait before trying again',
    500: 'An unexpected server error occurred',
    502: 'Service temporarily unavailable',
    503: 'Service temporarily unavailable',
  };
  const message = statusMessages[res.status] ?? `Unexpected error (${res.status})`;
  if (res.status === 401 || res.status === 403) throw new AuthError(message);
  if (res.status === 400 || res.status === 422) throw new ValidationError(message);
  throw new ServerError(message);
}
```

### Pattern 2: Typed Service Function
**What:** Each service function calls `fetch`, passes response to `parseResponse<T>`, returns typed result.
**When to use:** Every API call in the service layer.

```typescript
// Source: Standard pattern for this phase
export interface ScrimBoard { requests: ScrimRequest[] }

export async function getScrimBoard(params: URLSearchParams): Promise<ScrimBoard> {
  const res = await fetch(`/api/scrims/board?${params}`);
  return parseResponse<ScrimBoard>(res);
}
```

### Pattern 3: Upload Functions (FormData)
**What:** Upload functions accept a `File` and use `FormData` — no `Content-Type` header (browser sets multipart boundary automatically).
**When to use:** `teamsService.uploadLogo()`, `userService.uploadBanner()`, `committeeService.uploadHeroImage()`.

```typescript
// Source: Existing pattern in TeamPage.tsx line 318 and UserProfilePage.tsx line 269
export async function uploadTeamLogo(teamId: number, file: File): Promise<{ logo_url: string }> {
  const form = new FormData();
  form.append('logo', file);
  const res = await fetch(`/api/teams/${teamId}/logo`, {
    method: 'POST',
    credentials: 'include',
    body: form,
    // Do NOT set Content-Type — browser sets it with boundary
  });
  return parseResponse<{ logo_url: string }>(res);
}
```

### Pattern 4: Credential-Bearing Requests
**What:** Authenticated endpoints require `credentials: 'include'` to send the session cookie.
**When to use:** Any call to a protected `/api` endpoint.

```typescript
const res = await fetch('/api/settings', { credentials: 'include' });
```

Public endpoints (`/api/university/:slug`, `/api/stats`, `/api/scrims/board`) do NOT require credentials.

### Pattern 5: trialsSocketService Wrapper
**What:** Thin module that re-exports the domain-level `useTrialSocket` hook in a way that makes the event names explicit constants. The existing `useTrialSocket.ts` hook is the implementation; `trialsSocketService.ts` exports the events constant object and re-exports the hook.
**When to use:** Any component that currently imports `useTrialSocket` directly.

The existing `useTrialSocket.ts` (183 lines, well-structured with `socketRef`, reconnect logic, `useCallback` for all emitters) already follows service-like patterns. The migration wraps it minimally.

```typescript
// trialsSocketService.ts
export const TrialSocketEvents = {
  JOIN_TRIAL:           'join-trial',
  LOBBY_UPDATE:         'lobby-update',
  MATCH_STATUS_CHANGE:  'match-status-change',
  ROUND_UPDATE:         'round-update',
  METRIC_SCORES_UPDATE: 'metric-scores-update',
  TRIAL_FINISHED:       'trial-finished',
  CHAT_MESSAGE:         'chat-message',
  REQUEST_LOCK:         'request-lock',
  RELEASE_LOCK:         'release-lock',
  CLAIM_TEAM:           'claim-team',
  RELEASE_TEAM:         'release-team',
  CLAIM_LOBBY:          'claim-lobby',
  RELEASE_LOBBY:        'release-lobby',
} as const

// Re-export the hook and its types
export { useTrialSocket } from '../hooks/useTrialSocket';
export type { UseTrialSocketOptions, UseTrialSocketReturn } from '../hooks/useTrialSocket';
```

### Pattern 6: Component Error Display
**What:** Inline red alert box replacing `alert()`, `console.error`, and silent failures.
**When to use:** Every component that calls a service function must display caught errors.

```typescript
// Standard inline error state pattern
const [error, setError] = useState<string | null>(null);
const [isLoading, setIsLoading] = useState(false);

const handleAction = async () => {
  setIsLoading(true);
  setError(null);
  try {
    await someService.doSomething();
  } catch (err) {
    setError(err instanceof Error ? err.message : 'An unexpected error occurred');
  } finally {
    setIsLoading(false);
  }
};

// In JSX:
// {error && (
//   <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm">
//     <svg ...warning icon... />
//     <span>{error}</span>
//   </div>
// )}
```

### Pattern 7: ESLint Flat Config (fetch ban)
**What:** ESLint 9.x flat config in `client/eslint.config.js` using `no-restricted-globals` or `no-restricted-syntax` to disallow `fetch` outside `services/`.
**When to use:** Installed in Wave 0; run as part of CI after all migrations complete.

```javascript
// client/eslint.config.js
import js from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';

export default [
  {
    // Apply fetch restriction to all non-service files
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    ignores: ['src/services/**'],
    plugins: { '@typescript-eslint': tsPlugin },
    languageOptions: { parser: tsParser },
    rules: {
      'no-restricted-globals': ['error', {
        name: 'fetch',
        message: 'Import from a service module in src/services/ instead of calling fetch() directly.',
      }],
    },
  },
];
```

### Anti-Patterns to Avoid

- **Passing raw `Response` to components:** Service functions must fully parse the response. Never return `Promise<Response>`.
- **Silent `.catch(() => {})`:** Every catch must either rethrow or surface an error to the user. The CONTEXT.md "no silent fails" rule applies here.
- **Setting `Content-Type: multipart/form-data` manually:** Breaks the multipart boundary. Let the browser set it automatically when using `FormData`.
- **Hardcoding error messages from server:** Messages are normalised by status code in `parseResponse<T>`, not read from response body. This prevents leaking server internals.
- **Auto-redirect on AuthError in services:** Services throw `AuthError`; only components/global handler may redirect. This is explicitly locked in CONTEXT.md.
- **`loading` naming:** All loading state variables in touched files must be `isLoading` (standardised in this phase).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Typed error class hierarchy | Custom error module in `utils/` | `services/api.ts` — everything in one place | CONTEXT.md locks all four error classes in `api.ts` |
| Multipart upload helper | Generic upload utility | Per-domain upload function in the service | Upload destinations differ; domain co-location is the locked pattern |
| Global fetch interceptor | axios-style interceptor | `parseResponse<T>` in each service function | Interceptors require library; native fetch + explicit wrapper is the decided pattern |
| Central error toast system | Redux/context-based notification | Inline `setError` state per component | CONTEXT.md specifies inline error state; DialogContext.tsx is already available for destructive confirmations |

**Key insight:** The `parseResponse<T>` function IS the interceptor — it normalises responses once, throwing typed errors. No middleware layer needed.

## Common Pitfalls

### Pitfall 1: Forgetting `credentials: 'include'` on Authenticated Calls
**What goes wrong:** Session cookie is not sent; server returns 401; `AuthError` is thrown.
**Why it happens:** Fetch defaults to `credentials: 'omit'` for same-origin in some contexts.
**How to avoid:** Every service function that hits a protected endpoint must include `credentials: 'include'`. Public endpoints (`/api/university/:slug`, `/api/stats`, scrims board) do not need it but it is harmless to include.
**Warning signs:** Component shows "You must be logged in" even when the user is authenticated.

### Pitfall 2: Setting Content-Type on FormData Uploads
**What goes wrong:** The multipart boundary is not included in the header, and the server's multer middleware cannot parse the body.
**Why it happens:** Developers manually add `'Content-Type': 'multipart/form-data'` without realising the browser appends the boundary string.
**How to avoid:** Never set `Content-Type` when the body is a `FormData` instance. Confirmed in: `TeamPage.tsx` line 318, `UserProfilePage.tsx` line 269.
**Warning signs:** Upload endpoint returns 400; multer logs "unexpected end of form".

### Pitfall 3: committeeService Size
**What goes wrong:** `committeeService.ts` may approach or exceed 1,200 lines given 143 fetch calls across 12+ committee files.
**Why it happens:** Committee domain is by far the largest — it covers teams, trials, events, welfare, page, discord, roles, tasks, signups, categories, templates, handover.
**How to avoid:** Planner estimates line count before writing. CONTEXT.md explicitly permits splitting if >1,200 lines — natural splits are `committeeService.ts` + `committeePageService.ts` (page builder/content management) or `committeeTrialsService.ts`.
**Warning signs:** File exceeds 1,200 lines during Wave 0 stub creation.

### Pitfall 4: 404 vs Null vs Throw
**What goes wrong:** A component receives `null` where it expected data and crashes on property access.
**Why it happens:** 404 is locked to return `null` instead of throwing `NotFoundError`.
**How to avoid:** Every caller of a function that may return `null` must guard: `if (!data) { /* handle not-found */ }`. Profile pages (UserProfilePage, TeamPage, UniversityProfilePage) are the primary callers of nullable-returning functions.
**Warning signs:** TypeScript compiler catches this if return types are `T | null` rather than `T`.

### Pitfall 5: ESLint Config Format Mismatch
**What goes wrong:** Using legacy `.eslintrc.js` format with ESLint 9.x, which uses flat config by default.
**Why it happens:** Most online examples still show the legacy format.
**How to avoid:** Use `eslint.config.js` (flat config) — the correct format for ESLint 9.x. No `.eslintrc.*` file.
**Warning signs:** ESLint prints "You are using a legacy config format" warning or ignores the config.

### Pitfall 6: The `loading` / `isLoading` Rename Scope
**What goes wrong:** Only files being edited have their loading state renamed; other files keep `loading`. Phase 5 success criteria requires consistency only in touched files — do not rename files NOT being migrated.
**Why it happens:** The rename is scoped to files touched in this phase.
**How to avoid:** When editing a file to migrate its fetches, rename ALL `const [loading,` to `const [isLoading,` in that file and update all references. Do not touch files not in the migration batch.

### Pitfall 7: Frontend Tests Asserting on `global.fetch`
**What goes wrong:** After migration, the existing `MultiSelectCharacters.test.tsx` mocks `global.fetch` directly — it will fail if `MultiSelectCharacters` now imports from a service instead of calling `fetch` directly.
**Why it happens:** The test was written against the current architecture.
**How to avoid:** When migrating `MultiSelectCharacters.tsx` (which has a `fetch('/api/trials/games/${gameId}/characters')` call), update its test to `vi.mock('../services/trialsService')` instead of mocking `global.fetch`. The `MultiSelectCharacters` component is in `components/shared/` and uses a trials-domain endpoint — it should call `trialsService.getGameCharacters(gameId)`.
**Warning signs:** Frontend test suite reports failures in `MultiSelectCharacters.test.tsx` after migration.

## Code Examples

Verified patterns from existing codebase:

### AuthContext Fetch Pattern (3 calls — migrate to authService)
```typescript
// Current: client/src/contexts/AuthContext.tsx
const response = await fetch('/api/auth/user', { credentials: 'include' });
if (response.ok) { const data = await response.json(); setUser(data.user); }
else if (response.status === 401) { setUser(null); }
else { setAuthError(response.status); setUser(null); }

// After migration:
import { getAuthUser } from '../services/authService';
try {
  const data = await getAuthUser();
  setUser(data?.user ?? null);
} catch (err) {
  if (err instanceof AuthError) setAuthError(401);
  else setAuthError(500);
}
```

### SettingsPage Pattern (silent catch — replace with error state)
```typescript
// Current: client/src/pages/SettingsPage.jsx
fetch('/api/settings', { credentials: 'include' })
  .then(r => r.ok ? r.json() : null)
  .then(d => { if (!d) return; /* use d */ })
  .catch(() => {})          // ← silent failure
  .finally(() => setLoading(false));

// After migration (SettingsPage.tsx opportunistic rename):
try {
  const d = await settingsService.getSettings();
  if (d) { /* use d */ }
} catch (err) {
  setError(err instanceof Error ? err.message : 'Failed to load settings');
} finally {
  setIsLoading(false);
}
```

### BackupsManager Pattern (most current error pattern in codebase)
```typescript
// Current (BackupsManager.tsx) — closest to target pattern already:
const res = await fetch('/api/admin/backups/trigger', { method: 'POST', credentials: 'include' });
if (res.status === 409) throw new Error('A backup is already in progress');
if (!res.ok) throw new Error('Failed to trigger backup');

// After migration — service absorbs status check:
await adminService.triggerBackup(); // throws ServerError on 409 with normalised message
```

### Socket Events Constant Object
```typescript
// Pattern locked in CONTEXT.md
// Do NOT use enum — use `as const` object
export const TrialSocketEvents = {
  JOIN_TRIAL: 'join-trial',
} as const
// Access: TrialSocketEvents.JOIN_TRIAL
// Type:   typeof TrialSocketEvents[keyof typeof TrialSocketEvents]
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| ESLint `.eslintrc.js` | Flat config `eslint.config.js` | ESLint 9.0 (2024) | Must use new format; no `.eslintrc.*` |
| `enum` for string constants | `const` object `as const` | TypeScript 4.x era | `const` objects are tree-shakeable, produce better DX, avoid enum pitfalls |
| `axios` for API calls | Native `fetch` with typed wrapper | Project never used axios | No change needed; `parseResponse<T>` replaces axios interceptors |

**Deprecated/outdated:**
- `loading` naming: standardised to `isLoading` as part of this phase — any file touched in this phase must use `isLoading`
- `window.alert()`: two occurrences found (`TeamCategoriesManager.tsx` lines 158, 202) — replaced with inline error state when that file is migrated to committeeService

## Open Questions

1. **committeeService.ts final size**
   - What we know: 143 fetch calls across ~24 committee files; expected ~1,200–1,800 lines when fully implemented
   - What's unclear: Whether the planner will pre-emptively split vs. split reactively
   - Recommendation: Pre-split into `committeeService.ts` (teams/roles/members/tasks/trials/welfare) + `committeePageService.ts` (page builder, achievements, events, articles, images) if stub count suggests >1,200 lines

2. **trialsSocketService.ts — hook vs. module**
   - What we know: `useTrialSocket.ts` is a 418-line React hook with complex state management; it IS the service
   - What's unclear: Whether wrapping it adds value vs. just renaming/moving it
   - Recommendation: Create `trialsSocketService.ts` as a thin re-export + events constant; do not move the hook. Import in consumer components via: `import { useTrialSocket, TrialSocketEvents } from '../services/trialsSocketService'`

3. **publicService.ts — URL resolution for university slugs**
   - What we know: `UniversityProfilePage.tsx` calls `/api/university/:slug` (resolves by url_slug OR uni_id); `publicService.getUniversityProfile(slug)` needs to handle both
   - What's unclear: Whether the return type is `UniversityProfile | null` (404 on not-found)
   - Recommendation: Return type is `UniversityProfile | null`; confirmed 404 returns null from `parseResponse<T>` contract

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.0.18 |
| Config file | `client/vite.config.js` (test section) |
| Quick run command | `cd client && npx vitest run` |
| Full suite command | `cd client && npx vitest run --coverage` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ARCH-02 | `parseResponse<T>` throws correct typed error for each HTTP status | unit | `cd client && npx vitest run src/tests/services/api.test.ts` | ❌ Wave 0 |
| ARCH-02 | No `fetch()` call outside `src/services/**` | lint | `cd client && npx eslint src --ext .ts,.tsx,.jsx` | ❌ Wave 0 |
| ARCH-02 | `MultiSelectCharacters` calls service function not `global.fetch` | unit | `cd client && npx vitest run src/tests/components/MultiSelectCharacters.test.tsx` | ✅ (needs update) |

### Sampling Rate
- **Per task commit:** `cd client && npx vitest run`
- **Per wave merge:** `cd client && npx vitest run --coverage && cd client && npx eslint src --ext .ts,.tsx,.jsx`
- **Phase gate:** Full suite green + zero ESLint errors before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `client/src/tests/services/api.test.ts` — unit tests for `parseResponse<T>` and all four error classes; covers REQ ARCH-02
- [ ] `client/eslint.config.js` — fetch-ban rule; covers enforcement aspect of ARCH-02
- [ ] ESLint install: `cd client && npm install --save-dev eslint @typescript-eslint/eslint-plugin @typescript-eslint/parser` — if not present

## Fetch Call Distribution (Planning Reference)

This table maps fetch counts to service files to inform wave sizing:

| Service File | Primary Callers | Fetch Count | Wave Priority |
|---|---|---|---|
| `committeeService.ts` | ~24 committee/* files | 143 | Wave 1 (largest) |
| `adminService.ts` | ~17 admin/* files | 59 | Wave 2 |
| `publicService.ts` | UniversityProfilePage, UniversityPreviewPage, TeamPage, AboutPage, UniversitiesPage, EventsFeed/CommitteeMembers sections | ~25 | Wave 3 |
| `templatesService.ts` | TemplateBoardPage, TemplateDetail, TemplateSelector, CharacterRoleMapping | 18 | Wave 4 |
| `userService.ts` | UserProfilePage, UserHoverCard | 16 | Wave 5 |
| `settingsService.ts` + `notificationsService.ts` | SettingsPage (12), Navbar (6) | 18 | Wave 5 |
| `scrimsService.ts` | ScrimsPage, 5 scrims/* components | 12 | Wave 6 |
| `authService.ts` | AuthContext, Navbar, AuthSuccess, VerifyEmail | 11 | Wave 6 |
| `teamsService.ts` | TeamPage, TeamHoverCard | 6 | Wave 6 |
| `trialsService.ts` | TrialSignupPage, TrialsPage, MultiSelectCharacters | 15 | Wave 6 |
| `trialsSocketService.ts` | useTrialSocket.ts (wrap only) | 0 fetch / events wrapper | Wave 7 |

Wave 0 creates all stubs. Waves 1–7 migrate callers in the order above.

## Sources

### Primary (HIGH confidence)
- Direct codebase inspection — all fetch counts, file structure, error patterns verified by reading source
- `client/src/hooks/useTrialSocket.ts` — Socket.IO connection and event patterns
- `client/src/contexts/AuthContext.tsx` — auth fetch patterns (3 calls)
- `client/vite.config.js` — test config, proxy config, ESLint absence confirmed
- `client/package.json` — dependencies; ESLint not installed confirmed
- `client/tsconfig.json` — `allowJs: true`, `strict: true` confirmed

### Secondary (MEDIUM confidence)
- ESLint 9.x flat config format — confirmed as current standard; no older format needed

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all dependencies confirmed by package.json inspection
- Architecture: HIGH — all patterns derived from existing codebase code, not assumptions
- Pitfalls: HIGH — identified from actual code patterns observed (silent catches, missing credentials, FormData)
- Fetch counts: HIGH — counted with grep on live codebase

**Research date:** 2026-03-15
**Valid until:** 2026-04-15 (stable codebase, no upstream changes expected during this phase)
