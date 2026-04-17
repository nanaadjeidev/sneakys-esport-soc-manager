# Phase 12: Test Coverage Increase + SQL Indexing Strategy - Research

**Researched:** 2026-04-17
**Domain:** Vitest integration testing patterns, PostgreSQL indexing
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **70%+ per-file** for all HTTP route groups: committee sub-routes, trials sub-routes, all 14 admin sub-routers
- **50%+** for discord-integration.js HTTP routes only
- discordBot/features/* (memberSync, announcementFeed, etc.) deferred — not in scope
- Per-file target, not group average — each individual file must reach its threshold
- Priority order: 1) members.js (role handover, president assignment), trials-*.js (state machine) 2) discord-integration.js 3) admin sub-routers
- Create `server/tests/app/admin/` directory — one file per sub-router, same naming convention as committee tests
- Migrate existing tests from `adminRoutes.test.js` into domain files, then delete the old file
- Backup routes: `vi.mock` the backup utility so tests verify route logic without real file I/O
- Discord mocking: `vi.mock` at services/discordBot boundary in discordRoutes.test.js
- `server/tests/helpers/factories.js` already exists — extend it, do not rebuild
- Full codebase JOIN audit — not just the 4 flagged files
- Single migration (next numbered after 144 — verify with `ls database/migrations/*.sql | sort | tail -5`) with `CREATE INDEX CONCURRENTLY IF NOT EXISTS`
- Annotate complex multi-table JOIN queries in stats.js, committee/roles.js, committee/teams.js, committee/tasks.js with `-- EXPLAIN ANALYZE` comments
- Extend `database/README.md` — add "Indexing Strategy" section (no separate file)

### Claude's Discretion
- Exact index names and column combinations (derive from JOIN analysis)
- Which specific factories to add to factories.js based on what's missing when writing new tests
- Wave ordering within each priority tier
- Whether middleware/adminAuth.js gets its own coverage push or is covered incidentally by route tests

### Deferred Ideas (OUT OF SCOPE)
- discordBot/features/* service coverage (own phase)
- Full codebase error response sweep
- TypeScript strict errors in DiscordSettings.tsx, MembersPortal.tsx, gameAssets.ts
- Split scrims.js, committee/members.js, discord-integration.js
- Rate limiting on auth/signup routes
</user_constraints>

---

## Summary

Phase 12 has two independent workstreams that can proceed in parallel waves. The test coverage workstream requires creating a `server/tests/app/admin/` directory (mirroring the Phase 7 `committee/` pattern), migrating 636 lines of existing admin tests from `adminRoutes.test.js` into 14 domain-specific files, then writing new tests to close gaps. The SQL indexing workstream requires a targeted migration of approximately 5-7 new indexes based on the JOIN audit — the schema is already well-indexed for most hot paths, with gaps concentrated in `scrim_match.status`, `scrim_match.game_id`, and a few new migration tables not yet covered.

**Current coverage baselines (verified by running `npx vitest run --coverage` 2026-04-17):**

| File | Current Lines % | Gap to 70% |
|------|----------------|-----------|
| committee/members.js | 34.81% | -35.19pp |
| committee/trials-live.js | 20.26% | -49.74pp |
| committee/trials-signups.js | 50.81% | -19.19pp |
| committee/trials-conduct.js | 60.03% | -9.97pp |
| committee/trials.js | 64.74% | -5.26pp |
| committee/meetings.js | 24.62% | -45.38pp |
| committee/teams.js | 41.54% | -28.46pp |
| committee/roles.js | 52.54% | -17.46pp |
| committee/page.js | 54.98% | -15.02pp |
| routes/discord-integration.js | 54.77% | -4.77pp to 50% target |
| admin/reverification.js | 24.53% | -45.47pp |
| admin/scrims-admin.js | 28.08% | -41.92pp |
| admin/support-server.js | 45.08% | -24.92pp |
| admin/analytics.js | 65.47% | -4.53pp |
| admin/characters.js | 61.09% | -8.91pp |
| admin/committee.js | 67.82% | -2.18pp |
| admin/universities.js | 59.48% | -10.52pp |
| admin/upload.js | 57.79% | -12.21pp |
| admin/users.js | 62.34% | -7.66pp |
| admin/premium.js | 67.20% | -2.80pp |
| admin/backups.js | 72.77% | ALREADY MET |
| admin/changelog.js | 75.92% | ALREADY MET |
| admin/teams.js | 73.01% | ALREADY MET |
| admin/templates.js | 87.22% | ALREADY MET |

**Primary recommendation:** Prioritize members.js, trials-live.js, and meetings.js as they have the largest gaps. The admin restructure (migrate + delete adminRoutes.test.js) unblocks the per-file measurement. For indexing, ship a single migration with `CREATE INDEX CONCURRENTLY IF NOT EXISTS` for the 5-7 identified gaps.

---

## Standard Stack

### Test Infrastructure (already in place — no new installs needed)

| Tool | Version | Purpose |
|------|---------|---------|
| vitest | current | Test runner + coverage (v8 provider) |
| supertest | current | HTTP assertion over Express app |
| @vitest/coverage-v8 | current | Coverage instrumentation |
| pg | current | Direct pool queries in beforeAll for seeding |

**Configuration:** `server/vitest.config.js`
- `fileParallelism: false` — tests run serially, preserving DB state
- `include: ['./tests/**/*.test.js']` — auto-discovers new subdirectories including `admin/`
- Coverage excludes: `services/**`, `sockets/**`, `scripts/**` — confirm discord-integration.js IS included (it's in `routes/`)
- Global coverage thresholds: 50% statements/functions/lines, 40% branches — these are portfolio thresholds, NOT per-file targets

### Test Helpers (already in place)

| Helper | Location | Purpose |
|--------|---------|---------|
| `createTestApp` | `tests/helpers/app.js` | Creates Express app with test DB, no Discord bot, no cron |
| `initTestDb` | `tests/helpers/db.js` | Full schema reset + migrations + seed in `setup.js` |
| `createTrial` | `tests/helpers/factories.js` | Creates trialsession row |
| `cleanupTrial` | `tests/helpers/factories.js` | Deletes signups + session |
| `createSignup` | `tests/helpers/factories.js` | Creates trialsignup row |
| `createWelfareTicket` | `tests/helpers/factories.js` | Creates welfare_ticket row |

---

## Architecture Patterns

### Existing Test Pattern (replicate exactly)

```javascript
// Source: server/tests/app/committee/committee-members.test.js
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;
let uniId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1',
    ['sneaky']
  );
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('route group', () => {
  it('rejects unauthenticated', async () => {
    const res = await request(ctx.app).get(`/api/committee/${uniId}/members`);
    expect(res.status).toBe(401);
  });

  it('returns 200 for authed user', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/members`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
```

**Key rules:**
- `beforeAll` pool query seeds IDs from seed data (do NOT hardcode IDs)
- `afterAll` calls `ctx.pool.end()` — one call per describe block, not `afterEach`
- Auth tests: unauthenticated = raw `ctx.app`; authenticated = `createTestApp({ testSessionUserId: X })`
- Each authed app gets its own `pool.end()` call after use
- `fileParallelism: false` means no concurrent DB mutations — create/cleanup within describe blocks using `beforeAll`/`afterAll`

### Admin Test Directory Structure

```
server/tests/app/admin/
├── admin-analytics.test.js       # admin/analytics.js (2 routes)
├── admin-backups.test.js         # admin/backups.js (5 routes) — migrate from adminRoutes.test.js
├── admin-changelog.test.js       # admin/changelog.js (4 routes)
├── admin-characters.test.js      # admin/characters.js (8 routes)
├── admin-committee.test.js       # admin/committee.js (8 routes)
├── admin-premium.test.js         # admin/premium.js (5 routes)
├── admin-reverification.test.js  # admin/reverification.js (8 routes)
├── admin-scrims.test.js          # admin/scrims-admin.js (4 routes)
├── admin-support-server.test.js  # admin/support-server.js (9 routes)
├── admin-teams.test.js           # admin/teams.js (8 routes)
├── admin-templates.test.js       # admin/templates.js (3 routes)
├── admin-universities.test.js    # admin/universities.js (4 routes)
├── admin-upload.test.js          # admin/upload.js (1 route)
└── admin-users.test.js           # admin/users.js (11 routes)
```

**Import path adjustment:** Admin tests are one directory deeper, so imports become `../../helpers/app.js` and `../../helpers/factories.js`.

### Discord Integration Mocking Pattern

```javascript
// Source: server/tests/app/discordRoutes.test.js (existing)
import { vi } from 'vitest';

// Mock the utils/discord.js dependency (OAuth token utilities)
vi.mock('../../utils/discord.js', () => ({
  getValidDiscordToken: vi.fn().mockResolvedValue('mock-token'),
  getUserGuilds: vi.fn().mockResolvedValue([
    { id: 'guild-123', permissions: '0x20', name: 'Test Guild' },
  ]),
}));

// For routes that call discordBot client methods, mock via app.locals
// The createTestApp already passes enableDiscordBot: false, so req.app.locals.discordBot is null
// Routes defensively check botClient?.guilds?.cache?.get(...) — null-safe, returns null guildInfo
// This is sufficient for most status/GET routes
// For routes that call discordBot.someMethod(), mock at the service import boundary:
// vi.mock('../../services/discordBot/index.js', () => ({ ... }))
```

**Coverage note:** `discord-integration.js` is already at 54.77% via the existing `discordRoutes.test.js`. The target is 50%, which is already met. The phase should verify this and add tests for uncovered routes (lines 1356, 1364-1390 are the main gaps — game-servers routes at the bottom of the file).

### Backup Route Mocking Pattern

```javascript
// admin/backups.js imports from server/utils/backup.js
// Mock at the utility boundary:
vi.mock('../../utils/backup.js', () => ({
  getBackupList: vi.fn().mockResolvedValue([]),
  triggerBackup: vi.fn().mockResolvedValue({ id: 1, status: 'in_progress' }),
  getDiskStatus: vi.fn().mockResolvedValue({ free: 1000, total: 5000 }),
  deleteBackup: vi.fn().mockResolvedValue(true),
  getBackupPath: vi.fn().mockReturnValue('/tmp/fake-backup.tar.gz'),
}));
```

### Factory Helpers Needed

The existing factories.js covers trials and welfare. New helpers required:

```javascript
// Add to server/tests/helpers/factories.js

/**
 * Creates a committeerole for testing president handover / role assignment.
 * Returns { role_id, uni_id }
 */
export async function createCommitteeRole(pool, uniId, overrides = {}) {
  const name = overrides.name ?? `Test Role ${Date.now()}`;
  const isPresident = overrides.is_president ?? false;
  const roleOrder = overrides.role_order ?? 99;
  const res = await pool.query(
    `INSERT INTO committeerole (uni_id, role_name, is_president, role_order)
     VALUES ($1, $2, $3, $4) RETURNING role_id`,
    [uniId, name, isPresident, roleOrder]
  );
  return res.rows[0].role_id;
}

/**
 * Assigns a committee role to a user (usercommitteerole row).
 */
export async function assignCommitteeRole(pool, userId, roleId) {
  await pool.query(
    `INSERT INTO usercommitteerole (user_id, role_id, is_active)
     VALUES ($1, $2, TRUE)
     ON CONFLICT DO NOTHING`,
    [userId, roleId]
  );
}

/**
 * Creates a second test user in the seed university.
 * Useful for handover tests where a second member is needed.
 */
export async function createTestUser(pool, uniId, overrides = {}) {
  const username = overrides.username ?? `testuser_${Date.now()}`;
  const email = overrides.email ?? `${username}@test.example.com`;
  const res = await pool.query(
    `INSERT INTO "User" (username, display_name, university_email, personal_email, uni_id)
     VALUES ($1, $1, $2, $2, $3) RETURNING user_id`,
    [username, email, uniId]
  );
  return res.rows[0].user_id;
}
```

**When to add more:** The members.js `/handover` route (line 577) and `/years/year-handover` route (line 813) will need a second user with a president role. The trials-live.js routes require a trial in `in_progress` status — use `createTrial(pool, uniId, userId, gameId, { status: 'in_progress' })`.

### SQL Indexing Pattern

```sql
-- Migration format (single file, numbered 145+):
-- CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_name ON table(column);

-- Annotate complex queries in route files like:
-- EXPLAIN ANALYZE:
--   seq scan on usercommitteerole (rows ~50, filter: is_active=true)
--   index scan on committeerole via idx_committeerole_uni_id
--   nested loop — optimal given cardinality
SELECT ucr.user_id, cr.role_name ...
FROM usercommitteerole ucr
JOIN committeerole cr ON ucr.role_id = cr.role_id
WHERE cr.uni_id = $1 AND ucr.is_active = TRUE
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Session auth in tests | Custom session middleware | `createTestApp({ testSessionUserId })` |
| DB seeding | Inline INSERT in every test | `factories.js` helper functions |
| Discord client | Real Discord.js calls | `vi.mock` at service/utility boundary |
| File I/O in backup tests | Real filesystem | `vi.mock('../../utils/backup.js', ...)` |
| Rate limiter in tests | Disable via config | Already handled — `vi.mock('express-rate-limit', ...)` in setup.js |
| Index detection | Manual schema inspection | Check `database/schema.sql` CREATE INDEX section (lines 1993+) before adding |

---

## Common Pitfalls

### Pitfall 1: Import path depth for admin/ subdirectory
**What goes wrong:** Copying a committee test file and forgetting to change `../helpers/` to `../../helpers/` — test crashes with "Cannot find module".
**How to avoid:** Admin tests live at `tests/app/admin/` (three levels deep from server root), committee at `tests/app/committee/`. All helper imports need `../../helpers/`.

### Pitfall 2: Not ending pool connections
**What goes wrong:** Each call to `createTestApp()` opens a new pool. Forgetting `await authed.pool.end()` leaks connections and causes the test suite to hang after the last test.
**How to avoid:** Every `createTestApp({ testSessionUserId })` call inside an `it()` block must be followed by `await authed.pool.end()`. The shared `ctx` from `beforeAll` gets ended in `afterAll`.

### Pitfall 3: Hardcoded database IDs
**What goes wrong:** `uni_id = 1` in tests breaks when seed data changes. Tests that pass locally fail in CI after a schema reset.
**How to avoid:** Always query seed data by stable natural keys (`WHERE username = 'sneaky'`, `WHERE game_name = 'Valorant'`).

### Pitfall 4: Testing with in_progress trials without seeding lobby_state
**What goes wrong:** `trials-live.js` routes like `GET /:trial_session_id/lobby-state` (line 232) return 404 if the trial has no active session in the socket state, even if the trial row exists with `status = 'in_progress'`.
**How to avoid:** For trials-live tests, mock or stub socket state, or test only the auth/validation paths that don't depend on live session state. The `/finish-trial` and `/next-round` routes require specific preconditions — test auth boundaries (401/403) as the primary coverage goal.

### Pitfall 5: discord-integration.js already at 50% target
**What goes wrong:** Spending significant effort on discord-integration.js tests when the target is already met.
**How to avoid:** The current coverage is 54.77% (verified 2026-04-17). The target is 50%. Verify first, then decide whether to add tests for game-servers routes (lines 1196-1390) or declare the target met.

### Pitfall 6: Duplicate indexes in migration
**What goes wrong:** Adding `CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_scrim_match_challenger` when it already exists in schema.sql (line 3212).
**How to avoid:** Always cross-reference `database/schema.sql` lines 1993-3214 before adding an index. The `IF NOT EXISTS` guard prevents runtime failure but wastes a migration entry.

### Pitfall 7: CONCURRENTLY in transactions
**What goes wrong:** `CREATE INDEX CONCURRENTLY` cannot run inside a transaction block. Some migration runners wrap everything in `BEGIN`/`COMMIT`.
**How to avoid:** The manual migration runner in this project does NOT wrap in a transaction (see `database/README.md` instructions). Run CONCURRENTLY statements outside any explicit BEGIN block in the migration file.

---

## Code Examples

### Auth boundary test (minimal pattern for high-count route files)
```javascript
// Source: established pattern from committee-members.test.js
describe('auth boundaries', () => {
  const protectedRoutes = [
    ['GET', `/api/admin/analytics`],
    ['GET', `/api/admin/analytics/universities`],
  ];
  it.each(protectedRoutes)('%s %s → 401 unauthenticated', async (method, route) => {
    const res = await request(ctx.app)[method.toLowerCase()](route);
    expect(res.status).toBe(401);
  });
});
```
Using `it.each` for auth boundaries reduces boilerplate when a sub-router has 8+ routes that all require the same 401 check.

### Trials-live test with status precondition
```javascript
// For routes that check trial status = 'in_progress':
let trialId;
beforeAll(async () => {
  trialId = await createTrial(ctx.pool, uniId, userId, gameId, { status: 'in_progress' });
});
afterAll(async () => {
  await cleanupTrial(ctx.pool, trialId);
});

it('returns lobby state 200', async () => {
  const authed = await createTestApp({ testSessionUserId: userId });
  const res = await request(authed.app)
    .get(`/api/committee/${uniId}/trials/live/${trialId}/lobby-state`);
  // May return 200 with null state or 404 if no socket state — test the shape
  expect([200, 404]).toContain(res.status);
  await authed.pool.end();
});
```

### Migration file structure
```sql
-- 145_add_missing_indexes.sql
-- Strategic indexes for frequently JOINed FK columns identified in Phase 12 audit.
-- All statements use CONCURRENTLY and IF NOT EXISTS to be safe for production re-runs.

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_scrim_match_game_id
  ON public.scrim_match(game_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_scrim_match_status
  ON public.scrim_match(status);
```

---

## SQL Indexing Analysis

### Already Well-Indexed (do NOT add duplicates)

The schema has extensive indexes (lines 1993-3214 of schema.sql). Key coverage:

| Table | Indexed Columns |
|-------|----------------|
| usercommitteerole | user_id, role_id, (user_id, is_active) |
| committeerole | uni_id, (uni_id, role_order) |
| rolepermission | role_id, game_id, team_id, permission_type |
| trialsession | (uni_id, game_id), status, created_at |
| trialsignup | trial_session_id, user_id, status, rating |
| team | uni_id, game_id, (uni_id, game_id), captain_id |
| teamuser | team_id, user_id |
| User | uni_id, discord_id, is_platform_admin |
| scrim_match | challenger_team_id, challenged_team_id |
| scrim_result | match_id |

### Missing Indexes (candidates for migration 145)

| Table | Column | Evidence | Frequency |
|-------|--------|---------|-----------|
| scrim_match | game_id | Used in JOIN `ON g.game_id = sm.game_id` across scrims.js, public.js, users.js, stats.js | 10+ queries |
| scrim_match | status | Filtered as `sm.status = 'completed'` / `sm.status NOT IN (...)` | 21 occurrences |

**Confidence:** HIGH — verified against schema.sql (no idx_scrim_match_game_id or idx_scrim_match_status found in lines 3210-3214 of schema.sql).

**Not worth indexing:**
- `scrim_result.winner_team_id` — selected in output but never JOINed or filtered on
- `scrim_result.recorded_by` — same, only selected
- Tables with very low row counts (meetings, society_mail) — sequential scans are faster

### EXPLAIN ANALYZE Annotation Targets

The 4 flagged files from CONTEXT.md:

| File | Query to annotate | Supporting indexes |
|------|------------------|--------------------|
| stats.js | scrim_match multi-JOIN (line 69) | idx_scrim_match_challenger, idx_scrim_match_challenged, + new idx_scrim_match_game_id |
| committee/roles.js | ucr JOIN cr pattern (lines 58, 68, 228, 261, 302, 401, 402) | idx_ucr_role_id, idx_committeerole_uni_id |
| committee/teams.js | team JOIN patterns | idx_team_uni_game, idx_team_game_id |
| committee/tasks.js | committeetask JOIN | idx_committeetask_uni, idx_committeetask_status |

---

## Coverage Gap Analysis: What Tests to Write

### Wave 1 — Highest risk, largest gaps

**committee/members.js (34.81% → 70%)**
Routes not yet covered (lines 324-1462):
- `GET /members/pending` — president-gated pending invite list
- `POST /members/pending` — create pending invite  
- `DELETE /members/pending/:invite_id` — cancel invite
- `PATCH /members/pending/:invite_id` — change invite role
- `POST /handover` — president handover (requires 2 users + president role)
- `GET /years`, `POST /years`, `PATCH /years/:year_id` — year management
- `POST /years/year-handover` — year handover
- `PATCH /members/:user_id/:role_id/description` — description update
- `GET /portal-members`, `DELETE /portal-members/:user_id`, `PATCH /portal-members/:user_id/alumni`
- `GET /alumni-applications`, `PATCH /alumni-applications/:application_id`

New factories needed: `createCommitteeRole`, `assignCommitteeRole`, `createTestUser`.

**committee/trials-live.js (20.26% → 70%)**
Routes not yet covered (all 7 routes need auth + basic happy-path tests):
- `GET /session/:trial_session_id/active`
- `POST /:trial_session_id/observer-token`
- `GET /:trial_session_id/lobby-state`
- `POST /:trial_session_id/lobby-state`
- `POST /:trial_session_id/next-round`
- `POST /:trial_session_id/save-teams`
- `POST /:trial_session_id/finish-trial`

Note: live routes depend on socket state for full behavior — test auth/validation boundaries. Use `createTrial(..., { status: 'in_progress' })` as precondition.

**committee/meetings.js (24.62% → 70%)**
All 12 routes need auth boundaries + at least one happy-path each. No factories exist for meetings — use direct `pool.query` INSERT in beforeAll.

### Wave 2 — High risk, moderate gaps

**committee/teams.js (41.54% → 70%)** — 8 routes, team join/leave/management flows
**committee/roles.js (52.54% → 70%)** — role CRUD + permission management
**committee/trials-signups.js (50.81% → 70%)** — signup accept/reject + manual signup
**committee/page.js (54.98% → 70%)** — page builder CRUD
**committee/trials.js (64.74% → 70%)** — close trial flow

### Wave 3 — discord-integration.js (54.77% → already meets 50% target)

Verify first. If additional tests are written, target the game-servers group (lines 1196-1390): `GET /game-servers`, `POST /game-servers`, `DELETE /game-servers/:game_id`, `GET /game-servers/:game_id/channels`, `GET /game-servers/:game_id/roles`.

### Wave 4 — Admin sub-routers

Files already meeting 70%: backups.js (72.77%), changelog.js (75.92%), teams.js (73.01%), templates.js (87.22%).

Largest gaps (prioritise):
- admin/reverification.js (24.53%) — 8 routes, bulk reverification endpoints
- admin/scrims-admin.js (28.08%) — 4 routes: list, submit result, get disputes, manage dispute
- admin/support-server.js (45.08%) — 9 routes: server-stats (already in adminRoutes.test.js), support-server CRUD

Migration plan for adminRoutes.test.js (636 lines):
- `describe('admin routes')` → split across admin-users.test.js, admin-universities.test.js, admin-analytics.test.js
- `describe('Backup endpoints')` → admin-backups.test.js (already well-covered)
- `describe('User Management Extensions')` → admin-users.test.js
- `describe('Server Logs Management')` → admin-support-server.test.js (server log routes in support-server.js)
- `describe('University & Committee Management')` → admin-universities.test.js + admin-committee.test.js
- `describe('Team & Game Management')` → admin-teams.test.js + admin-characters.test.js
- `describe('Template Management Extensions')` → admin-templates.test.js
- `describe('Admin Coverage Extensions')` → distribute to domain files
- `describe('Server Stats')` → admin-support-server.test.js

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (current version) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose` |
| Full suite + coverage | `TEST_DATABASE_URL=... npx vitest run --coverage` |
| Single file | `TEST_DATABASE_URL=... npx vitest run tests/app/admin/admin-users.test.js` |

### Phase Requirements to Test Map

| Req | Behavior | Test Type | File |
|-----|----------|-----------|------|
| TEST-01 | committee route coverage 70%+ per file | integration | `tests/app/committee/*.test.js` |
| TEST-02 | trials route coverage 70%+ per file | integration | `tests/app/committee/committee-trials-live.test.js` etc. |
| TEST-03 | admin route coverage 70%+ per file | integration | `tests/app/admin/*.test.js` |
| TEST-04 | discord route coverage 50%+ | integration | `tests/app/discordRoutes.test.js` |
| INDEX | scrim_match.game_id + status indexed | migration | `database/migrations/145_*.sql` |
| DOCS | Indexing strategy documented | documentation | `database/README.md` |

### Sampling Rate
- **Per test file commit:** `TEST_DATABASE_URL=... npx vitest run tests/app/admin/admin-<name>.test.js`
- **Per wave merge:** `TEST_DATABASE_URL=... npx vitest run --coverage` — check per-file %
- **Phase gate:** All per-file targets met, migration applied cleanly, README updated

### Wave 0 Gaps
- [ ] `server/tests/app/admin/` directory — does not exist yet
- [ ] 14 admin test files — none exist yet
- [ ] `createCommitteeRole`, `assignCommitteeRole`, `createTestUser` in factories.js — not yet present
- [ ] Migration `145_add_missing_indexes.sql` — not yet created

---

## State of the Art

| Old Approach | Current Approach |
|--------------|-----------------|
| Single `adminRoutes.test.js` (636 lines, all admin tests) | One file per sub-router in `tests/app/admin/` |
| Coverage measured as group aggregate | Per-file 70% threshold enforced |
| No EXPLAIN ANALYZE annotations | Annotate complex multi-table JOINs with comment blocks |

---

## Open Questions

1. **committee/meetings.js scope — is it in Phase 12?**
   - What we know: CONTEXT.md says "committee sub-routes" and meetings.js is a committee sub-route at 24.62%
   - What's unclear: Not explicitly mentioned by name in the locked decisions list
   - Recommendation: Include it — "all HTTP route groups: committee sub-routes" covers it; the large gap makes it valuable

2. **discord-integration.js target already met**
   - What we know: 54.77% current, 50% target
   - Recommendation: Plan should verify the target is met, add game-servers tests only if easy wins exist, do not over-invest

3. **admin/support-server.js Discord bot dependency**
   - What we know: Routes like `POST /support-server/sync-all` and `POST /support-server/post-scrim-roles` may call `req.app.locals.discordBot` methods
   - Recommendation: Mock `discordBot` via `app.locals` — `enableDiscordBot: false` in `createTestApp` sets it to null; routes should be null-safe

---

## Sources

### Primary (HIGH confidence)
- Direct code inspection: `server/tests/app/committee/*.test.js` — verified patterns
- Direct code inspection: `server/vitest.config.js` — verified configuration
- Direct code inspection: `database/schema.sql` lines 1993-3214 — verified all existing indexes
- Live coverage run: `npx vitest run --coverage` 2026-04-17 — all coverage numbers verified

### Secondary (MEDIUM confidence)
- Vitest documentation: `fileParallelism: false` behavior confirmed in project config

---

## Metadata

**Confidence breakdown:**
- Coverage baselines: HIGH — numbers verified by live coverage run
- Standard patterns: HIGH — sourced directly from existing test files
- Missing indexes: HIGH — cross-referenced against schema.sql CREATE INDEX section
- Factory helpers needed: MEDIUM — derived from route analysis; exact signatures may need adjustment when writing tests

**Research date:** 2026-04-17
**Valid until:** 2026-05-17 (stable domain — test infrastructure and SQL schema do not change frequently)
