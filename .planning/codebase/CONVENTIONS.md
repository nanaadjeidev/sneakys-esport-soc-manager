# Coding Conventions

**Analysis Date:** 2026-04-15

## Naming Patterns

**Files:**
- Components: PascalCase for React components (e.g., `AuthError.tsx`, `SocietyMail.tsx`)
- Utilities: camelCase (e.g., `matchUtils.ts`, `trialHelpers.js`)
- Services: camelCase with "Service" suffix (e.g., `authService.ts`, `changelogService.ts`, `trialsService.ts`)
- Routes: kebab-case (e.g., `discord-integration.js`, `errors.js`, `admin.js`)
- Test files: Match source file name with `.test.ts` or `.test.tsx` suffix (e.g., `api.test.ts`, `SocietyMail.test.tsx`)

**Functions:**
- camelCase for all functions (client and server)
- Descriptive, verb-led names: `getPlayerComfortForRole()`, `buildGameConfig()`, `createAuditLog()`, `parseResponse()`
- Boolean functions prefix with is/has: `canAssignPlayerToSlot()`, `isSlotEmpty()`, `isRoleFull()`, `looksLikeRealStack()`

**Variables:**
- camelCase for local variables and state: `isLoading`, `isAuthenticated`, `authError`, `activeUniId`
- Database columns and API responses use snake_case: `user_id`, `uni_id`, `discord_id`, `university_email` (preserved as-is from DB)
- React state and hooks use camelCase: `setUser()`, `setIsLoading()`, `setAuthError()`

**Types:**
- PascalCase for interfaces/types: `User`, `AuthContextType`, `GameOption`, `PlayerSlot`, `Team`
- Use `Readonly<T>` prefix for immutable type objects
- Export types alongside implementations: `export interface User { ... }` in same file as usage

**Database/API:**
- Column names: snake_case (immutable from database)
- Error constants: SCREAMING_SNAKE_CASE (e.g., `TRUSTED_ORIGINS`, `SCHEMA_ALREADY_EXISTS_CODES`)
- Zod schema names: PascalCase with "Body", "Params", "Query" suffix (e.g., `UniversityBody`, `IdParams`, `TriggerBackupBody`)

## Code Style

**Formatting:**
- No explicit linter (no .prettierrc file detected)
- Standard TypeScript with strict: true in tsconfig.json
- 2-space indentation (inferred from codebase)
- Semicolons required

**Linting:**
- ESLint enabled in `client/eslint.config.js` (flat config format)
- Key rule: `no-restricted-globals` prevents direct `fetch()` calls; must import from service modules in `src/services/`
- TypeScript ESLint parser enabled
- Services directory (`src/services/**`) is ignored from linting

**Import Path Conventions:**
- Relative imports for adjacent modules: `import { getAuthUser } from '../services/authService'`
- Service imports explicit from services folder: `import authService from '../services/authService'`
- Absolute config imports: `import homeTheme from '../config/homeTheme'`
- Type imports: `import type { User, PlayerSlot } from '../types'`

## Error Handling

**Patterns:**
- Custom error classes extend Error with `.name` property set: `new AuthError('You must be logged in')` has `err.name === 'AuthError'`
- Error classes defined in `client/src/services/api.ts`: `AuthError`, `ValidationError`, `NotFoundError`, `GoneError`, `ServerError`
- Status code mapping in `parseResponse()`: 400/422 → `ValidationError`, 401/403 → `AuthError`, 404 → returns null, 410 → `GoneError`, 5xx → `ServerError`
- Server-side validation middleware returns 400 with structured error: `{ error: "field: message", details: [...] }`
- Server route error handling: silent error swallowing pattern for non-critical operations (e.g., `createAuditLog()` catches and discards errors)

**Client-side error catching:**
```typescript
try {
  const data = await getAuthUser();
} catch (err) {
  if (err instanceof AuthError) {
    // Handle auth-specific error
  } else {
    // Generic server error
  }
}
```

**Server-side validation:**
```javascript
// Use Zod schemas with middleware
validate(UniversityBody),
// Middleware transforms req.body to parsed/coerced data or sends 400
```

## Logging

**Framework:** Winston (server-side)
- Config: `server/utils/logger.js` exports default logger instance
- Dev format: `[timestamp] level: message metadata`
- File format: JSON, daily-rotated to `logs/` directory (error and combined files)
- Production: warn+ to stdout/stderr only
- Use pattern: `logger.error('event.name', { event: 'name', userId, ip, ...context })`
- Custom transport: `DbLogTransport` connects Winston to database table `server_log`

**Client-side:** `console.warn()`, `console.error()` used directly in error boundaries and async error handlers

## Comments

**When to Comment:**
- JSDoc/TSDoc for public functions and exports (exemplified in `matchUtils.ts` with `@param` and `@returns`)
- Inline comments for non-obvious logic (e.g., role alias mapping, schema guard clauses)
- Section headers as horizontal dividers: `// ── Mocks must be declared before the component import ──────────────────────`
- Comments above describe what and why, not how

**JSDoc/TSDoc Pattern:**
```typescript
/**
 * Get player's comfort rating for a specific role
 * @param player - The player
 * @param role - The role to check
 * @returns Comfort rating (1-10) or default value
 */
export function getPlayerComfortForRole(player: Player, role: string): number {
```

## Function Design

**Size:** No explicit limits observed; utility functions typically 10-50 lines; components typically 50-150 lines

**Parameters:**
- Destructured object params for multiple values: `function validate(schema, target = 'body')` simple params; `{ player, role }` for related fields
- Single callback props: `onChange: (value: string) => void`
- Required parameters listed first, optional with defaults last

**Return Values:**
- Explicit typing for async functions: `async function initTestDb(): Promise<() => Promise<void>>`
- Nullable returns common: `findEmptySlotForRole(): PlayerSlot | null`
- Error-throwing functions documented in comments

## Module Design

**Exports:**
- Named exports preferred for utilities: `export function getPlayerComfortForRole() { }`
- Default exports for components: `export default AuthError;`
- Mixed exports acceptable: Component file exports React.FC as default + custom error classes as named
- Service modules export functions directly: `export async function getAuthUser() { }`

**Barrel Files:**
- Not used extensively; direct imports from module preferred
- When used (services folder), import specific function: `import { getAuthUser } from '../services/authService'`

## Async/Await

**Pattern:**
- Async functions explicitly typed: `async function createTestApp(options = {}): Promise<TestContext>`
- Error propagation with try/catch in higher layers (components, route handlers)
- Promise.resolve()/Promise.reject() avoided; use async/await

**React Patterns:**
- useEffect with async function wrapped: `useEffect(() => { fetchUser(); }, [])`
- Async operations in event handlers: `const handleSave = async () => { await mutation(); }`

---

*Convention analysis: 2026-04-15*
