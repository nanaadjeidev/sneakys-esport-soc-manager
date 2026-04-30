# Phase 12: Test Coverage Increase + Fix Repeated SQL Joins Without Indexing Strategy - Context

**Gathered:** 2026-04-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Two distinct workstreams:

1. **Test coverage increase** — Raise backend test coverage to 70%+ per-file for all HTTP route groups (committee sub-routes, trials sub-routes, admin sub-routers). Raise discord-integration.js to 50%+. Scope is test-writing only: no feature changes, no route changes.

2. **SQL indexing strategy** — Audit all JOIN columns across the codebase, document an indexing strategy in database/README.md, annotate complex queries with EXPLAIN ANALYZE comments, and ship a CREATE INDEX CONCURRENTLY migration with strategic indexes on frequently joined FK columns.

discordBot service files (announcementFeed, memberSync, scrimAutomation, etc.) are explicitly out of scope — deferred to a future phase.

</domain>

<decisions>
## Implementation Decisions

### Coverage targets
- **70%+ per-file** for all HTTP route groups: committee sub-routes (members, roles, trials, trials-signups, trials-conduct, trials-live, etc.), trials routes, and all 14 admin sub-routers
- **50%+** for discord-integration.js HTTP routes only
- discordBot/features/* (memberSync, announcementFeed, etc.) deferred — not in scope for this phase
- Per-file target, not group average — each individual file must reach its threshold

### Priority order for test waves
1. Highest-risk business logic first: `committee/members.js` (role handover, president assignment flow), `committee/trials-*.js` (trial state machine transitions)
2. Then: `routes/discord-integration.js`
3. Then: admin sub-routers (lower-risk CRUD, though still needs 70% per-file)

### Admin test restructure
- Create `server/tests/app/admin/` directory mirroring the Phase 11 split (same pattern as `server/tests/app/committee/`)
- One test file per sub-router: `admin-users.test.js`, `admin-universities.test.js`, `admin-backups.test.js`, `admin-teams.test.js`, etc.
- Migrate existing tests from `adminRoutes.test.js` into the relevant domain files, then delete `adminRoutes.test.js`
- Backup routes: `vi.mock` the backup utility so tests verify route logic (auth, validation, response shape) without triggering real file I/O

### Discord route mocking strategy
- `vi.mock` at the service boundary — mock the entire `services/discordBot` module in `discordRoutes.test.js`
- Do NOT mock the raw Discord.js client internals — service boundary is sufficient
- Consistent with Phase 7 decision and how express-rate-limit is mocked in authRoutes.test.js

### Test factory helpers
- `server/tests/helpers/factories.js` already exists with `createTrial`, `cleanupTrial`, `createSignup`, `createWelfareTicket`
- Phase 12 should extend it with helpers needed for new test scenarios (e.g., `createCommitteeRole`, `createTeamEntry` if not present)
- Do not rebuild from scratch

### Indexing strategy — scope
- **Full codebase audit**: grep all route files for JOIN patterns, identify unindexed FK join columns across the entire codebase (not just the 4 flagged files in CONCERNS.md)
- Document findings and rationale in `database/README.md` under a new "Indexing Strategy" section

### Indexing strategy — implementation
- Ship a single migration (next numbered after 144) with `CREATE INDEX CONCURRENTLY` for all identified missing indexes
- Use `IF NOT EXISTS` guard: `CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_name ON table(column)`
- Annotate the complex multi-table JOIN queries in the flagged files (stats.js, committee/roles.js, committee/teams.js, committee/tasks.js) with `-- EXPLAIN ANALYZE` comments documenting what indexes support the query

### Indexing documentation location
- Extend `database/README.md` — add an "Indexing Strategy" section (do not create a separate file)
- Section should cover: which columns are indexed and why, the naming convention used, and how to check query plans

### Claude's Discretion
- Exact index names and column combinations (derive from JOIN analysis)
- Which specific factories to add to factories.js based on what's actually missing when writing new tests
- Wave ordering within each priority tier
- Whether middleware/adminAuth.js (31% coverage) gets its own coverage push or is covered incidentally by route tests

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/tests/helpers/factories.js`: `createTrial`, `cleanupTrial`, `createSignup`, `createWelfareTicket` — extend with more helpers as needed
- `server/tests/helpers/app.js`: `createTestApp({ testSessionUserId })` — standard authed app setup for all new tests
- `server/tests/helpers/db.js`: `initTestDb()` — full schema reset + migrations + seed; wired via setup.js
- `server/tests/app/committee/` — 10 committee test files created in Phase 7; direct structural template for the admin sub-directory
- Existing `adminRoutes.test.js` — tests to migrate and then delete; starting point for admin sub-file content

### Established Patterns
- Auth test pattern: `request(ctx.app).get(route)` → expect 401; `createTestApp({ testSessionUserId })` → expect 200
- Cleanup: `afterAll` per describe block (not afterEach)
- Pool queries in `beforeAll` to look up seed user/uni IDs
- `fileParallelism: false` in vitest.config.js — tests run serially; test isolation depends on stable DB state
- `vi.mock` for external services (express-rate-limit in authRoutes.test.js; Discord service in discordRoutes.test.js)
- Test file glob: `include: ['./tests/**/*.test.js']` — recursive, picks up new subdirectories automatically

### Integration Points
- Phase 11 created `server/routes/admin/index.js` + 14 sub-routers — new test files go in `server/tests/app/admin/`
- `server/routes/discord-integration.js` imports from `server/services/discordBot/` — mock at that import boundary
- `server/routes/committee/members.js` and `roles.js` contain the president handover and role lifecycle logic — highest-risk coverage targets
- `database/migrations/` — next migration number is 145 (always verify with `ls database/migrations/*.sql | sort | tail -5` before numbering)

</code_context>

<specifics>
## Specific Ideas

- The `usercommitteerole JOIN committeerole` pattern appears 6+ times inline in `committee/roles.js` alone — this is the canonical example of the "repeated JOINs without index" concern and the primary motivation for the index migration
- Admin test file structure should exactly mirror `server/tests/app/committee/` — one file per sub-router, same naming convention (`admin-users.test.js` matches `admin/users.js`)

</specifics>

<deferred>
## Deferred Ideas

- discordBot/features/* service coverage (memberSync, announcementFeed, scrimAutomation, voicePresence, welfareCommands, committeeCommands, trialAutomation) — requires Discord.js client mocking infrastructure; own phase
- Full codebase error response sweep (all files, not just admin split) — from Phase 11 deferred list
- TypeScript strict errors in DiscordSettings.tsx, MembersPortal.tsx, gameAssets.ts — from Phase 11 deferred list
- Split scrims.js (1729 lines), committee/members.js (1466 lines), discord-integration.js (1447 lines) — from Phase 11 deferred list
- Rate limiting on auth/signup routes — from Phase 11 deferred list

</deferred>

---

*Phase: 12-test-coverage-increas-fix-repeated-sql-joins-without-indexing-strategy*
*Context gathered: 2026-04-17*
