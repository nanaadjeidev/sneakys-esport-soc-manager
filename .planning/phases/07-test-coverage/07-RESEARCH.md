# Phase 7: Test Coverage - Research

**Researched:** 2026-03-16
**Domain:** Vitest integration testing, Express route coverage, Discord service mocking
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Test file organization**
- Committee tests: split into domain-specific files under `server/tests/app/committee/` subfolder (mirrors server/routes/committee/ structure)
  - One file per sub-module: committee-trials.test.js, committee-welfare.test.js, committee-roles.test.js, committee-teams.test.js, committee-discord.test.js, committee-page.test.js, etc.
- Existing `committeeRoutes.test.js`: migrate its current tests into the relevant domain files, then delete it
- Trials, admin, discord: keep as single files (not split further); they lack the sub-module complexity of committee

**Coverage strategy**
- Priority order for all 4 route groups:
  1. Auth/permission boundaries first — unauthenticated rejection, wrong-role rejection
  2. Validation rejection cases — malformed request bodies return 400 (confirms Zod schemas wired up from Phase 2)
  3. Happy-path success cases to push past the 60%/50% threshold
- Discord follows the same priority despite the lower 50% target

**Test data & fixtures**
- Introduce reusable factory helpers at `server/tests/helpers/factories.js`
- Factories to include: `createTrial(pool, uniId)`, `createWelfareTicket(pool, userId)`, `createSignup(pool, trialId, userId)`, and others as needed
- Cleanup: use `afterAll` per describe block (matches current pattern — not afterEach)
- Reuse the existing 'sneaky' seed user/university — factories build on top of seed data via `ctx.pool`, `userId`, `uniId`

**Discord mocking strategy**
- Mock the Discord bot client/service using `vi.mock` (consistent with how express-rate-limit is mocked in other tests)
- Mock both success and degraded (Discord throws/unavailable) paths — confirms graceful degradation is working
- Replace `discordRoutes.test.js` entirely with a fresh file that has proper vi.mock infrastructure from the start

### Claude's Discretion
- Exact factory function signatures and which tables each factory inserts into
- Which specific committee sub-modules get test files vs. which have enough coverage from existing tests
- Exact mock shape for the Discord client (guild, members, roles)
- Order of waves / which route groups get tackled first

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| TEST-01 | Committee route test coverage raised from 19% to 60%+ | 13 committee sub-files identified; existing committeeRoutes.test.js (155 lines, 16 tests) to migrate; ~5 domain test files planned covering members, roles, teams, welfare, page, events, tasks, and 4 trials sub-modules |
| TEST-02 | Trials route test coverage raised from 31% to 60%+ | Trials route is 489 lines with 4 endpoints (characters, ranks, public GET, public signup); existing 214-line test covers ~31%; gap is in signup edge cases (custom_fields, closed session, deadline expired) and no-show boundary |
| TEST-03 | Admin route test coverage raised from 38% to 60%+ | Admin route is 2,932 lines with ~50 handlers; existing 260-line test covers basic CRUD and premium toggle; uncovered high-value areas: secondary-university, server-log deletion, committee-role management, team CRUD, game/character CRUD |
| TEST-04 | Discord route test coverage raised from 24% to 50%+ | discord-integration.js is 1,118 lines with ~25 handlers; existing test has only 2 tests; gaps across: link/unlink, defaults, roles, events, notify-unsigned, sync-all — all require bot client mock |
</phase_requirements>

## Summary

Phase 7 is test-only work: write more Vitest integration tests for four backend route groups until each hits its coverage target. No feature changes, no new routes. The infrastructure is all in place — `createTestApp`, `initTestDb`, seed data, and the existing test patterns all work correctly.

The biggest single effort is committee. Its monolith was split in Phase 4 into 13 sub-files totalling ~2,750 lines of code. The current `committeeRoutes.test.js` (155 lines, 16 tests, all GET happy-paths) will be migrated into 8+ domain-specific test files under `server/tests/app/committee/`, then deleted. Each new file covers one sub-module with auth boundary, validation rejection, and happy-path cases.

Discord integration requires a vi.mock for `req.app.locals.discordBot` before most of its routes can be tested. The current `discordRoutes.test.js` will be replaced entirely. Most discord routes use a null/no-op bot in the test environment (since `createTestApp` passes `enableDiscordBot: false`) — the mock must simulate both the case where the bot object exists and the case where it is null.

**Primary recommendation:** Build `server/tests/helpers/factories.js` first (Wave 0), then tackle committee sub-modules in Wave 1, then admin+trials+discord in Wave 2.

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| vitest | existing | Test runner, coverage via v8 | Already in use across 26 test files |
| supertest | existing | HTTP integration testing | Already in use; wraps Express app for request simulation |
| @vitest/coverage-v8 | existing | Statement/branch/function/line coverage | Configured in vitest.config.js |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| vi.mock | built-in vitest | Module-level mocking | Discord bot client, email, rate-limit — any external side-effect |
| pg Pool | existing | Direct DB queries in test setup/teardown | Creating/deleting test fixtures in beforeAll/afterAll |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Inline DB inserts | Separate factories.js | Factories chosen — reduces duplication across 8+ test files |
| afterEach cleanup | afterAll cleanup | afterAll chosen — matches existing pattern; test DB is reset per run anyway |

**Installation:** No new packages required. All test dependencies already installed.

## Architecture Patterns

### Recommended Project Structure

New files to create:

```
server/tests/
├── helpers/
│   └── factories.js           # NEW — createTrial, createSignup, createWelfareTicket, etc.
└── app/
    ├── committee/             # NEW directory — mirrors server/routes/committee/
    │   ├── committee-members.test.js
    │   ├── committee-roles.test.js
    │   ├── committee-teams.test.js
    │   ├── committee-team-categories.test.js
    │   ├── committee-welfare.test.js
    │   ├── committee-page.test.js
    │   ├── committee-events.test.js
    │   ├── committee-tasks.test.js
    │   └── committee-trials.test.js    # covers trials.js + trials-conduct + trials-live + trials-signups
    ├── committeeRoutes.test.js          # DELETE after migration
    ├── discordRoutes.test.js            # REPLACE entirely
    ├── trialsRoutes.test.js             # EXTEND with new describe blocks
    └── adminRoutes.test.js              # EXTEND with new describe blocks
```

Vitest's glob `include: ['./tests/**/*.test.js']` already picks up the `committee/` subdirectory — no config change needed.

### Pattern 1: Standard Auth Test Block

Every route group gets this pattern as its first describe block:

```javascript
// Source: existing trialsRoutes.test.js and committeeRoutes.test.js
describe('auth boundaries', () => {
  it('rejects unauthenticated request', async () => {
    const res = await request(ctx.app).get(`/api/committee/${uniId}/roles`);
    expect(res.status).toBe(401);
  });

  it('rejects non-committee user', async () => {
    const nonMember = await createTestApp({ testSessionUserId: outsideUserId });
    const res = await request(nonMember.app).get(`/api/committee/${uniId}/roles`);
    expect(res.status).toBe(403);
    await nonMember.pool.end();
  });
});
```

### Pattern 2: President-Gated Route Test

The seed creates a 'President' role (role_name = 'President'). Migration 081 sets `is_president=TRUE` on it. Tests that hit president-gated routes must assign 'sneaky' to the President role:

```javascript
// In beforeAll, after getting userId and roleId:
const presidentRole = await ctx.pool.query(
  'SELECT role_id FROM committeerole WHERE uni_id = $1 AND is_president = TRUE',
  [uniId]
);
const presidentRoleId = presidentRole.rows[0]?.role_id;

await ctx.pool.query(
  'INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING',
  [userId, presidentRoleId]
);
```

This is critical — `requirePresident()` middleware checks `cr.is_president = TRUE`, not role name.

### Pattern 3: Factory Helper Shape

```javascript
// server/tests/helpers/factories.js
export async function createTrial(pool, uniId, userId, gameId, overrides = {}) {
  const result = await pool.query(
    `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
     VALUES ($1, $2, $3, 'open', $4)
     RETURNING trial_session_id`,
    [uniId, gameId, overrides.title ?? 'Factory Trial', userId]
  );
  return result.rows[0].trial_session_id;
}

export async function cleanupTrial(pool, trialSessionId) {
  await pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [trialSessionId]);
  await pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [trialSessionId]);
}

export async function createSignup(pool, trialSessionId, userId) {
  const result = await pool.query(
    `INSERT INTO TrialSignup (trial_session_id, user_id, status, custom_responses)
     VALUES ($1, $2, 'pending', '{}')
     RETURNING signup_id`,
    [trialSessionId, userId]
  );
  return result.rows[0].signup_id;
}

export async function createWelfareTicket(pool, uniId, submittedBy) {
  const result = await pool.query(
    `INSERT INTO welfare_ticket (uni_id, submitted_by, content, status, urgency)
     VALUES ($1, $2, 'Test welfare content', 'open', 'low')
     RETURNING ticket_id`,
    [uniId, submittedBy]
  );
  return result.rows[0].ticket_id;
}
```

### Pattern 4: Discord Bot Mock

The discord-integration.js routes access `req.app.locals.discordBot?.client`. Since `createTestApp` sets `enableDiscordBot: false`, `req.app.locals.discordBot` is undefined in all tests. Routes handle this gracefully (optional chaining throughout). However, to test the "bot is present" branches we need to inject a mock bot into `app.locals` after creation, or mock the module that provides it.

The cleanest approach: create a helper that returns an app with a mock bot injected into locals:

```javascript
// In test file, no module-level vi.mock needed for most discord routes
// Routes use req.app.locals.discordBot?.client — inject directly after createTestApp:

const authed = await createTestApp({ testSessionUserId: userId });
authed.app.locals.discordBot = {
  client: {
    guilds: {
      cache: {
        get: vi.fn().mockReturnValue({ id: '123', name: 'Test Guild', iconURL: () => null }),
        has: vi.fn().mockReturnValue(true),
      }
    }
  }
};
```

For routes that import Discord utilities directly (e.g. `getValidDiscordToken`, `getUserGuilds`), use `vi.mock` at the top of the test file:

```javascript
vi.mock('../../utils/discord.js', () => ({
  getValidDiscordToken: vi.fn().mockResolvedValue('mock-token'),
  getUserGuilds: vi.fn().mockResolvedValue([
    { id: 'guild-123', permissions: '0x20', name: 'Test Guild' }
  ]),
}));
```

### Anti-Patterns to Avoid

- **Spawning a new `createTestApp` per test instead of sharing:** Each `createTestApp` call opens a new DB pool. Close it in afterAll, not inline. The current trialsRoutes.test.js does create per-test apps for some isolation cases — this is acceptable but each must call `pool.end()`.
- **Testing Discord routes that require actual bot API calls without mocking:** Routes like `/link` call `getUserGuilds()` which hits Discord's API. Always mock `discord.js` utils for these tests.
- **Not cleaning up factory-created rows:** Factories insert rows; `afterAll` blocks must delete them in FK-safe order (signups before sessions, activity before tickets).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| DB reset between test runs | Custom truncate/drop logic | `initTestDb()` in `helpers/db.js` | Already drops schema, re-creates, seeds, runs all migrations |
| Auth session in tests | Custom session middleware | `createTestApp({ testSessionUserId })` | Already wires `testSessionUserId` into express-session via app.js |
| Fixture creation | Raw SQL per test | `factories.js` helpers | Keeps test files focused on assertions, not setup SQL |
| Coverage reporting | Custom scripts | `npx vitest run --coverage` | v8 provider already configured with thresholds |

**Key insight:** The entire test infrastructure already exists. The only new shared code is `factories.js`.

## Common Pitfalls

### Pitfall 1: Pool Not Closed

**What goes wrong:** Test creates app with `createTestApp({ testSessionUserId })` inside an `it()` block and never calls `pool.end()`. Vitest hangs or reports open handles.

**Why it happens:** Each `createTestApp` call opens a new `pg.Pool`. Must be closed explicitly.

**How to avoid:** Always `await authed.pool.end()` at the end of any test that creates its own app instance, OR hoist the app to a `beforeAll`/`afterAll` pair within the describe block.

**Warning signs:** Test suite hangs after completion, "open handles" warning from Vitest.

### Pitfall 2: requirePresident vs. Role Name Check

**What goes wrong:** Tests assign 'sneaky' to ANY role expecting president-gated routes to pass, but they get 403.

**Why it happens:** `requirePresident()` checks `cr.is_president = TRUE` (the boolean column added in migration 081), not role name. The existing `committeeRoutes.test.js` assigns the first role by `role_order ASC` — this works for basic committee membership checks but NOT for president-gated routes.

**How to avoid:** In test setup, explicitly query `WHERE is_president = TRUE` to get the president role_id.

**Warning signs:** 403 responses from POST /members, DELETE /members, POST /roles, POST /handover routes.

### Pitfall 3: fileParallelism: false Means Serial Execution

**What goes wrong:** Developer assumes tests in `committee/` subdirectory can run in parallel and adds parallel setup, causing schema-drop race conditions.

**Why it happens:** The global `setup.js` calls `initTestDb()` which drops and recreates the public schema. With `fileParallelism: false`, files run one at a time — safe. Adding parallel execution breaks this.

**How to avoid:** Do not change `fileParallelism` in `vitest.config.js`. Accept that test suite will be slower as more files are added.

**Warning signs:** "relation does not exist" errors, "schema already exists" errors in CI.

### Pitfall 4: Discord Routes Need Non-null Bot Mock for "linked" Branches

**What goes wrong:** Test calls `/api/committee/${uniId}/discord/status` and gets a 200 but `guild: null` — the "bot present" code path is never exercised, leaving coverage gaps.

**Why it happens:** `createTestApp` sets `enableDiscordBot: false`, so `req.app.locals.discordBot` is undefined. The routes use optional chaining: `botClient?.guilds?.cache?.get(...)` — this silently returns undefined without error.

**How to avoid:** For routes where you want to test the "bot is present" branch, inject a mock into `app.locals.discordBot` directly after calling `createTestApp`.

**Warning signs:** Coverage shows the guild-present branches (lines ~95-106, ~109-115 of discord-integration.js) as uncovered.

### Pitfall 5: Welfare Tests Require Premium University

**What goes wrong:** Test asserts `status === 200` from GET `/welfare-tickets` but gets 403 with `{error: 'No permission'}`.

**Why it happens:** `welfare.js` uses `hasPermission(db, userId, uniId, 'manage_welfare')`. The seed user 'sneaky' does not have `manage_welfare` permission unless assigned explicitly. The existing `committeeRoutes.test.js` handles this with `expect([200, 403]).toContain(res.status)` — but that approach doesn't help coverage.

**How to avoid:** In beforeAll for committee-welfare tests, add a `rolepermission` row granting `manage_welfare` to the test user's role, OR assign 'sneaky' to the President role (presidents bypass all permission checks via `hasPermission`).

**Warning signs:** Welfare tests always returning 403, welfare route lines never covered.

### Pitfall 6: Admin Route Zod Params Use Different ID Names

**What goes wrong:** Test sends request to `/api/admin/users/abc` and gets a 500 instead of 400.

**Why it happens:** Admin route uses `UserIdParams = z.object({ user_id: ... })` — the param key is `user_id`, not `id`. Zod validation on params is strict about key names matching route params.

**How to avoid:** Check each route's Zod params schema before writing 400-rejection tests for invalid IDs.

**Warning signs:** 500 errors instead of 400 on malformed param tests.

## Code Examples

Verified patterns from project source:

### Committee Sub-module Test File Template

```javascript
// Source: existing committeeRoutes.test.js + trialsRoutes.test.js patterns
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createTrial, cleanupTrial } from '../../helpers/factories.js';

let ctx, userId, uniId, presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']
  );
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;

  // Get president role (is_president = TRUE, set by migration 081)
  const presidentRole = await ctx.pool.query(
    'SELECT role_id FROM committeerole WHERE uni_id = $1 AND is_president = TRUE',
    [uniId]
  );
  presidentRoleId = presidentRole.rows[0]?.role_id;

  // Assign sneaky to president role
  if (presidentRoleId) {
    await ctx.pool.query(
      'INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING',
      [userId, presidentRoleId]
    );
  }
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('GET /:uni_id/trials', () => {
  it('rejects unauthenticated', async () => {
    const res = await request(ctx.app).get(`/api/committee/${uniId}/trials`);
    expect(res.status).toBe(401);
  });

  it('returns trials list for committee member', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/trials`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.trials)).toBe(true);
    await authed.pool.end();
  });
});
```

### Discord Route Test with Bot Mock Injection

```javascript
// Source: discord-integration.js uses req.app.locals.discordBot?.client
describe('GET /status — bot linked branch', () => {
  it('returns guild info when bot is present', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    // Set a fake guild_id on the university
    await authed.pool.query(
      'UPDATE University SET discord_guild_id = $1 WHERE uni_id = $2',
      ['fake-guild-123', uniId]
    );
    // Inject mock bot client
    authed.app.locals.discordBot = {
      client: {
        guilds: {
          cache: {
            get: vi.fn().mockReturnValue({ id: 'fake-guild-123', name: 'Mock Guild', iconURL: () => null }),
            has: vi.fn().mockReturnValue(true),
          }
        }
      }
    };
    const res = await request(authed.app).get(`/api/committee/${uniId}/discord/status`);
    expect(res.status).toBe(200);
    expect(res.body.guild.name).toBe('Mock Guild');
    // Cleanup
    await authed.pool.query('UPDATE University SET discord_guild_id = NULL WHERE uni_id = $1', [uniId]);
    await authed.pool.end();
  });
});
```

### Admin Secondary-University Test (uncovered endpoint)

```javascript
// Source: admin.js line 1039 — PUT /users/:user_id/secondary-university
describe('PUT /api/admin/users/:user_id/secondary-university', () => {
  it('returns 400 for invalid secondary_uni_id type', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/users/${adminUserId}/secondary-university`)
      .send({ secondary_uni_id: 'not-a-number' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('sets secondary university for user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/users/${adminUserId}/secondary-university`)
      .send({ secondary_uni_id: null }); // clear it
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
```

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| Single committeeRoutes.test.js (155 lines, GET-only) | 8+ domain files in committee/ subdirectory | Mirrors source structure; easier to locate tests for a given route file |
| discordRoutes.test.js with 2 tests, no mocking | Fresh file with vi.mock for discord utils + app.locals injection | Tests both bot-present and bot-absent branches |

**Deprecated/outdated:**
- `committeeRoutes.test.js`: will be deleted after its 16 tests are migrated to domain files. The migrated tests should live in `committee-members.test.js` (GET /members, /all-members, /my-permissions, /my-roles), `committee-roles.test.js` (GET /roles), `committee-page.test.js` (GET /page/*), `committee-tasks.test.js` (GET /tasks), and `committee-welfare.test.js` (GET /welfare-tickets).

## Route Coverage Analysis

### Trials (31% → 60%+)

Trials route has 4 endpoints in 489 lines. Existing 214-line test covers the main happy paths. Gaps:

| Endpoint | Current Coverage | Gap |
|----------|-----------------|-----|
| GET /games/:game_id/characters | Covered (2 tests) | None |
| GET /games/:game_id/ranks | Covered (2 tests) | None |
| GET /public/:url_slug/:game_name | Covered (4 tests) | Closed session returns 200 with no active trial; session with deadline passed |
| POST /public/signup | Covered (5 tests) | Missing: custom_responses with actual data, closed session 409 path, no_show validation |

To hit 60%+: add 6-8 more describe blocks covering: signup with `custom_fields` data, signup to a closed session (400), the `character_role_mappings` branch in the signup response.

### Admin (38% → 60%+)

Admin route is 2,932 lines with ~50 handlers. Current test covers 17 endpoints (~34%). Uncovered high-value groups:

| Group | Uncovered Handlers | Lines |
|-------|-------------------|-------|
| Secondary university | PUT /users/:id/secondary-university | ~50 |
| Server log deletion | DELETE /server-logs | ~30 |
| Committee role management | POST/GET /universities/:id/roles, POST /roles/:id/permissions, DELETE /roles/:id/permissions/:pid | ~200 |
| Committee end/assign/history | POST /committee-roles/end, POST /assign, GET /history | ~150 |
| Team management | GET/POST/PUT/DELETE /teams, PATCH /teams/:id/active | ~250 |
| Game management | GET/POST/PUT/DELETE /games/:id/characters, GET /games/:id | ~200 |
| Templates | GET/PUT /templates/:id/flags, DELETE /templates/:id | ~150 |
| University update/delete | PUT/DELETE /universities/:uni_id | ~100 |

To hit 60%+: prioritize the small-line high-return groups: server-log deletion (30 lines, 1 test needed), secondary university (50 lines, 2 tests), university update (100 lines, 3 tests).

### Committee (19% → 60%+)

13 sub-files totalling ~2,750 lines. Current committeeRoutes.test.js covers ~16 GET endpoints. Breakdown by sub-module:

| Sub-module | Lines | Priority | Test File |
|------------|-------|----------|-----------|
| members.js | 589 | HIGH | committee-members.test.js |
| trials.js | 267 | HIGH | committee-trials.test.js |
| trials-conduct.js | 258 | HIGH | committee-trials.test.js |
| trials-signups.js | 168 | MEDIUM | committee-trials.test.js |
| trials-live.js | 219 | LOW (in-memory Socket.IO state) | committee-trials.test.js |
| roles.js | 263 | HIGH | committee-roles.test.js |
| teams.js | 202 | HIGH | committee-teams.test.js |
| team-categories.js | 124 | MEDIUM | committee-teams.test.js |
| welfare.js | 103 | MEDIUM | committee-welfare.test.js |
| page.js | 236 | MEDIUM | committee-page.test.js |
| events.js | 158 | MEDIUM | committee-events.test.js |
| tasks.js | 144 | MEDIUM | committee-tasks.test.js |
| discord.js | 13 | delegated to discord-integration | n/a |

`trials-live.js` involves in-memory Socket.IO state — the HTTP endpoints (observer-token, lobby-state, next-round) can still be tested via supertest; they return JSON. The Socket.IO events themselves are out of scope.

### Discord (24% → 50%+)

discord-integration.js is 1,118 lines with ~25 handlers. Current test has 2 tests covering only GET /status. To reach 50%, need coverage of roughly 12 handlers:

| Handler | Mock Required | Complexity |
|---------|--------------|------------|
| GET /status (bot absent branch) | No | Low |
| GET /status (bot present branch) | app.locals mock | Low |
| DELETE /link | No (DB only) | Low |
| GET /bot-invite-url | No | Low |
| GET /roles | No (DB + optional botClient) | Low |
| GET /events (filter logic) | No | Low |
| POST /notify-unsigned | vi.mock discordDm.js | Medium |
| POST /users/sync-all | app.locals mock | Medium |
| PUT /defaults | No (DB update) | Low |
| POST /link (bot not in guild) | app.locals mock | Medium |
| POST /committee-link (not premium) | No | Low |

## Open Questions

1. **trials-live.js observer token and lobby-state endpoints**
   - What we know: these routes update/read in-memory Socket.IO state plus DB rows
   - What's unclear: whether supertest can exercise these without a live Socket.IO server
   - Recommendation: test the HTTP layer only (supertest sends POST, checks JSON response); the in-memory state side-effect is untestable without Socket.IO client but the DB path still runs and contributes to coverage

2. **welfare_ticket table in test DB**
   - What we know: `welfare_ticket` is created via a migration; seed does not insert any tickets
   - What's unclear: exact migration number that creates this table
   - Recommendation: factory `createWelfareTicket` inserts directly; if table doesn't exist in test DB, `initTestDb()` will fail loudly

3. **committee-welfare: premium gating**
   - What we know: `hasPermission(..., 'manage_welfare')` controls access; presidents bypass via elevated check
   - What's unclear: whether the seed test university is premium by default
   - Recommendation: assign sneaky to the President role in welfare test beforeAll; president bypass makes premium irrelevant for route coverage

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (existing, version from server/package.json) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose 2>&1 \| grep -E "✓|✗|PASS|FAIL|Coverage"` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --coverage` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TEST-01 | Committee route coverage >= 60% | integration | `npx vitest run --coverage 2>&1 \| grep committee` | ❌ Wave 0: new files in committee/ |
| TEST-02 | Trials route coverage >= 60% | integration | `npx vitest run --coverage 2>&1 \| grep trials.js` | Partial (trialsRoutes.test.js exists, needs extension) |
| TEST-03 | Admin route coverage >= 60% | integration | `npx vitest run --coverage 2>&1 \| grep admin.js` | Partial (adminRoutes.test.js exists, needs extension) |
| TEST-04 | Discord route coverage >= 50% | integration | `npx vitest run --coverage 2>&1 \| grep discord-integration` | ❌ Wave 0: replace discordRoutes.test.js |

### Sampling Rate
- **Per task commit:** `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run`
- **Per wave merge:** `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --coverage`
- **Phase gate:** Full suite green with coverage thresholds met before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `server/tests/helpers/factories.js` — createTrial, cleanupTrial, createSignup, createWelfareTicket
- [ ] `server/tests/app/committee/` directory — 8+ files listed above
- [ ] `server/tests/app/discordRoutes.test.js` — replace with fresh file (vi.mock infrastructure)

*(No framework install needed — Vitest already present)*

## Sources

### Primary (HIGH confidence)
- Direct code inspection of `server/vitest.config.js` — coverage provider, thresholds, include glob, fileParallelism
- Direct code inspection of `server/tests/helpers/app.js`, `db.js`, `setup.js` — createTestApp interface, initTestDb flow
- Direct code inspection of `server/tests/app/committeeRoutes.test.js`, `trialsRoutes.test.js`, `adminRoutes.test.js`, `discordRoutes.test.js` — existing test patterns
- Direct code inspection of `server/routes/committee/*.js`, `trials.js`, `admin.js`, `discord-integration.js` — route handlers, auth middleware, Zod schemas
- Direct code inspection of `database/seed.sql`, `database/migrations/081_is_president_column.sql` — seed data, president role setup

### Secondary (MEDIUM confidence)
- Vitest docs (known behavior): `vi.mock` is hoisted, `fileParallelism: false` runs test files serially
- Supertest docs (known behavior): `request(app).get(path)` creates isolated HTTP requests

### Tertiary (LOW confidence)
- Coverage threshold gap estimates (19% → 60% for committee): derived from file sizes and existing test line counts; actual percentage will depend on vitest v8 branch counting

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already in use, no new dependencies
- Architecture: HIGH — direct code inspection of all target files and existing patterns
- Pitfalls: HIGH — derived from actual code paths (requirePresident uses boolean column, pool closing is existing pattern issue, welfare uses hasPermission)
- Coverage gap analysis: MEDIUM — estimated from line counts and test counts; exact coverage delta requires running the test suite

**Research date:** 2026-03-16
**Valid until:** Stable (test infrastructure does not change frequently; valid until route files change)
