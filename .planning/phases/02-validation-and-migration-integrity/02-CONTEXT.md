# Phase 2: Validation and Migration Integrity - Context

**Gathered:** 2026-03-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Introduce Zod schema validation across the `auth`, `committee`, `scrims`, `admin`, `users`, and `settings` route groups. Add a PostgreSQL connection pool health check. Renumber duplicate and unnamed migration files to restore unambiguous sequential numbering. No new features — remediation only.

Requirements: VAL-01, VAL-02, VAL-03, VAL-04, VAL-05, VAL-06, FRAG-01

</domain>

<decisions>
## Implementation Decisions

### Zod Schema Placement
- Schemas live at the **top of each route file** (not in separate schema files or a central directory)
- e.g. `const LoginBody = z.object({...})` defined at the top of `auth.js` before any route handlers
- Co-located with the handlers that use them — no extra files or indirection

### Validation Middleware
- Extract a **reusable `validate(schema)` middleware factory** — do NOT call `schema.safeParse()` inline per route
- Pattern: `const validate = (schema) => (req, res, next) => { ... }`
- Middleware lives in `server/middleware/validate.js` (new file)
- Validates `req.body`, `req.params`, and `req.query` where relevant — full coverage, not body-only
- Numeric route params like `:uni_id` should be coerced (`z.coerce.number()`)

### Validation Error Response
- Failed validation returns: `{ error: 'Validation failed', details: [...issues] }`
- `details` is an array of Zod issue objects (field path + message) — machine-readable, per-field
- HTTP status: 400
- This changes the current `{ error: 'field is required' }` string pattern — frontend gets richer info

### Migration Conflict Resolution
- All conflicting files (060×2, 066×2, 067×2, 072×3, 073×3) get **new sequential numbers starting from 083**
- Unnamed files (`add_audit_log.sql`, `add_logo_url.sql`, `add_player_role.sql`, `add_task_role_assignment.sql`, `seed_game_characters.sql`) also receive sequential numbers from the same 083+ pool
- Within each conflict group, **Claude's discretion**: researcher inspects content dependencies and assigns numbers in the logical order
- After renumbering, add a **simple lint check** (npm script or pre-commit hook) that detects duplicate numeric prefixes in `database/migrations/` — prevents this debt from recurring

### Pool Health Check
- Ping the database with a `SELECT 1` query every **30 seconds** — actual round-trip, not just pool property inspection
- On failure: `logger.warn('db.pool.unreachable', ...)` — log warning only; pg Pool handles reconnection internally, no custom reconnect logic
- On recovery (next successful ping after a failure): `logger.info('db.pool.recovered', ...)` — explicit recovery notice for ops visibility
- Health check interval started after the pool is initialized (in `server/app.js` or `server/index.js`)

### Claude's Discretion
- Exact file location for the pool health check interval (app.js vs index.js)
- Order of conflict files within each duplicate group (researcher picks logical content order)
- Lint check implementation: bash script, node script, or package.json script — whichever fits project conventions

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/utils/logger.js`: Winston logger — use directly for pool warning/recovery events (`logger.warn`, `logger.info`)
- `server/middleware/permissions.js`: Existing middleware pattern — `validate.js` should follow same export shape
- `server/middleware/adminAuth.js`: Second existing middleware — confirms the factory-function-returning-middleware pattern is established

### Established Patterns
- Current validation: inline `if (!field) return res.status(400).json({ error: 'msg' })` scattered in handlers — Zod replaces these
- Logger format: `logger.warn('event.category.action', ctx(req, { event: '...', ...fields }))` — pool check may not have `req`, use `{ event: 'db_pool_unreachable' }` directly
- Route targets for Phase 2: `auth.js`, `committee.js`, `scrims.js`, `admin.js`, `users.js`, `settings.js` (6 files)
- Zod not installed — researcher must confirm `npm install zod` in `server/`

### Integration Points
- `server/middleware/validate.js`: New file — exports `validate(schema)` factory
- Pool health check: added to wherever the pg Pool is created/exported (researcher to locate — likely `server/app.js`)
- Migration lint check: `package.json` scripts section or `.husky/pre-commit` if husky is present
- `database/migrations/`: All conflict files renamed in-place; no subfolder changes

</code_context>

<specifics>
## Specific Ideas

No specific references — standard approaches for all items.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 02-validation-and-migration-integrity*
*Context gathered: 2026-03-15*
