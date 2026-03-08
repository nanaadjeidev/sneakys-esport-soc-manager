# Coding Conventions

**Analysis Date:** 2026-03-08

## Naming Patterns

**Files:**
- React components: PascalCase `.tsx` (preferred for new code) or `.jsx` (legacy) — `GameBadge.tsx`, `MatchCard.tsx`, `CreateTrialModal.tsx`
- React pages: PascalCase `.tsx`/`.jsx` in `client/src/pages/` — `TrialsPage.tsx`, `UniversityProfilePage.tsx`
- Utility modules: camelCase `.ts` — `matchUtils.ts`, `gameAssets.ts`
- Server routes: camelCase `.js` — `committee.js`, `scrims.js`, `teams.js`
- Server utilities: camelCase `.js` — `trialHelpers.js`, `logContext.js`, `auditLog.js`
- Middleware: camelCase `.js` — `permissions.js`, `adminAuth.js`
- Test files: mirror source file name + `.test.{js,ts,tsx}` suffix

**Functions (TypeScript/React):**
- Components: PascalCase named exports — `export const GameBadge = ...`, `export const MatchCard = ...`
- Hooks: camelCase prefixed with `use` — `useAuth`, `useTrialSocket`
- Utility functions: camelCase exports — `getPlayerComfortForRole`, `canAssignPlayerToSlot`
- Event handlers: `handle` prefix or inline arrow — `onClick={() => setOpen(v => !v)}`

**Functions (Node.js server):**
- Route handlers: inline `async (req, res) => {}` arrow functions
- Module-scoped helpers: camelCase — `requireCaptain`, `loadPlayerData`, `loadCharacterData`
- Exported middleware factories: camelCase — `requirePermission`, `requirePresident`, `hasPermission`
- Logging event names: dot-notation namespaced strings — `'scrim.board.fetch_failed'`, `'auth.login'`, `'permissions.check_failed'`

**Variables:**
- Local: camelCase — `userId`, `uniId`, `gameId`, `captainTeamId`
- Destructured route params: snake_case matching DB column names — `const { uni_id } = req.params`
- Constants/lookup objects: SCREAMING_SNAKE_CASE — `FLEX_ROLE_ID`, `STATUS_STYLE`, `MATCH_TYPE_STYLE`, `COLOURS`
- DB query results: conventionally named `result` with `.rows[0]` access

**Types (TypeScript):**
- Interfaces: PascalCase — `GameOption`, `Player`, `RoleSlot`, `AuthContextType`
- Props interfaces: `{ComponentName}Props` suffix — `PremiumBadgeProps`, `GameSelectProps`
- Union literal types for constrained values: `match_type: 'scrim' | 'exhibition'`
- Explicit `| null` rather than optional: `avatar_url: string | null`
- Type-only imports: `import type { GameOption } from '../../components/shared/GameBadge'`

**Database identifiers:**
- Tables: mixed — PascalCase for some (`"User"`, `TrialSession`), lowercase for others (`university`, `team`, `game`). PascalCase tables must be double-quoted in SQL.
- Columns: snake_case throughout — `user_id`, `uni_id`, `game_id`, `trial_session_id`

## Code Style

**Formatting:**
- No Prettier or ESLint config detected — style is enforced by convention
- Indentation: 2 spaces
- Quotes: single quotes in JS/TS logic; double quotes in JSX attribute values
- Semicolons: always present
- Trailing commas: used in multi-line objects and arrays

**TypeScript strictness:**
- `client/tsconfig.json` has `"strict": true` and `"allowJs": true`
- Pre-existing strict errors are noted in project memory as non-blocking to the build
- Inline prop types for small/single-use components:
  ```tsx
  export const GameBadge = ({ game, size = 'sm', className = '' }: {
    game: GameOption;
    size?: 'xs' | 'sm' | 'md';
    className?: string;
  }) => { ... }
  ```
- Separate named `interface` declarations for reusable or larger types

**File extensions:**
- Legacy files use `.jsx` (e.g., `Homepage.jsx`, `Navbar.jsx`, `SettingsPage.jsx`)
- New code must use `.tsx` for components and `.ts` for utilities
- Both coexist due to `allowJs: true`

## Import Organization

**Client (TypeScript/React):**
1. React and named hooks — explicit named imports; do NOT use `import React` (older `MultiSelectCharacters.tsx` is an exception, do not copy)
2. Third-party packages — `react-router-dom`, `socket.io-client`
3. Internal contexts/hooks — `../../contexts/AuthContext`
4. Internal shared components — `../shared/GameBadge`
5. Internal types — `../../types`
6. Internal utils — `../../utils/matchUtils`

**Server (ES Modules):**
1. Core Node.js — `import fs from 'fs'`, `import path from 'path'`, `import { fileURLToPath } from 'url'`
2. Third-party — `import express from 'express'`, `import multer from 'multer'`
3. Internal middleware — `import { requirePermission } from '../middleware/permissions.js'`
4. Internal utils — `import logger from '../utils/logger.js'`, `import { ctx } from '../utils/logContext.js'`

**Path aliases:** None configured — all imports use relative paths.

**Module system:** Both `client/` and `server/` use ES Modules (`"type": "module"` in their respective `package.json`). Server import specifiers must always include the `.js` extension.

**ESM boilerplate required in any server file needing `__dirname`:**
```js
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
```

## Error Handling

**Server routes — standard pattern:**
```js
// Early return guards before try/catch
if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
if (!game_id) return res.status(400).json({ error: 'game_id is required' });
if (!isMember.rows[0].is_member) return res.status(403).json({ error: 'Not a committee member' });

// try/catch wraps all DB operations
try {
  const result = await req.db.query('SELECT ...', [params]);
  res.json({ requests: result.rows });
} catch (error) {
  logger.error('scrim.board.fetch_failed', ctx(req, { event: 'scrim.board.fetch_failed', error: error.message }));
  res.status(500).json({ error: 'Failed to fetch board' });
}
```

**Response shape conventions:**
- Errors: always `{ error: 'human-readable message' }` with a matching HTTP status code; never expose raw DB errors or stack traces
- Successful mutations: `{ success: true }` or `{ success: true, id: newId }`
- Successful reads: named key matching the resource type — `{ members: [...] }`, `{ requests: [...] }`, `{ roles: [...] }`

**Client components — standard loading/error pattern:**
```tsx
const [loading, setLoading] = useState(false);
const [error, setError] = useState('');

const handleAction = async () => {
  setLoading(true);
  setError('');
  try {
    const res = await fetch('/api/...', { method: 'POST', credentials: 'include', ... });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || 'Something went wrong');
      return;
    }
    onUpdate();
  } catch {
    setError('Network error');
  } finally {
    setLoading(false);
  }
};
```

**Middleware utilities — safe-default pattern:**
```js
// Return false (never throw) so callers always get a usable boolean
export async function hasPermission(db, userId, uniId, permissionType, ...) {
  try {
    const result = await db.query(...);
    return result.rows[0].has_permission;
  } catch (error) {
    logger.error('permissions.check_failed', { userId, uniId, permissionType, error: error.message });
    return false; // safe default on error — never leave callers unhandled
  }
}
```

## Logging

**Framework:** Winston (`server/utils/logger.js`) with `winston-daily-rotate-file`.
- Error log: 30-day retention, gzip-compressed — `server/logs/error-YYYY-MM-DD.log`
- Combined log: 14-day retention, gzip-compressed — `server/logs/combined-YYYY-MM-DD.log`
- Dev console: colourised, `HH:mm:ss` timestamp
- Prod console: `warn+` only, JSON format

**Always use structured event names + `ctx` helper:**
```js
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

// Format: logger.level('domain.entity.action', ctx(req, { event: '...', ...fields }))
logger.info('auth.login', ctx(req, { event: 'auth.login', isNewUser: true, discordId }));
logger.error('scrim.result.submit.failed', ctx(req, { event: 'scrim.result.submit.failed', matchId, error: error.message }));
```

**`ctx(req, extra)` always attaches `userId` and `ip` — defined in `server/utils/logContext.js`:**
```js
export function ctx(req, extra = {}) {
  return { userId: req.session?.userId ?? null, ip: getIp(req), ...extra };
}
```

**`console.warn` exception:** `server/routes/committee.js` intentionally uses `console.warn` for Discord bot degradation paths where the side effect must not block the main response. All other route errors use `logger.error`.

**CLI scripts** (`run_migration.js`, `seedTrial.js`) use `console.log` — acceptable, they are not part of the server process.

## Comments

**JSDoc on exported server utility functions** (e.g., `server/middleware/permissions.js`, `server/utils/logContext.js`):
```js
/**
 * Check if user has a specific permission
 * @param {object} db - Database connection
 * @param {number} userId - User ID to check
 * @param {number} uniId - University ID context
 * @param {string} permissionType - Permission to check (e.g., 'manage_teams')
 * @returns {Promise<boolean>}
 */
```

**Section dividers in large route files** (e.g., `server/routes/committee.js`, `server/routes/scrims.js`):
```js
// ============================================================================
// COMMITTEE MEMBERS
// ============================================================================

// ─── Public endpoints ─────────────────────────────────────────────────────────
```

**Inline comments:** Used on non-obvious security checks, intentional fallback branches, and deliberate design decisions. Avoid restating what the code obviously does.

**No commented-out code:** Project rule — dead commented-out legacy blocks are forbidden.

## Function Design

**Size:**
- Route handlers inline all business logic — `server/routes/committee.js` is 7215 lines, `server/routes/admin.js` is 2714 lines. No dedicated service layer.
- Utility functions in `server/utils/` are small and single-purpose.
- Some client components are large (e.g., `CreateTrialModal.tsx` at 1936 lines, `TrialSignupsList.tsx` at 1063 lines) — complex forms are not decomposed into sub-components.

**Parameters:**
- Route handlers: `async (req, res) => {}` — always async
- Server utilities: positional `(db, userId, uniId, ...)` matching natural call-site readability
- Middleware factories use named params with defaults: `requirePermission('perm', gameIdParam = null, teamIdParam = null)`
- React components: destructured props with defaults in the function signature

**Return values:**
- Server utilities: raw values or booleans — never `res` responses
- Route handlers: `return res.status(N).json(...)` to exit early; final `res.json(...)` at end of happy path
- React components: JSX element

## Module Design

**Exports:**
- Server route files: `export default router` (Express Router instance) — single default export
- Server utility files: named exports for all functions, no default export
- React component files: named `export const Component = ...` plus `export default Component` as an alias
- Context files: export both the Provider component and the hook — `export const AuthProvider`, `export const useAuth`
- TypeScript shared types: named `interface`/`type` exports from `client/src/types/index.ts`

**Barrel files:**
- `client/src/types/index.ts` acts as a barrel for shared trial/match types
- `client/src/components/templates/` uses an index file for its exports
- No barrel `index.ts` exists in page, shared component, or route directories — import each by direct path

## React Patterns

**State management:**
- Local `useState` for all UI state — no global state library (no Redux, no Zustand)
- Separate loading flags per data domain: `loadingBoard`, `loadingMyMatches`
- `useCallback` used for fetch functions that appear as `useEffect` dependencies

**Context pattern:**
```tsx
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
```

**API calls:**
- Made directly inside components with `fetch` — no centralised API client
- Always pass `credentials: 'include'` on authenticated requests
- No axios on the client — plain `fetch` throughout

---

*Convention analysis: 2026-03-08*
