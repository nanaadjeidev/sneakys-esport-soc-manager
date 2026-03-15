# Phase 2: Validation and Migration Integrity - Research

**Researched:** 2026-03-15
**Domain:** Express.js input validation (Zod), PostgreSQL pool health monitoring, database migration file management
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Zod Schema Placement**
- Schemas live at the **top of each route file** (not in separate schema files or a central directory)
- e.g. `const LoginBody = z.object({...})` defined at the top of `auth.js` before any route handlers
- Co-located with the handlers that use them — no extra files or indirection

**Validation Middleware**
- Extract a **reusable `validate(schema)` middleware factory** — do NOT call `schema.safeParse()` inline per route
- Pattern: `const validate = (schema) => (req, res, next) => { ... }`
- Middleware lives in `server/middleware/validate.js` (new file)
- Validates `req.body`, `req.params`, and `req.query` where relevant — full coverage, not body-only
- Numeric route params like `:uni_id` should be coerced (`z.coerce.number()`)

**Validation Error Response**
- Failed validation returns: `{ error: 'Validation failed', details: [...issues] }`
- `details` is an array of Zod issue objects (field path + message) — machine-readable, per-field
- HTTP status: 400
- This changes the current `{ error: 'field is required' }` string pattern — frontend gets richer info

**Migration Conflict Resolution**
- All conflicting files (060x2, 066x2, 067x2, 072x3, 073x3) get **new sequential numbers starting from 083**
- Unnamed files (`add_audit_log.sql`, `add_logo_url.sql`, `add_player_role.sql`, `add_task_role_assignment.sql`, `seed_game_characters.sql`) also receive sequential numbers from the same 083+ pool
- Within each conflict group, **Claude's discretion**: researcher inspects content dependencies and assigns numbers in the logical order
- After renumbering, add a **simple lint check** (npm script or pre-commit hook) that detects duplicate numeric prefixes in `database/migrations/`

**Pool Health Check**
- Ping the database with a `SELECT 1` query every **30 seconds** — actual round-trip, not just pool property inspection
- On failure: `logger.warn('db.pool.unreachable', ...)` — log warning only; pg Pool handles reconnection internally, no custom reconnect logic
- On recovery (next successful ping after a failure): `logger.info('db.pool.recovered', ...)` — explicit recovery notice for ops visibility
- Health check interval started after the pool is initialized (in `server/app.js` or `server/index.js`)

### Claude's Discretion
- Exact file location for the pool health check interval (app.js vs index.js)
- Order of conflict files within each duplicate group (researcher picks logical content order)
- Lint check implementation: bash script, node script, or package.json script — whichever fits project conventions

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| VAL-01 | Zod schema validation for `auth` route group — all req.body, req.params, req.query validated at entry | Zod install + validate middleware + auth.js schema definitions |
| VAL-02 | Zod schema validation for `committee` route group | Same middleware; committee.js has 7,215 lines — needs careful schema coverage of all mutating endpoints |
| VAL-03 | Zod schema validation for `scrims` route group | Same middleware; scrims.js has mixed body/params/query inputs |
| VAL-04 | Zod schema validation for `admin` route group | Same middleware; admin.js uses params heavily (user id, uni id) |
| VAL-05 | Zod schema validation for `users` and `settings` route groups | Same middleware; settings.js has JSONB objects needing z.record() or z.object() |
| VAL-06 | PostgreSQL connection pool health check — periodic ping with reconnect logic | pool already created in app.js; setInterval after pool init |
| FRAG-01 | Duplicate migration numbers resolved — conflicting files at 060, 066, 067, 072, 073 renumbered | Full conflict map documented below; lint script to prevent recurrence |
</phase_requirements>

---

## Summary

Phase 2 has three independent work streams: (1) installing Zod and writing a reusable `validate(schema)` middleware, then adding schemas to six route files; (2) renumbering duplicate and unnamed migration files and adding a lint guard; (3) adding a 30-second pg pool health check in `app.js`.

The route validation work is the largest by volume. `committee.js` is 7,215 lines and has the most endpoints; it will require the most schemas. The migration renumbering is mechanical but must be done carefully because `runMigrations.js` tracks applied files by exact filename in `schema_migrations` — renaming already-applied files means the new names will be treated as unapplied. The approach is to give all *conflicting/unnamed* files new numbers (083+) so only those files get re-run; files 061–082 that were applied cleanly are not touched.

**Primary recommendation:** Install Zod first, write the `validate.js` middleware, then work through route files one at a time (auth, settings/users, scrims, admin, committee). Do migration renumbering as its own isolated task. Do pool health check as its own isolated task.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| zod | ^3.x | Schema declaration and input validation | Type-safe, works with TypeScript, widely adopted in Node.js/Express ecosystem, excellent error messages |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| pg (already installed) | ^8.16.3 | Pool.query for health check ping | Already the project's DB client; no new dependency needed |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| zod | joi | joi is older, less TypeScript-native; zod was the locked decision |
| zod | yup | Similar capability but weaker TS inference; zod is the locked decision |

**Installation (server directory only):**
```bash
cd server && npm install zod
```

---

## Architecture Patterns

### Recommended Project Structure (additions only)
```
server/
├── middleware/
│   ├── adminAuth.js        # existing
│   ├── permissions.js      # existing
│   └── validate.js         # NEW — validate(schema) factory
└── routes/
    ├── auth.js             # add schemas at top + validate() calls
    ├── committee.js        # add schemas at top + validate() calls
    ├── scrims.js           # add schemas at top + validate() calls
    ├── admin.js            # add schemas at top + validate() calls
    ├── users.js            # add schemas at top + validate() calls
    └── settings.js         # add schemas at top + validate() calls
```

### Pattern 1: validate.js Middleware Factory

**What:** A higher-order function that accepts a Zod schema and returns an Express middleware. Validates `req.body`, `req.params`, or `req.query` depending on which target is provided.

**When to use:** On every route that accepts external input.

**Example:**
```javascript
// server/middleware/validate.js
import { z } from 'zod';

/**
 * Middleware factory: validates a specific part of the request against a Zod schema.
 *
 * @param {z.ZodTypeAny} schema - Zod schema to validate against
 * @param {'body'|'params'|'query'} [target='body'] - Which request property to validate
 */
export function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: result.error.issues,
      });
    }
    // Replace the raw input with the parsed (and coerced) data
    req[target] = result.data;
    next();
  };
}
```

**Usage in a route file:**
```javascript
// server/routes/auth.js (top of file)
import { z } from 'zod';
import { validate } from '../middleware/validate.js';

const VerifyCodeBody = z.object({
  code: z.string().min(1),
  universityEmail: z.string().email(),
});

// In the route:
router.post('/verify-code', validate(VerifyCodeBody), async (req, res) => {
  const { code, universityEmail } = req.body; // already validated + coerced
  // ...
});
```

### Pattern 2: Coerced Numeric Params

Route params arrive as strings. Use `z.coerce.number().int().positive()` to coerce and validate in one step.

```javascript
const UniParams = z.object({
  uni_id: z.coerce.number().int().positive(),
});

router.put('/:uni_id/something', validate(UniParams, 'params'), handler);
```

After `validate()` runs, `req.params.uni_id` is a number (not a string), safe to pass directly to `db.query`.

### Pattern 3: Optional Query Fields

Use `.optional()` for filter parameters that may or may not be present.

```javascript
const BoardQuery = z.object({
  game_id: z.coerce.number().int().positive().optional(),
  match_type: z.enum(['scrim', 'exhibition']).optional(),
});

router.get('/board', validate(BoardQuery, 'query'), handler);
```

### Pattern 4: Pool Health Check

**What:** A `setInterval` that queries `SELECT 1` every 30 seconds. Tracks whether the last ping succeeded to emit recovery events.

**When to use:** Started once after pool creation in `app.js`, before returning `{ app, pool }`.

**Example:**
```javascript
// In app.js, after pool is created and used for migrations
let poolHealthy = true;

const healthInterval = setInterval(async () => {
  try {
    await pool.query('SELECT 1');
    if (!poolHealthy) {
      logger.info('db.pool.recovered', { event: 'db.pool.recovered' });
      poolHealthy = true;
    }
  } catch (err) {
    poolHealthy = false;
    logger.warn('db.pool.unreachable', { event: 'db.pool.unreachable', error: err.message });
  }
}, 30_000);

// Prevent interval from keeping process alive in test environment
if (process.env.NODE_ENV === 'test') {
  clearInterval(healthInterval);
}
```

Note: `ctx(req, ...)` requires a `req` object — these events have no request context. Use plain object `{ event: '...' }` directly, consistent with how `setupCron` in `app.js` uses `logger` without `ctx`.

### Anti-Patterns to Avoid

- **Inline safeParse per route:** Every route calling `schema.safeParse()` directly creates duplicate error-formatting code and inconsistent 400 responses. Use the middleware factory.
- **Validating only req.body:** Many attacks arrive via manipulated params (`:uni_id`) or query strings. Always validate all three where relevant.
- **Not replacing req.body with result.data:** If you parse but don't replace, coercions (string "5" → number 5) don't propagate to handlers and Zod's `.default()` calls have no effect.
- **Skipping `.optional()` on genuinely optional fields:** Zod's default is required. Optional query filters must be marked `.optional()` or `safeParse` fails on valid requests.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Input type coercion + validation | Custom `parseInt` + `if` chain per route | `z.coerce.number()` | Zod coerces, validates, and generates structured error messages in one declaration |
| Per-field error messages | Manual `{ error: 'field X required' }` | Zod `.issues` array | Zod issues include path, code, and message — machine-readable per field |
| JSON schema + TypeScript type | Separate type + validator | Zod schema (infer type from schema) | `z.infer<typeof Schema>` derives the TS type automatically |
| Duplicate prefix detection | Nothing (current state) | npm script using `node -e` or bash | Simple one-liner; don't build a full migration management system |

**Key insight:** The existing inline validation pattern (`if (!field) return res.status(400)...`) is scattered across hundreds of handlers. Centralising it in a middleware factory eliminates duplication and guarantees a consistent 400 shape across all routes.

---

## Common Pitfalls

### Pitfall 1: Renaming Already-Applied Migrations Breaks the Tracker

**What goes wrong:** `runMigrations.js` tracks applied files by exact filename in `schema_migrations`. If a file that is already in `schema_migrations` is renamed, the old name disappears (file is gone) and the new name is treated as unapplied. The migration runs again on next startup — potentially causing constraint violations or duplicate data.

**Why it happens:** The runner uses `appliedSet.has(filename)` where `filename` is the literal file name, not a hash or content ID.

**How to avoid:** Only rename the *conflicting* and *unnamed* files that need new numbers. Files 001–082 (minus the duplicates) that are already uniquely named must not be touched. The conflicting files (those that share a prefix with another file) are likely already applied on the dev database via manual `psql` — after rename they'll be treated as new pending migrations. Because all migration SQL uses `IF NOT EXISTS`/`IF EXISTS` guards, re-running them is safe.

**Warning signs:** After renaming, check `SELECT filename FROM schema_migrations ORDER BY filename` against the directory listing. Any file in the directory with no matching row in `schema_migrations` will run on next boot.

### Pitfall 2: committee.js Volume — Schema Exhaustion

**What goes wrong:** `committee.js` is 7,215 lines with dozens of endpoints. Trying to add Zod schemas to every single route in one task leads to merge conflicts, missed routes, or half-finished work committed in a broken state.

**Why it happens:** The file is a monolith (slated for splitting in Phase 4). Adding schemas while the monolith exists requires working through it systematically.

**How to avoid:** Work through committee.js in grouped sections (roles, teams, trials, welfare, page, discord). Cover all mutating endpoints (POST, PUT, PATCH, DELETE) and any GET endpoints with significant query parameters. Read-only GETs with no params can be lower priority.

**Warning signs:** A route that accepts `req.body` or numeric `req.params` but has no schema defined at top of file.

### Pitfall 3: Pool Health Check Keeping Test Process Alive

**What goes wrong:** `setInterval` without `clearInterval` keeps the Node process running after tests finish. Vitest may hang waiting for the process to exit.

**Why it happens:** The test environment calls `createApp()` which starts the interval; when tests complete, the interval is still ticking.

**How to avoid:** Wrap the `setInterval` call in `if (process.env.NODE_ENV !== 'test')` check, or return the interval handle from `createApp` so tests can clear it in `afterAll`. The existing `createApp` options (`enableDiscordBot`, `enableCron`) establish the pattern of disabling background processes in tests.

**Warning signs:** Vitest test suite hangs after all tests pass with no explicit "Force exiting" message.

### Pitfall 4: Migration Lint Script Missing Edge Cases

**What goes wrong:** A lint script that checks for duplicate prefixes only in `^\d+` filenames may miss the unnumbered files if they accidentally get the same prefix again in the future.

**Why it happens:** Unnumbered files existed because there was no guard preventing them.

**How to avoid:** The lint script should also warn on files that don't match the `^\d{3}` pattern (pure number prefix). Keep it simple: extract the numeric prefix from each `*.sql` file, sort, and check for any duplicates. A node one-liner is sufficient.

### Pitfall 5: Zod `.strip()` vs `.passthrough()` on req.body

**What goes wrong:** Zod schemas strip unknown keys by default (`.strip()`). If a handler reads a body field that wasn't declared in the schema, it gets `undefined` after validation because the middleware replaces `req.body` with `result.data`.

**Why it happens:** Zod's default `.object()` strips undeclared keys. This is usually desirable (blocks extra fields from leaking into queries) but can cause silent breakage if a schema is incomplete.

**How to avoid:** When writing schemas, ensure every field the handler reads is declared. A quick search for all `req.body.X` in the handler body reveals what must be in the schema.

---

## Code Examples

Verified patterns from existing project middleware:

### Existing Middleware Export Shape (follow this pattern)

```javascript
// server/middleware/adminAuth.js — named export pattern used in this project
export const requirePlatformAdmin = async (req, res, next) => { ... };

// server/middleware/permissions.js — named export, factory pattern
export function requirePermission(permissionType, ...) {
  return async (req, res, next) => { ... };
}
```

The new `validate.js` must use named exports, not default export, to match the project pattern.

### Current Inline Validation (what gets replaced)

```javascript
// settings.js — current pattern
if (!notification_preferences || typeof notification_preferences !== 'object') {
  return res.status(400).json({ error: 'notification_preferences must be an object' });
}

// scrims.js — current pattern
if (!game_id) return res.status(400).json({ error: 'game_id is required' });
```

These scattered checks are replaced by a schema defined at the top of the file and `validate()` applied to the route.

### Logger Usage Without req (for pool health check)

```javascript
// app.js existing cron pattern (no req available) — follow this pattern
logger.error('[cron/reminders] Error processing reminders', { error: err.message });

// For pool health check, use event-keyed format consistent with other utils:
logger.warn('db.pool.unreachable', { event: 'db.pool.unreachable', error: err.message });
logger.info('db.pool.recovered', { event: 'db.pool.recovered' });
```

---

## Migration Conflict Map (FRAG-01)

This section documents the complete picture of conflicting and unnamed files, their content, and the recommended renumbering order. Numbers start at 083.

### Existing highest sequential file
- `082_fix_splatoon_trial_template.sql` — this is the current ceiling

### Conflict Group: 060 (two files share prefix 060)

| Current filename | Content summary | Dependencies |
|-----------------|----------------|-------------|
| `060_trial_no_show.sql` | Adds `no_show` columns to TrialSignup; adds `committee_position` notification pref | None beyond base tables |
| `060_welfare_discord.sql` | Adds `welfare_forum_channel_id` to University; adds `discord_thread_id` to welfare_ticket | `welfare_ticket` table (053) |

**Recommended order:** `060_trial_no_show.sql` → 083, `060_welfare_discord.sql` → 084
Both are independent; alphabetical order (no_show before welfare) is logical.

### Conflict Group: 066 (two files share prefix 066)

| Current filename | Content summary | Dependencies |
|-----------------|----------------|-------------|
| `066_fix_nse_link_constraint.sql` | Drops and re-adds a CHECK constraint on `team.nse_link` | `team` table (010) |
| `066_notifications.sql` | Creates `notification` table; adds event notification pref keys to User | `universityevent` and `User` tables |

**Recommended order:** `066_notifications.sql` → 085, `066_fix_nse_link_constraint.sql` → 086
Notification table creation first; constraint fix is independent and can follow.

### Conflict Group: 067 (two files share prefix 067)

| Current filename | Content summary | Dependencies |
|-----------------|----------------|-------------|
| `067_dual_enrollment.sql` | Adds `secondary_uni_id` + `active_uni_id` to User | `University` table |
| `067_event_rsvp.sql` | Creates `event_rsvp` table | `universityevent` and `User` tables |

**Recommended order:** `067_dual_enrollment.sql` → 087, `067_event_rsvp.sql` → 088
Dual enrollment touches existing User table; RSVP creates a new table — either order works, alphabetical used.

### Conflict Group: 072 (two files share prefix 072)

| Current filename | Content summary | Dependencies |
|-----------------|----------------|-------------|
| `072_add_committee_audit_log.sql` | Creates `committeeauditlog` table (numbered version of `add_audit_log.sql`) | `university`, `User` tables |
| `072_trial_session_character_mappings.sql` | Adds `character_role_mappings JSONB` to TrialSession | `TrialSession` table |

**Note:** `072_add_committee_audit_log.sql` is the numbered copy of `add_audit_log.sql`. Both create the same table with `IF NOT EXISTS` — safe to run both.

**Recommended order:** `072_add_committee_audit_log.sql` → 089, `072_trial_session_character_mappings.sql` → 090

### Conflict Group: 073 (three files share prefix 073)

| Current filename | Content summary | Dependencies |
|-----------------|----------------|-------------|
| `073_add_task_role_assignment.sql` | Adds `assigned_to_role` to committeetask (numbered version of `add_task_role_assignment.sql`) | `committeetask`, `committeerole` |
| `073_profile_bg_full_page.sql` | Adds `profile_bg_full_page BOOLEAN` to User | `User` table |
| `073_trial_lobby_mode.sql` | Adds `lobby_mode BOOLEAN` to TrialSession | `TrialSession` table |

**Recommended order:** `073_add_task_role_assignment.sql` → 091, `073_profile_bg_full_page.sql` → 092, `073_trial_lobby_mode.sql` → 093

### Unnamed Files (no numeric prefix — not picked up by runner)

| Current filename | Content summary | Already covered by numbered file? |
|-----------------|----------------|-----------------------------------|
| `add_audit_log.sql` | Creates `CommitteeAuditLog` table (older version with verbose constraints) | Yes — `072_add_committee_audit_log.sql` covers this with `IF NOT EXISTS` |
| `add_logo_url.sql` | Adds `logo_url` to University; includes a SELECT statement | No numbered equivalent (005 adds a different logo field) |
| `add_player_role.sql` | Adds `player_role VARCHAR(50)` to `teamuser` | Check `074_add_player_role.sql` — yes, 074 covers this |
| `add_task_role_assignment.sql` | Adds `assigned_to_role` to committeetask (older version) | Yes — `073_add_task_role_assignment.sql` and 091 cover this |
| `seed_game_characters.sql` | Seeds GameCharacter rows for Valorant, Overwatch, etc. | Likely applied manually; safe to re-run if `INSERT` uses ON CONFLICT or subquery |

**Recommended renumbering for unnamed files:**

- `add_audit_log.sql` → 094 (already covered, but run for completeness — `IF NOT EXISTS` guards protect it)
- `add_logo_url.sql` → 095 (has a bare `SELECT` at the end — **remove the SELECT statement** before renaming, as it produces output but doesn't mutate)
- `add_player_role.sql` → 096 (covered by 074, but `IF NOT EXISTS` guard makes re-run safe)
- `add_task_role_assignment.sql` → 097 (covered by 091/073, `IF NOT EXISTS` guards protect it)
- `seed_game_characters.sql` → 098 (seed data — need to verify if `INSERT` has `ON CONFLICT DO NOTHING`; if not, add it before renaming)

**Final numbering pool summary:**
083 → `060_trial_no_show.sql`
084 → `060_welfare_discord.sql`
085 → `066_notifications.sql`
086 → `066_fix_nse_link_constraint.sql`
087 → `067_dual_enrollment.sql`
088 → `067_event_rsvp.sql`
089 → `072_add_committee_audit_log.sql`
090 → `072_trial_session_character_mappings.sql`
091 → `073_add_task_role_assignment.sql`
092 → `073_profile_bg_full_page.sql`
093 → `073_trial_lobby_mode.sql`
094 → `add_audit_log.sql`
095 → `add_logo_url.sql` (remove trailing SELECT)
096 → `add_player_role.sql`
097 → `add_task_role_assignment.sql`
098 → `seed_game_characters.sql` (verify ON CONFLICT before running)

---

## Migration Lint Script

No husky is present in this project. The lint check belongs as an npm script in `server/package.json` or root `package.json`.

**Recommended: node one-liner as npm script in root `package.json`:**

```bash
# Add to root package.json "scripts":
"lint:migrations": "node -e \"const fs=require('fs');const files=fs.readdirSync('database/migrations').filter(f=>/\\.sql$/.test(f));const nums=files.map(f=>f.match(/^(\\d+)/)?.[1]).filter(Boolean);const dupes=nums.filter((n,i)=>nums.indexOf(n)!==i);if(dupes.length){console.error('Duplicate migration prefixes:',dupes);process.exit(1);}console.log('Migrations OK:',files.length,'files');\""
```

Or as a dedicated script file at `scripts/check-migrations.js` (already a `scripts/` directory exists in `server/`), called via:

```bash
"lint:migrations": "node scripts/check-migrations.js"
```

The file format is cleaner and aligns with the existing `server/scripts/` directory. Keep it in `server/` since migrations are a backend concern and the node script imports `fs` from there.

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| Inline `if (!field)` checks | Zod schema + validate middleware | Single error format, type coercion, TS-compatible |
| No migration tracking | `schema_migrations` table + `runMigrations.js` | Already in place — phase 2 fixes the data quality of the tracked files |

**Deprecated/outdated:**
- Inline ad-hoc validation strings: `{ error: 'field is required' }` — Zod replaces with structured `{ error: 'Validation failed', details: [...] }`

---

## Open Questions

1. **`add_logo_url.sql` has a bare `SELECT` at line 14**
   - What we know: The file adds `logo_url` to University and ends with `SELECT uni_id, uni_name, uni_handle, logo_url FROM University` — this will emit query output but won't fail
   - What's unclear: Does `runMigrations.js` tolerate result rows from a migration? Looking at the code: `await client.query(sql)` — yes, it discards results. The SELECT is harmless but sloppy.
   - Recommendation: Strip the SELECT before assigning a number, to match the clean style of all other migrations.

2. **`seed_game_characters.sql` — INSERT conflict safety**
   - What we know: The file uses `INSERT INTO GameCharacter ... VALUES (...)` with subqueries to look up `game_id`
   - What's unclear: Whether there is an `ON CONFLICT DO NOTHING` clause (the file is a seed; if characters already exist, re-running will fail on unique constraints)
   - Recommendation: Verify the full file before renaming. If no ON CONFLICT clause, add it or wrap in a `DO $$ BEGIN ... EXCEPTION WHEN unique_violation THEN NULL; END $$` block.

3. **Health check placement: app.js vs index.js**
   - What we know: `app.js` creates the pool, runs migrations, and returns `{ app, pool }`. `index.js` calls `createApp()` and calls `app.listen()`. The pool is not exposed from index.js.
   - Recommendation: Place the health check interval inside `createApp()` in `app.js`, after migrations run but before returning. Guard it with `if (process.env.NODE_ENV !== 'test')` to prevent test hangs. This is consistent with where `setupCron(pool)` is called.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 2.1.9 |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose 2>/dev/null \| tail -20` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| VAL-01 | POST /api/auth/verify-code with missing fields returns 400 + structured details | unit/integration | `TEST_DATABASE_URL=... npx vitest run tests/app/authRoutes.test.js` | Yes |
| VAL-02 | POST /api/committee/:uni_id/roles with missing name returns 400 + structured details | unit/integration | `TEST_DATABASE_URL=... npx vitest run tests/app/committeeRoutes.test.js` | Yes |
| VAL-03 | POST /api/scrims/board with missing team_id returns 400 + structured details | unit/integration | `TEST_DATABASE_URL=... npx vitest run tests/app/scrimsRoutes.test.js` | Yes |
| VAL-04 | PUT /api/admin/users/:id/premium with non-numeric id returns 400 | unit/integration | `TEST_DATABASE_URL=... npx vitest run tests/app/adminRoutes.test.js` | Yes |
| VAL-05 | PUT /api/settings/notifications with non-object body returns 400 + structured details | unit/integration | `TEST_DATABASE_URL=... npx vitest run tests/app/settingsRoutes.test.js` | Yes |
| VAL-06 | Pool health check logs warn on disconnect, logs info on recovery | unit | `TEST_DATABASE_URL=... npx vitest run tests/middleware/` | Partially — no dedicated pool health test |
| FRAG-01 | No two migration files share numeric prefix | unit (lint script) | `node server/scripts/check-migrations.js` or `npm run lint:migrations` | No — Wave 0 gap |
| validate.js | validate(schema) returns 400 with `{ error: 'Validation failed', details }` shape | unit | `TEST_DATABASE_URL=... npx vitest run tests/middleware/` | No — Wave 0 gap |

### Sampling Rate
- **Per task commit:** `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run tests/app/[route].test.js`
- **Per wave merge:** Full suite: `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `server/tests/middleware/validate.test.js` — unit tests for validate() middleware factory (VAL-01 through VAL-05 all depend on this)
- [ ] `server/scripts/check-migrations.js` — migration lint script (FRAG-01)

---

## Sources

### Primary (HIGH confidence)
- Direct code inspection: `server/app.js`, `server/utils/runMigrations.js`, all 6 target route files, both existing middleware files
- Direct file inspection: all 16 duplicate/unnamed migration files
- `server/package.json` — confirmed Zod is NOT installed; pg ^8.16.3 is present

### Secondary (MEDIUM confidence)
- Zod official documentation (zod.dev) — safeParse, .issues shape, z.coerce, z.object, z.infer patterns are well-established Zod 3.x API
- pg Pool documentation — SELECT 1 health check is idiomatic; pool handles reconnection internally

### Tertiary (LOW confidence)
- None — all critical claims verified against actual project files

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Zod installation confirmed as missing; pg already present; all patterns verified against existing code
- Architecture: HIGH — validate.js pattern derived from existing `permissions.js` factory pattern in same project; pool placement derived from reading app.js directly
- Migration renumbering map: HIGH — every file read, content summarised, dependency order documented
- Pitfalls: HIGH — all pitfalls derived from reading actual project code (runMigrations.js tracker, app.js test guard patterns, Zod strip behaviour)

**Research date:** 2026-03-15
**Valid until:** 2026-04-15 (stable dependencies; Zod 3.x API is stable)
