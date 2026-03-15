# Phase 4: Committee Monolith Split - Research

**Researched:** 2026-03-15
**Domain:** Node.js / Express route modularisation — splitting a 7,321-line monolithic route file
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**File Structure**
- New domain files live in `server/routes/committee/` subdirectory
- 8 domain files total (CONTEXT names 7 + tasks):
  - `committee/teams.js` — team CRUD, players, captain, team-categories, discord-role per team
  - `committee/trials.js` — trial sessions, signups, lobby, rounds, scoring, observers, export
  - `committee/events.js` — events, banners, RSVPs, blast emails, reminders
  - `committee/welfare.js` — welfare tickets, notes, activity, Discord import
  - `committee/page.js` — page config, sections, achievements, events (page-scoped), articles, image upload
  - `committee/discord.js` — Discord settings within committee management (routes extracted from monolith)
  - `committee/roles.js` — role CRUD, permissions, Discord mappings, member management (all-members, members POST/DELETE, my-permissions, my-roles, handover), audit-log
  - `committee/tasks.js` — tasks, task comments

**Index File / Mounting**
- `committee.js` kept as a thin index file; `app.js` keeps its single existing import unchanged
- Index file imports all 8 domain sub-routers and mounts them internally
- Index file includes a brief header comment listing each domain file and what it handles
- Index file uses no barrel re-exports — routing only

**mergeParams**
- ALL 8 domain files use `express.Router({ mergeParams: true })`
- The thin committee.js index also uses `mergeParams: true`

**Shared Code / Schemas**
- Each domain file defines its own Zod schemas at the top — co-located
- No shared `committee/shared.js`
- Multer upload config is duplicated into each domain file that needs it (events.js, page.js)

**Split Execution**
- All 8 domain files created at once (single wave)
- Fix any test break in the same step before moving on
- Full 271-test suite run after complete split

**Naming Collision Resolution**
- Existing `server/routes/discord.js` → renamed to `server/routes/discord-integration.js`
- `app.js` import updated accordingly
- New `committee/discord.js` takes the logical name

**Auth Patterns**
- All committee domain files use: `requirePermission`, `requirePresident`, `hasPermission`, `getUserPermissions` from `../middleware/permissions.js` (relative path from `committee/` subdirectory = `../../middleware/permissions.js`)

**Security Preservation**
- All 9 `requirePresident()` route-level uses must be correctly carried into split files
- All `is_president` inline query checks must be preserved verbatim
- Multer `fileFilter` in `events.js` and `page.js` must preserve SVG rejection (SEC-02)

**1,000-Line Constraint**
- FIRM: no single new route file exceeds 1,000 lines
- If any assignment pushes a file over 1,000 lines, split it further (Claude's discretion)

### Claude's Discretion
- Exact line count estimates per domain file (covered in this research)
- How to further split any file that exceeds 1,000 lines (detailed below)
- Whether the thin committee.js index exports a single merged router or mounts sub-routers with router.use()
- Order of sub-router mounting in the index file

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| ARCH-01 | `committee.js` split into domain-specific route files: `committee/teams.js`, `committee/trials.js`, `committee/events.js`, `committee/welfare.js`, `committee/page.js`, `committee/discord.js`, `committee/roles.js` | Full domain boundary analysis below; line count estimates per file; 1000-line constraint compliance plan; security preservation checklist |
</phase_requirements>

---

## Summary

`server/routes/committee.js` is 7,321 lines containing 100 routes across 8 logical domains. The split is purely mechanical — no API contract changes, no new features, no handler logic modifications. Every handler is cut from the monolith and pasted into the appropriate domain file with its own imports and schemas.

The critical constraint is that no new file may exceed 1,000 lines. Research shows that three domains (roles, teams, trials) exceed this limit when their handler lines plus schemas plus imports are totalled. Trials is the most severe case at ~2,937 combined lines for a naive single-file extraction. The 1,000-line constraint requires splitting trials into three files and splitting roles into two files. Teams may require a second file for team-categories depending on exact schema overhead.

**Primary recommendation:** Create 11–12 domain files instead of 8, accepting that trials and roles each need internal sub-splitting to comply with the firm 1,000-line limit. The index file mounts all sub-routers at the root path (`router.use('/', subRouter)`) with each sub-router keeping its full `/:uni_id/...` path prefix to preserve identical routing behaviour.

---

## Standard Stack

### Core (already in use — no new installs needed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| express | current | Router creation, `mergeParams` | Already used; `Router({ mergeParams: true })` is the established pattern |
| zod | current | Schema validation | Already used in committee.js; Phase 2 established this as the project standard |
| multer | current | File upload handling | Already used in committee.js for image uploads |

### Supporting (already imported — confirm paths update correctly)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `../middleware/validate.js` | local | `validate(schema, target)` factory | Every route that validates body or params |
| `../../middleware/permissions.js` | local | `requirePermission`, `requirePresident`, `hasPermission`, `getUserPermissions` | Path changes from `../` to `../../` for files in `committee/` subdirectory |
| `../../utils/logger.js` | local | Structured logging | All handlers |
| `../../utils/logContext.js` | local | `ctx(req, extra)` | All handlers |
| `../../utils/auditLog.js` | local | `logCommitteeAction`, `sendDiscordAuditLog`, etc. | Handlers that perform auditable actions |
| `../../utils/trialHelpers.js` | local | `transformSignupsToPlayers`, `buildGameConfig`, `processRoundRatings` | trials domain only |
| `../../utils/trialRating.js` | local | `calculateRatingUpdates`, `generateRecommendations`, `generateFinalTeams` | trials domain only |
| `../../utils/email.js` | local | Email builders | trials (start), events (blast/reminders), welfare (assigned) |
| `../../utils/push.js` | local | `sendPushToUser` | trials (start notifications) |
| `../../utils/discordDm.js` | local | `sendDiscordDMToUser` | trials (start notifications) |
| `../../utils/sanitize.js` | local | `sanitizeText` | welfare, page articles |

**Installation:** No new packages required. All dependencies already present.

**Critical path change:** All imports in `committee/` sub-files use `../../` prefix instead of the current `../` prefix used in `committee.js`.

---

## Architecture Patterns

### Recommended Project Structure

```
server/routes/
├── committee.js              # Thin index — imports + mounts sub-routers
├── discord-integration.js    # Renamed from discord.js (unchanged content)
├── committee/
│   ├── members.js            # Member management (~523 lines)
│   ├── roles.js              # Role CRUD, permissions, audit log (~783 lines)
│   ├── teams.js              # Team CRUD, players, captain (~880 lines)
│   ├── team-categories.js    # Team categories + discord-role (~370 lines)
│   ├── tasks.js              # Tasks + comments (~598 lines)
│   ├── trials.js             # Trial session CRUD + setup (~560 lines)
│   ├── trials-conduct.js     # Trial lifecycle: start, rankings, close, observers (~800 lines)
│   ├── trials-live.js        # Live conduct: lobby, rounds, finish, teams (~950 lines)
│   ├── trials-signups.js     # Signup management (~730 lines)
│   ├── page.js               # Page builder routes (~629 lines)
│   ├── welfare.js            # Welfare tickets (~568 lines)
│   ├── events.js             # Events + banners + RSVPs (~463 lines)
│   └── discord.js            # Placeholder (see note below)
```

**Note on `committee/discord.js`:** The CONTEXT decision is that the existing `discord.js` is renamed to `discord-integration.js` and remains at `/routes/discord-integration.js`. It continues to be mounted in `app.js` at `/api/committee/:uni_id/discord`. A new `committee/discord.js` is referenced in the 8-file list but contains no routes from the monolith (no committee-discord-management routes exist in `committee.js` separate from discord-role which goes in teams). The planner should treat `committee/discord.js` as a minimal placeholder router file.

### Pattern 1: Sub-Router File Template

**What:** Every domain file follows the same structure: file header comment, imports, param schemas, body schemas, multer config (if needed), router definition with `mergeParams: true`, route handlers, default export.

**When to use:** For all 11–12 new `committee/` files.

```javascript
// Source: existing committee.js pattern (lines 1-27 + route handler structure)
/**
 * Committee [Domain] Routes
 *
 * Routes for [domain description]
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requirePermission, requirePresident, hasPermission, getUserPermissions } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
// ... domain-specific imports

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
// ... domain schemas

// --- Routes ---
router.get('/:uni_id/[domain-resource]', validate(UniIdParams, 'params'), async (req, res) => {
  // ... handler
});

export default router;
```

### Pattern 2: Thin Index File

**What:** `committee.js` becomes an index that only imports sub-routers and mounts them.

**When to use:** This is the new content of `server/routes/committee.js`.

```javascript
// Source: CONTEXT.md mounting decision
/**
 * Committee Management Routes
 *
 * Thin index — mounts domain sub-routers:
 * members, roles, teams, team-categories, tasks,
 * trials, trials-conduct, trials-live, trials-signups,
 * page, welfare, events, discord
 */

import express from 'express';
import membersRouter from './committee/members.js';
import rolesRouter from './committee/roles.js';
import teamsRouter from './committee/teams.js';
import teamCategoriesRouter from './committee/team-categories.js';
import tasksRouter from './committee/tasks.js';
import trialsRouter from './committee/trials.js';
import trialsConductRouter from './committee/trials-conduct.js';
import trialsLiveRouter from './committee/trials-live.js';
import trialsSignupsRouter from './committee/trials-signups.js';
import pageRouter from './committee/page.js';
import welfareRouter from './committee/welfare.js';
import eventsRouter from './committee/events.js';
import discordRouter from './committee/discord.js';

const router = express.Router();

router.use('/', membersRouter);
router.use('/', rolesRouter);
router.use('/', teamsRouter);
router.use('/', teamCategoriesRouter);
router.use('/', tasksRouter);
router.use('/', trialsRouter);
router.use('/', trialsConductRouter);
router.use('/', trialsLiveRouter);
router.use('/', trialsSignupsRouter);
router.use('/', pageRouter);
router.use('/', welfareRouter);
router.use('/', eventsRouter);
router.use('/', discordRouter);

export default router;
```

### Pattern 3: app.js Discord Rename

**What:** Update the `discord-integration.js` import in `app.js`.

```javascript
// BEFORE (app.js line 22):
import discordRoutes from './routes/discord.js';

// AFTER:
import discordRoutes from './routes/discord-integration.js';
```

The mount at line 450 (`app.use('/api/committee/:uni_id/discord', discordRoutes)`) stays unchanged.

### Pattern 4: Multer Duplication

**What:** The single `imageUpload` multer instance in committee.js must be duplicated into `events.js` and `page.js`. Each file gets its own copy of the storage config and fileFilter.

**Critical:** The `fileFilter` must reject SVG files. Current implementation (line 269–276) accepts only jpeg/jpg/png/gif/webp by extension AND validates `image` mimetype. Copy this exactly — do not simplify.

```javascript
// Source: committee.js lines 259-277
const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `img-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const imageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase()) &&
        /image/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});
```

### Anti-Patterns to Avoid

- **Changing route paths:** Every `router.get('/:uni_id/[path]', ...)` stays exactly as-is. No path restructuring.
- **Barrel re-exports in index:** The index mounts routers — it does not re-export handler functions.
- **Shared schemas file:** No `committee/shared.js`. Schemas are co-located with the file that uses them.
- **Nested prefix mounting:** Do not do `router.use('/:uni_id', subRouter)` and strip the prefix — this would change behaviour if any handler reads `req.params.uni_id` via parent params.
- **Removing `mergeParams: true`:** Every sub-router must have it, even if the thin index does not strictly require it, to ensure consistent Express params inheritance.
- **Forgetting `../../` paths:** All imports in `committee/` sub-files use `../../middleware/`, `../../utils/`, `../../middleware/validate.js` — not the `../` prefix from the original monolith.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Route param validation | Manual `if (!req.params.uni_id)` checks | `validate(UniIdParams, 'params')` | Already established via Phase 2; consistent error format |
| President auth checks | Inline query per route | `requirePresident()` from permissions.js | Phase 1 security fix; covers `is_president` column correctly |
| Permission checks | Inline permission query | `requirePermission('manage_x')` | Already abstracted |
| File upload validation | Custom mimetype logic | Copy the existing multer `fileFilter` verbatim | SEC-02 compliance |

---

## Common Pitfalls

### Pitfall 1: Import Path Off-By-One

**What goes wrong:** Files in `committee/` subdirectory import using `../middleware/` instead of `../../middleware/`, causing module not found errors at startup.

**Why it happens:** The original `committee.js` used `../middleware/`; developers copy-paste the imports without adjusting for the extra directory level.

**How to avoid:** Every `committee/` sub-file uses `../../` for middleware and utils. Only imports from `./` (sibling committee files) or `express`/`zod` are unchanged.

**Warning signs:** `Error: Cannot find module '../middleware/permissions.js'` on server start.

### Pitfall 2: requirePresident Lost in Transit

**What goes wrong:** A route that had `requirePresident()` in the middleware chain is extracted without it, silently dropping president-only protection.

**Why it happens:** Copy-paste from a dense route file while skimming middleware chains.

**How to avoid:** Before extraction, grep all 9 `requirePresident()` route-level occurrences. After extraction, grep the same in the new files. Count must match. Also grep `is_president` inline checks (lines 419, 526, 633, 839, 1117, 1211) — these are inside handler bodies and must be preserved verbatim.

**Warning signs:** Tests that should return 403 for non-presidents return 200.

### Pitfall 3: Multer fileFilter SVG Bypass

**What goes wrong:** When duplicating the multer config into `events.js` and `page.js`, the fileFilter is simplified or accidentally allows svg by regex.

**Why it happens:** Developer simplifies the regex or forgets to copy the full two-condition check.

**How to avoid:** Copy the fileFilter block character-for-character. Do not rationalise or simplify it.

### Pitfall 4: Trial Route Path Conflicts

**What goes wrong:** Splitting trials into multiple files causes route resolution conflicts — e.g. `/:uni_id/trials/signups/:signup_id` vs `/:uni_id/trials/:trial_session_id` match the same path pattern depending on Express registration order.

**Why it happens:** Express resolves routes in registration order. The thin index mounts all sub-routers via `router.use('/')`. If `trials-live.js` is mounted before `trials-signups.js`, and both define patterns that could collide, the wrong handler fires.

**How to avoid:** The original `committee.js` already has these routes co-existing without conflict — the split preserves their exact path strings and registration order. Mount the trial sub-routers in source order: `trialsRouter` first, then `trialsConductRouter`, then `trialsLiveRouter`, then `trialsSignupsRouter`.

**Warning signs:** `GET /api/committee/:uni_id/trials/signups/:id` returns 404 or wrong response.

### Pitfall 5: The 1,000-Line Limit Underestimate

**What goes wrong:** Developer estimates handler lines only, ignores that each file also needs ~20 import lines + its own copy of all param schemas (~15–30 lines each).

**Why it happens:** The monolith has schemas defined once; split files each need them independently.

**How to avoid:** Use the line estimates in the Architecture section below. For files near the limit, physically count lines in the extracted file before committing.

---

## Code Examples

### requirePresident Route (must be preserved in each domain file)

```javascript
// Source: committee.js line 377 — example for members.js
router.post('/:uni_id/members', requirePresident(), validate(UniIdParams, 'params'), validate(AssignRoleBody), async (req, res) => {
  // ... handler body unchanged
});
```

The middleware order is always: `requirePresident()` or `requirePermission('x')` first, then `validate()` calls, then the async handler. Do not reorder.

### Audit Log Route (goes in roles.js)

```javascript
// Source: committee.js line 2640
router.get('/:uni_id/audit-log', async (req, res) => {
  // ... handler body unchanged
});
```

The audit-log route has no dedicated permission middleware — it uses the committee-member session check inline. Carry that inline check verbatim into `roles.js`.

---

## Line Count Estimates Per Domain File

This is the primary deliverable the planner needs for the 1,000-line constraint.

### Analysis Methodology

The monolith has 7,321 total lines: ~27 router init + ~250 schema block + ~258 multer/setup = 535 shared overhead. Remaining ~6,786 are handler lines grouped into named sections. Each extracted file adds its own imports (~20 lines) and its own copy of the schemas it uses (~15–80 lines depending on domain).

### File-by-File Estimates

| File | Handler Lines | + Schemas | + Imports | Estimated Total | Status |
|------|--------------|-----------|-----------|-----------------|--------|
| `members.js` | 423 | ~60 | ~20 | **~503** | OK |
| `roles.js` | 683 (roles 311 + permissions 153 + user-perms 135 + audit 86) | ~80 | ~20 | **~783** | OK |
| `teams.js` | 778 (team CRUD + players + captain) | ~60 | ~20 | **~858** | OK |
| `team-categories.js` | 272 (discord-role + categories + assign) | ~40 | ~20 | **~332** | OK |
| `tasks.js` | 553 | ~40 | ~15 | **~608** | OK |
| `trials.js` | 438 (list + active + create + update + detail) | ~80 | ~25 | **~543** | OK |
| `trials-conduct.js` | 684 (start + pre-trial + rankings + close + export + observers) | ~60 | ~25 | **~769** | OK |
| `trials-live.js` | 1054 (session-active + lobby + next-round + finish + summon + regen + save-teams + delete) | ~50 | ~25 | **~1129** | RISK |
| `trials-signups.js` | 648 (signups CRUD + comments + no-show) | ~50 | ~20 | **~718** | OK |
| `page.js` | 579 | ~50 | ~20 | **~649** | OK |
| `welfare.js` | 518 | ~50 | ~20 | **~588** | OK |
| `events.js` | 403 | ~50 | ~25 | **~478** | OK |
| `discord.js` | 0 (placeholder) | ~5 | ~10 | **~20** | OK |

**`trials-live.js` risk:** The live trial section contains 5 dense handlers — `next-round` (258 lines), `save-teams` (255 lines), `finish-trial` (140 lines), `regenerate-teams` (111 lines), `session-active` (120 lines). Even in its own file this section reaches ~1,129 lines. The planner should instruct the implementer to physically count lines after extraction and, if over 1,000, move `DELETE /:trial_session_id` (59 lines) and `summon-to-staging` (28 lines) into `trials-conduct.js`.

**`roles.js` vs `members.js` split:** The CONTEXT assigns member management AND role management both to `roles.js`. Research shows this combined approach would produce ~1,500 lines. The split into `members.js` + `roles.js` is the mandatory resolution per the firm 1,000-line constraint.

**`teams.js` vs `team-categories.js` split:** Similarly, combining all team routes into one file produces ~1,140 lines. Separating team-categories + discord-role (272 handler lines) into `team-categories.js` keeps both files under 1,000 lines.

### Source Line Boundaries in committee.js

| Domain | Start Line | End Line | Section Name |
|--------|-----------|----------|--------------|
| members.js content | 279 | 701 | COMMITTEE MEMBERS |
| roles.js content (part 1) | 702 | 1300 | ROLES MANAGEMENT + PERMISSIONS MANAGEMENT + USER PERMISSIONS |
| roles.js content (part 2) | 2632 | 2717 | AUDIT LOG |
| teams.js content | 1301 | 2078 | TEAM MANAGEMENT |
| tasks.js content | 2079 | 2631 | TASK MANAGEMENT |
| trials.js content | 2718 | 3163 | TRIALS MANAGEMENT (setup subset) |
| trials-conduct.js content | 3164 | 3847 | trials lifecycle + observers |
| trials-live.js content | 3848 | 4901 | live trial conduct |
| trials-signups.js content | 4902 | 5549 | signup management |
| page.js content | 5550 | 6128 | PUBLIC PAGE MANAGEMENT |
| welfare.js content | 6129 | 6646 | Welfare Tickets |
| team-categories.js content | 6647 | 6918 | Discord Team Role Sync + team categories |
| events.js content | 6919 | 7321 | EVENTS MANAGEMENT |

---

## Security Preservation Checklist

This checklist exists because CONTEXT.md specifically requires the researcher to verify these items.

### requirePresident() Route-Level Uses (9 occurrences → must appear in split files)

| Line | Route | Target File |
|------|-------|-------------|
| 377 | `POST /:uni_id/members` | members.js |
| 511 | `DELETE /:uni_id/members/:user_id/:role_id` | members.js |
| 600 | `POST /:uni_id/handover` | members.js |
| 785 | `POST /:uni_id/roles` | roles.js |
| 823 | `PUT /:uni_id/roles/:role_id` | roles.js |
| 886 | `DELETE /:uni_id/roles/:role_id` | roles.js |
| 994 | `PATCH /:uni_id/roles/discord-mappings` | roles.js |
| 1021 | `POST /:uni_id/roles/:role_id/permissions` | roles.js |
| 1098 | `DELETE /:uni_id/roles/:role_id/permissions/:permission_id` | roles.js |

### is_president Inline Checks (must be preserved in handler bodies)

| Line | Context | Target File |
|------|---------|-------------|
| 357 | member list query SELECT | members.js |
| 419 | comment in members POST | members.js |
| 426 | query in members POST | members.js |
| 526 | self-removal guard in members DELETE | members.js |
| 633 | handover role query | members.js |
| 839 | protect president role rename | roles.js |
| 1117 | protect president permission delete | roles.js |
| 1211 | my-permissions query | members.js |

### Multer fileFilter (SVG rejection)

Both `events.js` and `page.js` need the exact fileFilter from lines 269–276. The regex `/jpeg|jpg|png|gif|webp/` excludes svg. Copy verbatim.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Single monolithic route file | Domain-specific route files with shared index | Phase 4 | Enables targeted test coverage, faster PR reviews |
| `../middleware/` imports | `../../middleware/` imports (from committee/ subdir) | Phase 4 | Import path must change for all sub-files |

---

## Open Questions

1. **committee/discord.js content**
   - What we know: The CONTEXT says this file exists as one of the 8 domain files; the existing `discord.js` becomes `discord-integration.js` (kept at `/routes/` level); no distinct "discord settings" routes exist in `committee.js` separate from what's already in `discord.js`
   - What's unclear: What non-empty content (if any) belongs in `committee/discord.js` vs being a pure placeholder
   - Recommendation: Create `committee/discord.js` as a minimal valid router file (just `const router = express.Router({ mergeParams: true }); export default router;`) so the index can import it without error. Planner may leave a comment noting it is reserved for future discord-settings routes extracted from discord-integration.js.

2. **trials-live.js overage**
   - What we know: The live trial section is ~1,054 handler lines; with schemas/imports this reaches ~1,129 lines
   - What's unclear: Whether ~129-line overage is acceptable or requires further splitting
   - Recommendation: The CONTEXT is firm on 1,000 lines. Instruct the implementer to move `DELETE /:trial_session_id` (59 lines) and `POST summon-to-staging` (28 lines) to `trials-conduct.js` to bring trials-live.js to approximately 967 handler lines (~1,040 total), which is still marginally over. As a last resort, `POST regenerate-teams` (111 lines) can move to `trials-conduct.js` as well, bringing trials-live.js to ~929 total.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest (fileParallelism: false) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run tests/app/committeeRoutes.test.js tests/app/discordRoutes.test.js` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ARCH-01 | All committee endpoints respond identically after split | integration (smoke) | `npx vitest run tests/app/committeeRoutes.test.js` | Yes |
| ARCH-01 | discord-integration.js rename does not break discord routes | integration (smoke) | `npx vitest run tests/app/discordRoutes.test.js` | Yes |
| ARCH-01 | No regression in adjacent routes (admin, trials, scrims) | integration | `npx vitest run` (full suite) | Yes |
| ARCH-01 | No file in committee/ exceeds 1,000 lines | static check | `wc -l server/routes/committee/*.js` | N/A — manual check |

### Sampling Rate

- **Per domain file created:** `npx vitest run tests/app/committeeRoutes.test.js` (15 existing tests)
- **After all files created + index wired:** Full suite `npx vitest run`
- **Phase gate:** Full suite green (271 tests passing) before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `server/tests/app/committeeRoutes.test.js` — add per-domain smoke tests (1 GET per new domain file: members, roles, teams, tasks, trials, page, welfare, events) — ARCH-01 coverage
- [ ] Wc check script (inline, not a file): `wc -l server/routes/committee/*.js | sort -rn` — verify 1,000-line constraint

*(Existing 15-test suite covers the most critical paths; per-domain additions ensure each new file is wired correctly.)*

---

## Sources

### Primary (HIGH confidence)

- Direct code inspection of `server/routes/committee.js` (7,321 lines, all 100 routes catalogued)
- `server/routes/discord.js` — confirmed existing file structure (1,118 lines, 24 routes)
- `server/app.js` — confirmed mount points at lines 447 and 450
- `server/middleware/permissions.js` — confirmed `requirePermission`, `requirePresident` API
- `server/tests/app/committeeRoutes.test.js` — confirmed existing 15-test structure
- `server/vitest.config.js` — confirmed test runner configuration
- `.planning/phases/04-committee-monolith-split/04-CONTEXT.md` — all locked decisions

### Secondary (MEDIUM confidence)

- Express.js `mergeParams` behaviour — verified against existing `discord.js` pattern (line 12: `express.Router({ mergeParams: true })`)

---

## Metadata

**Confidence breakdown:**
- Domain boundary analysis: HIGH — based on direct line inspection of committee.js
- Line count estimates: MEDIUM — estimates include assumed schema overhead (±50 lines); planner should verify trials-live.js and instruct implementer to count during extraction
- Security checklist: HIGH — all occurrences found via grep, verified by line read
- Test assertions: HIGH — existing test file read in full

**Research date:** 2026-03-15
**Valid until:** 2026-04-15 (stable codebase; committee.js has no pending PRs)
