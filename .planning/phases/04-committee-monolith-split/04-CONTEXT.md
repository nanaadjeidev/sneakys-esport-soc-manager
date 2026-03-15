# Phase 4: Committee Monolith Split - Context

**Gathered:** 2026-03-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Split the 7,215-line `server/routes/committee.js` into focused domain route files within a `server/routes/committee/` subdirectory. No changes to existing API contracts — all endpoints must respond identically after the split. No new user-facing features. The backend test suite (271 tests) must remain fully green.

Requirements: ARCH-01

</domain>

<decisions>
## Implementation Decisions

### File Structure
- New domain files live in `server/routes/committee/` subdirectory (matches ARCH-01 requirement)
- 8 domain files total (roadmap names 7; tasks warranted its own file):
  - `committee/teams.js` — team CRUD, players, captain, team-categories, discord-role per team
  - `committee/trials.js` — trial sessions, signups, lobby, rounds, scoring, observers, export
  - `committee/events.js` — events, banners, RSVPs, blast emails, reminders
  - `committee/welfare.js` — welfare tickets, notes, activity, Discord import
  - `committee/page.js` — page config, sections, achievements, events (page-scoped), articles, image upload
  - `committee/discord.js` — Discord settings within committee management (routes extracted from monolith)
  - `committee/roles.js` — role CRUD, permissions, Discord mappings, member management (all-members, members POST/DELETE, my-permissions, my-roles, handover), audit-log
  - `committee/tasks.js` — tasks, task comments

### Index File / Mounting
- `committee.js` is kept as a thin index file (`server/routes/committee.js` remains)
- The index file imports all 8 domain sub-routers and mounts them internally
- `app.js` keeps its single existing import: `import committeeRoutes from './routes/committee.js'`
- The index file includes a brief header comment listing each domain file and what it handles
- Index file uses no barrel re-exports — routing only

### mergeParams
- ALL 8 domain files use `express.Router({ mergeParams: true })`
- The `committee/index.js` (or the thin committee.js) also uses `mergeParams: true`
- This ensures `:uni_id` from the parent router is accessible in all domain handlers — consistent with existing `discord.js` pattern

### Shared Code / Schemas
- Each domain file defines its own Zod schemas at the top — co-located with the handlers that use them
- No shared `committee/shared.js` — consistent with Phase 2 decision (schemas live in the file that uses them)
- Multer upload config is duplicated into each domain file that needs it (events.js, page.js)

### Split Execution
- All 8 domain files created at once (single wave, not domain-by-domain)
- If a test breaks during extraction, fix it in the same step before moving on — no broken intermediate commits
- Full 271-test suite run after the complete split (not just committeeRoutes.test.js) — split touches app.js imports which could affect adjacent routes
- Add minimal smoke tests per new domain file (not full coverage — that is Phase 7's job)

### Naming Collision Resolution
- Existing `server/routes/discord.js` → renamed to `server/routes/discord-integration.js`
- `app.js` import updated accordingly — no API contract change, just a file rename
- New `committee/discord.js` takes the logical name for Discord settings within the committee namespace

### Auth Patterns
- All committee domain files use the same local auth pattern: `requirePermission`, `requirePresident`, `hasPermission`, `getUserPermissions` from `../middleware/permissions.js`
- Each file duplicates the pattern — no shared middleware utility — consistent with current approach

### Security Preservation
- Researcher must explicitly verify all 12+ `requirePresident()` / `is_president` occurrences are correctly carried over into the split files — Phase 1 security fix must not be lost
- Researcher must verify all multer `fileFilter` instances (events.js, page.js) preserve the SVG rejection from Phase 1 (SEC-02)
- Full test run after split includes `discordRoutes.test.js` to confirm the `discord-integration.js` rename didn't break anything

### 1,000-Line Constraint
- Roadmap success criterion: no single new route file exceeds 1,000 lines
- This constraint is FIRM — if any assignment pushes a file over 1,000 lines, split it further (Claude's discretion on how)
- Researcher should estimate line counts per domain before the planner creates tasks

### Claude's Discretion
- Exact line count estimates per domain file (researcher task)
- How to further split any file that exceeds 1,000 lines
- Whether the thin committee.js index exports a single merged router or mounts sub-routers with router.use()
- Order of sub-router mounting in the index file

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/routes/discord.js`: Uses `mergeParams: true` and a local `requireCommitteeMember` auth check — this is the model for all committee domain files
- `server/middleware/permissions.js`: `requirePermission`, `requirePresident`, `hasPermission`, `getUserPermissions` — all domain files will import from here
- `server/middleware/validate.js`: Reusable `validate(schema, target)` factory — already used throughout committee.js, all split files continue using it
- `server/utils/logger.js`, `server/utils/logContext.js`: All domain files will import logger and ctx directly
- `server/utils/auditLog.js`: `logCommitteeAction`, `sendDiscordAuditLog` etc. — imported by domains that perform auditable actions

### Established Patterns
- Schema placement: Zod schemas at top of each route file (Phase 2 decision) — split files follow same pattern
- Router pattern: `const router = express.Router({ mergeParams: true })` + `export default router`
- Middleware chain: `validate(params, 'params'), validate(body), requirePermission/requirePresident, async handler`
- 100 routes in committee.js — splitting into 8 files averages ~12 routes per file

### Integration Points
- `server/app.js:447`: `app.use('/api/committee', committeeRoutes)` — unchanged after split (index file handles internal routing)
- `server/app.js:450`: `app.use('/api/committee/:uni_id/discord', discordRoutes)` — update to import `discord-integration.js`
- `server/app.js:16`: `import committeeRoutes from './routes/committee.js'` — unchanged (thin index stays)
- `server/tests/app/committeeRoutes.test.js`: Existing 155-line test file — must remain green; new domain-specific smoke tests added alongside
- `server/tests/app/discordRoutes.test.js`: Must stay green after `discord.js` → `discord-integration.js` rename

</code_context>

<specifics>
## Specific Ideas

- The researcher should count line estimates per domain before planning — trials is likely the largest (25+ routes, complex handlers) and may approach or exceed 1,000 lines
- The committee/index.js should have a header comment like: "// Committee Management Routes — mounted sub-routers by domain: teams, trials, events, welfare, page, discord, roles, tasks"
- Discord-integration.js rename is purely mechanical — update the import in app.js, no handler changes

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 04-committee-monolith-split*
*Context gathered: 2026-03-15*
