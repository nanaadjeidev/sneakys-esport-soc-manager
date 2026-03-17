# Phase 7: Test Coverage - Context

**Gathered:** 2026-03-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Raise backend test coverage for four route groups past their targets:
- Committee: 19% → 60%+
- Trials: 31% → 60%+
- Admin: 38% → 60%+
- Discord: 24% → 50%+

This is test-writing work only. No feature changes, no route changes. The committee monolith split (Phase 4) is already done — 13 sub-files exist in server/routes/committee/.

Requirements: TEST-01, TEST-02, TEST-03, TEST-04

</domain>

<decisions>
## Implementation Decisions

### Test file organization
- Committee tests: split into domain-specific files under `server/tests/app/committee/` subfolder (mirrors server/routes/committee/ structure)
  - One file per sub-module: committee-trials.test.js, committee-welfare.test.js, committee-roles.test.js, committee-teams.test.js, committee-discord.test.js, committee-page.test.js, etc.
- Existing `committeeRoutes.test.js`: migrate its current tests into the relevant domain files, then delete it
- Trials, admin, discord: keep as single files (not split further); they lack the sub-module complexity of committee

### Coverage strategy
- Priority order for all 4 route groups:
  1. Auth/permission boundaries first — unauthenticated rejection, wrong-role rejection
  2. Validation rejection cases — malformed request bodies return 400 (confirms Zod schemas wired up from Phase 2)
  3. Happy-path success cases to push past the 60%/50% threshold
- Discord follows the same priority despite the lower 50% target

### Test data & fixtures
- Introduce reusable factory helpers at `server/tests/helpers/factories.js`
- Factories to include: `createTrial(pool, uniId)`, `createWelfareTicket(pool, userId)`, `createSignup(pool, trialId, userId)`, and others as needed
- Cleanup: use `afterAll` per describe block (matches current pattern — not afterEach)
- Reuse the existing 'sneaky' seed user/university — factories build on top of seed data via `ctx.pool`, `userId`, `uniId`

### Discord mocking strategy
- Mock the Discord bot client/service using `vi.mock` (consistent with how express-rate-limit is mocked in other tests)
- Mock both success and degraded (Discord throws/unavailable) paths — confirms graceful degradation is working
- Replace `discordRoutes.test.js` entirely with a fresh file that has proper vi.mock infrastructure from the start

### Claude's Discretion
- Exact factory function signatures and which tables each factory inserts into
- Which specific committee sub-modules get test files vs. which have enough coverage from existing tests
- Exact mock shape for the Discord client (guild, members, roles)
- Order of waves / which route groups get tackled first

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/tests/helpers/app.js`: `createTestApp({ testSessionUserId })` — standard way to get an authed app instance. All new tests should use this.
- `server/tests/helpers/db.js`: `initTestDb()` — full schema reset + migrations + seed. Already in use via setup.js.
- `server/tests/setup.js`: global beforeAll/afterAll wiring for the test DB
- Existing test files: `trialsRoutes.test.js` (214 lines), `adminRoutes.test.js` (260 lines) — patterns to follow for the additions
- `committeeRoutes.test.js` (155 lines): existing tests to migrate into domain files before deletion

### Established Patterns
- Auth test pattern: `request(ctx.app).get(route)` → expect 401, then `createTestApp({ testSessionUserId: userId })` → expect 200
- Pool queries in beforeAll to look up seed user/uni IDs — consistent across all existing files
- `fileParallelism: false` in vitest.config.js — tests run serially to prevent schema-drop race conditions; test isolation depends on DB state being stable
- vi.mock already used for express-rate-limit in authRoutes.test.js — same pattern applies to Discord service mocking

### Integration Points
- New committee test files at `server/tests/app/committee/` need to be picked up by vitest's `include: ['./tests/**/*.test.js']` glob — this already matches recursively, no config change needed
- Discord route file: `server/routes/discord-integration.js` — the target for coverage; imports from `server/services/discordBot/`
- Committee sub-route files: `server/routes/committee/*.js` — each one is the coverage target for its corresponding test file

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 07-test-coverage*
*Context gathered: 2026-03-16*
