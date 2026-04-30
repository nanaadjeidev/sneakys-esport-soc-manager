# Phase 11: Code Quality & Architecture Cleanup - Context

**Gathered:** 2026-04-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Structural cleanup of the three highest-impact tech debt items identified in the April 2026 codebase audit:
1. Split `server/routes/admin.js` (4382 lines) into domain sub-routers
2. Centralise scattered authorization middleware into `server/middleware/auth.js`
3. Standardise server error response shapes with a helper function

This phase makes NO behaviour changes — every API contract, response body, and auth rule stays identical. Other large files (scrims.js, members.js, discord-integration.js) are deferred.

</domain>

<decisions>
## Implementation Decisions

### File splitting — admin.js
- **Full split** of admin.js into domain sub-routers, wired through a thin `server/routes/admin/index.js`
- Split boundaries **mirror the existing section comment dividers** exactly (e.g. `// === USER MANAGEMENT ===`, `// === UNIVERSITY MANAGEMENT ===`) — no rationalisation of sections
- Same pattern as Phase 4 committee split: sub-routers with `express.Router()`, thin index wires them all, zero API contract changes
- Only admin.js is split this phase — scrims.js, members.js, discord-integration.js are deferred
- Add a **1000-line per-file rule** to AGENTS.md to prevent monoliths re-emerging

### Error response standardisation
- Canonical error shape: `{ error: string }` — already the majority pattern and what Zod validation returns
- `{ message: string }` stays for success confirmations (e.g. "Manager assignment removed") — these are not errors
- Create a small **`sendError(res, status, message)`** helper in `server/utils/errorResponse.js` (or similar) for all routes to call in catch blocks
- Document the convention in AGENTS.md
- Standardise only the **files being split** (admin.js sub-routes) — no full codebase sweep

### Auth middleware centralisation
- Move `requireCommitteeMember`, `requirePresidentRole`, `requirePresidentOrAdmin` (currently duplicated in `server/routes/discord-integration.js` and committee sub-routes) into **`server/middleware/auth.js`**
- **Move only — no behaviour change**: copy-paste as-is, update all import sites, verify with existing tests
- No audit logging of 403 failures — keep this a pure structural move with no observable behaviour difference

### Claude's Discretion
- Exact sub-router file names within `server/routes/admin/` (e.g. users.js, universities.js, games.js, backups.js) — derive from section headers in admin.js
- Whether to create a new `server/middleware/auth.js` or add to an existing middleware file, based on what currently exists in `server/middleware/`
- Exact location/name of the `sendError` utility

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/middleware/validate.js` — existing middleware from Phase 2; auth.js will sit alongside it
- Phase 4 committee split (`server/routes/committee/index.js` + sub-routers) — direct template for the admin split pattern
- `server/utils/auditLog.js` — exists but NOT to be called from middleware in this phase

### Established Patterns
- Sub-router pattern: `const router = express.Router(); module.exports = router;` — used consistently across all committee sub-routes
- Thin index pattern: `router.use('/users', require('./admin/users'));` — mirrors committee/index.js
- Import sites for auth middleware are in route files only — no circular dependency risk when moving to middleware/

### Integration Points
- `server/app.js` mounts `require('./routes/admin')` — the index.js path doesn't change
- Any file that currently defines or imports `requireCommitteeMember` / `requirePresidentRole` / `requirePresidentOrAdmin` needs an updated import after centralisation
- `sendError` utility imported in all admin sub-routes as they're created

</code_context>

<specifics>
## Specific Ideas

- The admin.js section comment headers are the authoritative split boundaries — no judgement calls needed on where one domain ends and another begins
- Phase 4's PLAN.md files are a useful reference for how to structure the wave breakdown (smoke tests first, then split, then wire)

</specifics>

<deferred>
## Deferred Ideas

- Split `scrims.js` (1729 lines) — future phase
- Split `server/routes/committee/members.js` (1466 lines) — future phase
- Split `server/routes/discord-integration.js` (1447 lines) — future phase
- Full codebase error response sweep (all files, not just admin split) — future phase
- Audit logging of 403 failures — future phase
- Rate limiting on auth/signup routes — future phase (noted in concerns audit)
- TypeScript strict errors in DiscordSettings.tsx, MembersPortal.tsx, gameAssets.ts — future phase

</deferred>

---

*Phase: 11-code-quality-and-architecture-cleanup*
*Context gathered: 2026-04-15*
