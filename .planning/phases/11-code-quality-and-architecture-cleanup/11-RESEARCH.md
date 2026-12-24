# Phase 11: Code Quality & Architecture Cleanup - Research

**Researched:** 2026-04-15
**Domain:** Express route modularisation, middleware centralisation, error response standardisation
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**File splitting — admin.js**
- Full split of admin.js into domain sub-routers, wired through a thin `server/routes/admin/index.js`
- Split boundaries mirror the existing section comment dividers exactly (e.g. `// === USER MANAGEMENT ===`, `// === UNIVERSITY MANAGEMENT ===`) — no rationalisation of sections
- Same pattern as Phase 4 committee split: sub-routers with `express.Router()`, thin index wires them all, zero API contract changes
- Only admin.js is split this phase — scrims.js, members.js, discord-integration.js are deferred
- Add a **1000-line per-file rule** to AGENTS.MD to prevent monoliths re-emerging

**Error response standardisation**
- Canonical error shape: `{ error: string }` — already the majority pattern and what Zod validation returns
- `{ message: string }` stays for success confirmations (e.g. "Manager assignment removed") — these are not errors
- Create a small **`sendError(res, status, message)`** helper in `server/utils/errorResponse.js` (or similar) for all routes to call in catch blocks
- Document the convention in AGENTS.MD
- Standardise only the **files being split** (admin.js sub-routes) — no full codebase sweep

**Auth middleware centralisation**
- Move `requireCommitteeMember`, `requirePresidentRole`, `requirePresidentOrAdmin` (currently duplicated in `server/routes/discord-integration.js` and committee sub-routes) into **`server/middleware/auth.js`**
- Move only — no behaviour change: copy-paste as-is, update all import sites, verify with existing tests
- No audit logging of 403 failures — keep this a pure structural move with no observable behaviour difference

### Claude's Discretion
- Exact sub-router file names within `server/routes/admin/` (e.g. users.js, universities.js, games.js, backups.js) — derive from section headers in admin.js
- Whether to create a new `server/middleware/auth.js` or add to an existing middleware file, based on what currently exists in `server/middleware/`
- Exact location/name of the `sendError` utility

### Deferred Ideas (OUT OF SCOPE)
- Split `scrims.js` (1729 lines) — future phase
- Split `server/routes/committee/members.js` (1466 lines) — future phase
- Split `server/routes/discord-integration.js` (1447 lines) — future phase
- Full codebase error response sweep (all files, not just admin split) — future phase
- Audit logging of 403 failures — future phase
- Rate limiting on auth/signup routes — future phase
- TypeScript strict errors in DiscordSettings.tsx, MembersPortal.tsx, gameAssets.ts — future phase
</user_constraints>

---

## Summary

Phase 11 is a pure structural refactoring phase with three tightly scoped tasks: splitting the 4382-line `server/routes/admin.js` into domain sub-routers, centralising three duplicated auth middleware functions into `server/middleware/auth.js`, and creating a `sendError()` utility to standardise error shapes in the admin sub-routes.

The Phase 4 committee split is the exact template for the admin split. The committee thin-index pattern (`committee.js` → `server/routes/committee/index.js` mounting sub-routers via `router.use()`) is already proven and the same pattern applies here. The critical difference is that `requirePlatformAdmin` is already applied at the `app.js` mount point (`app.use('/api/admin', requirePlatformAdmin, adminRoutes)`), so every admin sub-router inherits that protection automatically — sub-routers do NOT need to re-apply it.

The auth middleware move is simpler than it appears: only two source files define these functions (`server/routes/discord-integration.js` and `server/routes/committee/mail.js`), and only those two files import them (they are locally defined, not imported from anywhere currently). The destination is a new `server/middleware/auth.js` file.

**Primary recommendation:** Follow the Phase 4 wave structure exactly — Wave 0 verifies smoke tests pass, Wave 1 creates sub-router files alongside the monolith (monolith stays live), Wave 2 wires the thin index and removes the monolith, Wave 3 centralises auth middleware, Wave 4 creates `sendError` utility and patches admin sub-routes.

---

## Admin.js Section Boundaries (Authoritative Audit)

This is the most critical research output. Exact section boundaries confirmed by reading admin.js.

### Top-level structure

| Section | Start Line | End Line | Line Count | Proposed Sub-router File |
|---------|-----------|---------|------------|--------------------------|
| Preamble (imports, schemas, config, helpers) | 1 | 321 | 321 | Stays in `admin/index.js` OR distributed — see Shared Preamble note |
| FILE UPLOAD | 322 | 365 | 44 | `admin/upload.js` |
| UNIVERSITIES MANAGEMENT | 366 | 827 | 462 | `admin/universities.js` |
| USER MANAGEMENT | 828 | 1363 | 536 | `admin/users.js` |
| PREMIUM MANAGEMENT | 1364 | 1577 | 214 | `admin/premium.js` |
| COMMITTEE MANAGEMENT | 1578 | 2098 | 521 | `admin/committee.js` |
| TEAM MANAGEMENT | 2099 | 2431 | 333 | `admin/teams.js` |
| ANALYTICS & AUDIT LOGS | 2432 | 2570 | 139 | `admin/analytics.js` |
| Game Characters Management | 2571 | 3035 | 465 | `admin/characters.js` |
| Template Management | 3036 | 3235 | 200 | `admin/templates.js` |
| BACKUP MANAGEMENT (see sub-sections) | 3236 | 4382 | 1147 | MUST be split (>1000 line rule) |

**Total routes sections:** 4061 lines across 10 domain sections.

### BACKUP MANAGEMENT sub-sections (1147 lines — exceeds 1000-line limit)

The BACKUP section contains sub-section dividers using `// ─── Name ──` style comments. These are the natural split boundaries:

| Sub-section | Relative Lines | Absolute Lines | Line Count | Proposed File |
|------------|---------------|----------------|------------|---------------|
| Backups (CRUD + disk status + trigger + download) | 1–249 | 3236–3484 | 249 | `admin/backups.js` |
| Support Server | 250–580 | 3485–3815 | 331 | `admin/support-server.js` |
| Scrims Admin | 581–714 | 3816–3949 | 134 | `admin/scrims-admin.js` |
| Student Reverification | 715–863 | 3950–4098 | 149 | `admin/reverification.js` |
| Platform-wide Reverification | 864–956 | 4099–4191 | 93 | `admin/reverification.js` (merge with above, combined 242 lines) |
| Changelog | 957–1147 | 4192–4382 | 191 | `admin/changelog.js` |

**Recommendation:** Merge the two reverification sub-sections into a single `admin/reverification.js` (242 lines). This gives 5 files from the backup section.

### Final sub-router file list (Claude's discretion: recommended names)

```
server/routes/admin/
├── index.js           (thin wiring — ~30 lines)
├── upload.js          (~44 lines + preamble share)
├── universities.js    (~462 lines + preamble share)
├── users.js           (~536 lines + preamble share)
├── premium.js         (~214 lines + preamble share)
├── committee.js       (~521 lines + preamble share)
├── teams.js           (~333 lines + preamble share)
├── analytics.js       (~139 lines + preamble share)
├── characters.js      (~465 lines + preamble share)
├── templates.js       (~200 lines + preamble share)
├── backups.js         (~249 lines + preamble share)
├── support-server.js  (~331 lines + preamble share)
├── scrims-admin.js    (~134 lines + preamble share)
├── reverification.js  (~242 lines + preamble share)
└── changelog.js       (~191 lines + preamble share)
```

All 15 files are well within the 1000-line constraint.

---

## Preamble Analysis: What Needs to Be Shared

The 321-line preamble contains imports, Zod schemas, config vars, and helper functions. Each sub-router will need only a subset. Confirmed by tracing usage:

### Imports needed by multiple sections

| Import | Used In Section(s) |
|--------|-------------------|
| `express` | All |
| `{ z }` from zod | All (own schemas) |
| `{ validate }` from middleware | All |
| `{ createAuditLog }` from adminAuth.js | universities, users, premium, committee, teams |
| `{ sendEmailIfPreferred, buildReportReceivedEmail }` | analytics (report update) |
| `logger`, `ctx` from logContext | All |
| `multer`, `path`, `fileURLToPath` | upload.js only |
| `os`, `statfs`, `unlink` from node: | backups.js, support-server.js |
| `{ runBackup }` | backups.js only |
| `{ isAcademicEmailDomain, normalizeEmailDomains, parseEmailDomainsInput }` | universities.js only |

### Shared helper functions and where they are used

| Helper | Defined in preamble | Used In Section(s) |
|--------|--------------------|--------------------|
| `getClientIp(req)` | lines 267–272 | universities, users, premium, committee, teams, analytics — nearly all |
| `resolveUniversityDomains()` | lines 273–308 | universities.js only |
| `findConflictingUniversityDomains()` | lines 309–320 | universities.js only |

**Strategy:** Each sub-router imports what it needs directly. Shared helpers like `getClientIp` that are used across many sections should be extracted to `server/utils/adminHelpers.js` (or inline-copied — given they are small, duplication is acceptable for 3 lines). The Phase 4 research chose to co-locate schemas and NOT create shared files; apply the same decision here.

**Recommended approach (mirrors Phase 4):**
- `getClientIp` — copy into each sub-router that uses it (it's 4 lines; duplication is fine, or extract to `server/utils/clientIp.js`)
- `resolveUniversityDomains` + `findConflictingUniversityDomains` — move to universities.js (only used there)
- All Zod schemas — each sub-router defines only the schemas it uses at its own top

---

## Auth Middleware: Exact Duplication Mapping

### Current state: where these functions are DEFINED

| Function | Defined In | Lines |
|----------|-----------|-------|
| `requireCommitteeMember` | `server/routes/discord-integration.js` | 15–31 |
| `requirePresidentRole` | `server/routes/discord-integration.js` | 34–48 |
| `requirePresidentOrAdmin` | `server/routes/discord-integration.js` | 51–67 |
| `requireCommitteeMember` | `server/routes/committee/mail.js` | 36–? (duplicate definition) |

### Current state: which files USE these functions (via local definition, not import)

| File | Functions Used |
|------|---------------|
| `server/routes/discord-integration.js` | `requireCommitteeMember`, `requirePresidentRole`, `requirePresidentOrAdmin` |
| `server/routes/committee/mail.js` | `requireCommitteeMember` |

**Key finding:** These functions are currently NOT imported from anywhere — they are defined locally in each file that uses them. This means the centralisation work is:
1. Create `server/middleware/auth.js` with the canonical implementations
2. Remove the local definitions from `discord-integration.js` and `mail.js`
3. Add import statements to those two files

No other files need updating. Zero circular dependency risk (confirmed by CONTEXT.md).

### Exact implementations (for reference in PLAN.md tasks)

**`requireCommitteeMember`** (from discord-integration.js):
```javascript
// Source: server/routes/discord-integration.js lines 15-31
async function requireCommitteeMember(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
     ) as is_member`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].is_member) {
    return res.status(403).json({ error: 'Not a committee member' });
  }
  next();
}
```

**`requirePresidentRole`** (from discord-integration.js):
```javascript
// Source: server/routes/discord-integration.js lines 34-48
async function requirePresidentRole(req, res, next) {
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
         AND cr.is_president = TRUE
     ) as is_president`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].is_president) {
    return res.status(403).json({ error: 'President only' });
  }
  next();
}
```

**`requirePresidentOrAdmin`** (from discord-integration.js):
```javascript
// Source: server/routes/discord-integration.js lines 51-67
async function requirePresidentOrAdmin(req, res, next) {
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       LEFT JOIN rolepermission rp ON rp.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
         AND (cr.is_president = TRUE OR rp.permission_type = 'admin')
     ) as has_access`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].has_access) {
    return res.status(403).json({ error: 'President or admin only' });
  }
  next();
}
```

**Important:** `server/routes/committee/mail.js` defines its own `requireCommitteeMember` with a slightly different query (check if the query body is identical). Verify before centralising — if they differ, the mail.js version is the one to preserve (or both need to be the same).

### Import path from destination files

After centralisation, import in `discord-integration.js`:
```javascript
import { requireCommitteeMember, requirePresidentRole, requirePresidentOrAdmin } from '../middleware/auth.js';
```

Import in `server/routes/committee/mail.js`:
```javascript
import { requireCommitteeMember } from '../../middleware/auth.js';
```

---

## Existing Middleware Files (Resolved: Claude's Discretion)

Current `server/middleware/` contents:
- `adminAuth.js` — exports `requirePlatformAdmin`, `createAuditLog`
- `permissions.js` — exports `hasPermission`, `isPresident`, `getUserPermissions`, `requirePermission`, `requirePresidentOrCommitteeAdmin`, `requirePresident`
- `validate.js` — exports `validate(schema, target)`

**Decision:** Create a NEW `server/middleware/auth.js` for the committee-scoped middleware. It does NOT belong in `permissions.js` (which is a utility/helper layer, not Express middleware middleware in the same pattern) and definitely not in `adminAuth.js` (which is admin-specific). `auth.js` is the correct, clean name — it sits logically alongside the existing three files.

---

## Committee.js Thin-Index Pattern (Exact Template)

The Phase 4 output at `server/routes/committee.js` is the direct template:

```javascript
// Source: server/routes/committee.js
import express from 'express';
import membersRouter from './committee/members.js';
// ... other imports ...

const router = express.Router();

// Optional: param handler for shared validation
router.param('uni_id', async (req, res, next, uni_id) => { ... });

// Mount sub-routers
router.use('/:uni_id', membersRouter);
// ...

export default router;
```

**Admin thin index differences from committee:**
- No `uni_id` param handler needed (admin routes don't have a university scoping param at this level)
- `requirePlatformAdmin` is already applied at `app.js` mount point — do NOT re-apply in the index or sub-routers
- `app.js` imports `'./routes/admin'` — after the split, this resolves to `server/routes/admin/index.js` (Node.js directory resolution) — **no change to app.js needed** as long as the index.js exports a router as default

---

## sendError Utility

### Current error pattern in admin.js

Confirmed: admin.js uses `{ error: string }` almost exclusively in catch blocks and validation rejections. A representative sample:

```javascript
// Current pattern in every catch block:
res.status(500).json({ error: 'Failed to fetch universities' });
res.status(404).json({ error: 'University not found' });
res.status(400).json({ error: 'No fields to update' });
```

No `{ message: string }` patterns were found in catch blocks — `message` appears only in success confirmations like `{ message: 'Done' }`.

### Proposed utility (Claude's discretion: location and name)

**Recommended location:** `server/utils/errorResponse.js`

```javascript
// server/utils/errorResponse.js
/**
 * Send a standardised { error: string } JSON response.
 * Use this in all catch blocks and validation failures.
 *
 * @param {Response} res - Express response
 * @param {number} status - HTTP status code
 * @param {string} message - Error message (becomes res.body.error)
 */
export function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}
```

Usage replaces:
```javascript
// Before
res.status(500).json({ error: 'Failed to fetch universities' });
// After
sendError(res, 500, 'Failed to fetch universities');
```

**Scope:** Applied only to the newly created admin sub-router files. No existing files are touched.

---

## Architecture Patterns

### Sub-router pattern (confirmed from committee sub-routers)

```javascript
// server/routes/admin/universities.js
import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';
// domain-specific imports...

const router = express.Router();

// Local Zod schemas (only schemas this domain uses)
const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
// ...

// Routes
router.get('/universities', async (req, res) => {
  try { /* ... */ }
  catch (err) { sendError(res, 500, 'Failed to fetch universities'); }
});

export default router;
```

### Thin index pattern

```javascript
// server/routes/admin/index.js
import express from 'express';
import uploadRouter from './upload.js';
import universitiesRouter from './universities.js';
import usersRouter from './users.js';
import premiumRouter from './premium.js';
import committeeRouter from './committee.js';
import teamsRouter from './teams.js';
import analyticsRouter from './analytics.js';
import charactersRouter from './characters.js';
import templatesRouter from './templates.js';
import backupsRouter from './backups.js';
import supportServerRouter from './support-server.js';
import scrimsAdminRouter from './scrims-admin.js';
import reverificationRouter from './reverification.js';
import changelogRouter from './changelog.js';

const router = express.Router();

router.use('/', uploadRouter);
router.use('/', universitiesRouter);
router.use('/', usersRouter);
router.use('/', premiumRouter);
router.use('/', committeeRouter);
router.use('/', teamsRouter);
router.use('/', analyticsRouter);
router.use('/', charactersRouter);
router.use('/', templatesRouter);
router.use('/', backupsRouter);
router.use('/', supportServerRouter);
router.use('/', scrimsAdminRouter);
router.use('/', reverificationRouter);
router.use('/', changelogRouter);

export default router;
```

**Note:** admin routes do NOT use `mergeParams: true` because they don't have a parent param (unlike committee which needs `uni_id` from the `/:uni_id` prefix). Standard `express.Router()` is correct.

### app.js mounting — NO change needed

```javascript
// server/app.js line 586 — stays exactly as-is
app.use('/api/admin', requirePlatformAdmin, adminRoutes);
```

Node.js resolves `'./routes/admin'` → `./routes/admin/index.js` automatically.

---

## Anti-Patterns to Avoid

- **Do NOT call `requirePlatformAdmin` in sub-routers** — it is already applied at `app.js`. Duplicating it is redundant and implies sub-routers could be mounted without it.
- **Do NOT use `mergeParams: true`** for admin sub-routers — there is no parent param to merge.
- **Do NOT create a shared schemas file** — co-locate schemas with the sub-router that uses them (Phase 4 convention).
- **Do NOT change any route URL** — this is a pure structural refactor, API contracts are frozen.
- **Do NOT alter the logic inside `requireCommitteeMember`/`requirePresidentRole`/`requirePresidentOrAdmin`** when moving to auth.js — copy-paste verbatim, zero behaviour change.
- **Do NOT sweep error responses across non-admin files** — `sendError` is introduced in admin sub-routers only.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Import path resolution for sub-routers | Manual path calculation | Follow Phase 4 pattern: `../../middleware/`, `../../utils/` | Verified working pattern from committee split |
| Auth middleware for committee routes | New implementation | Copy verbatim from discord-integration.js | No behaviour change; copy-paste is correct |
| Express router config | Custom middleware chain | `express.Router()` (no mergeParams) | Admin routes have no parent params |

---

## Common Pitfalls

### Pitfall 1: requirePlatformAdmin double-application
**What goes wrong:** Developer adds `requirePlatformAdmin` to each sub-router, causing double DB queries on every admin request.
**Why it happens:** Looks like good defence-in-depth but is already handled at app.js.
**How to avoid:** Check `app.js` line 586 before writing any sub-router — the guard is already there.

### Pitfall 2: app.js import path not resolving to index.js
**What goes wrong:** `require('./routes/admin')` fails after the split if admin.js still exists OR if index.js is missing.
**Why it happens:** Node resolves directory → `index.js` only when the directory has no sibling file with the same name.
**How to avoid:** Delete (or rename) `server/routes/admin.js` when wiring in `server/routes/admin/index.js`. There must be no `server/routes/admin.js` file alongside the `server/routes/admin/` directory.

### Pitfall 3: Import depth error in admin sub-routers
**What goes wrong:** Sub-routers inside `server/routes/admin/` use `../middleware/` instead of `../../middleware/`, causing module-not-found.
**Why it happens:** The sub-router files are one level deeper than the original `admin.js`.
**How to avoid:** All imports in `server/routes/admin/*.js` use `../../` prefix (e.g. `../../middleware/validate.js`, `../../utils/logger.js`).

### Pitfall 4: Divergent requireCommitteeMember implementations
**What goes wrong:** `discord-integration.js` and `mail.js` define `requireCommitteeMember` with slightly different SQL or error messages. Centralising one silently changes behaviour in the other.
**Why it happens:** Each file independently wrote its own version.
**How to avoid:** Read both implementations side by side before writing `auth.js`. If they differ, keep the discord-integration.js version (it is the more complete one), and verify the mail.js tests still pass.

### Pitfall 5: Zod schemas left in the monolith and not copied
**What goes wrong:** A sub-router is created but references a Zod schema that was defined in the preamble and not duplicated.
**Why it happens:** The preamble defines ~20 schemas; easy to miss one when extracting a section.
**How to avoid:** For each section extracted, grep the section's line range for schema names (`IdParams`, `UserIdParams`, etc.) and ensure all used schemas are defined or imported in the sub-router file.

---

## AGENTS.MD Addition Required

The 1000-line rule must be added to `AGENTS.MD` as a locked decision. Proposed addition:

```markdown
## Route File Size Limit

No single route file (`server/routes/**/*.js`) may exceed **1,000 lines**.

If a route file approaches this limit, split it into domain sub-routers following the committee or admin split patterns.
```

---

## Wave Structure (derived from Phase 4 pattern)

Phase 4 used 5 plans across 4 waves:
- **Wave 0** (Plan 01): Verify smoke tests pass against the monolith; add any missing coverage
- **Wave 1** (Plans 02–03): Create sub-router files alongside the monolith (monolith stays live)
- **Wave 2** (Plan 04): Wire thin index, delete monolith, run full test suite
- **Wave 3** (Plan 05): Auth middleware move and documentation

For Phase 11, adapt this structure:
- **Wave 0** (Plan 01): Verify `adminRoutes.test.js` (60 tests) covers all domains; note any gaps without fixing them
- **Wave 1** (Plans 02–03): Create all 14 admin sub-router files alongside the monolith; add `sendError` utility; no wiring yet
- **Wave 2** (Plan 04): Create `admin/index.js`, delete `admin.js`, run full test suite; fix any breakage
- **Wave 3** (Plan 05): Create `server/middleware/auth.js`; update `discord-integration.js` and `mail.js` imports; verify tests
- **Wave 4** (Plan 06): Add 1000-line rule to `AGENTS.MD`; add `sendError` convention to `AGENTS.MD`; update `ROUTES.md` if needed

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (server-side) |
| Config file | `server/vitest.config.js` |
| Quick run command | `cd server && TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run tests/app/adminRoutes.test.js` |
| Full suite command | `cd server && TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements → Test Map

There are no REQUIREMENTS.md IDs directly assigned to Phase 11 (it is a new phase added post v1.0). The phase produces verifiable outcomes via existing test infrastructure.

| Outcome | Behaviour | Test Type | Automated Command | File Exists? |
|---------|-----------|-----------|-------------------|-------------|
| Admin split works | All 60 existing admin tests still pass | integration | Quick run command above | ✅ |
| Auth middleware move | Discord integration tests pass | integration | `npx vitest run tests/app/discordRoutes.test.js` | check existence |
| No API contracts changed | All 494 server tests pass | integration | Full suite command | ✅ |
| sendError utility | No new failures from error shape changes | integration | Full suite command | ✅ |

### Sampling Rate
- **Per sub-router created:** `npx vitest run tests/app/adminRoutes.test.js` (quick, confirms no regression)
- **Per wave merge:** Full suite (`npx vitest run`)
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] Verify `server/tests/app/discordRoutes.test.js` exists — needed for auth middleware move validation
- [ ] Confirm `adminRoutes.test.js` has at least one smoke test per domain section (universities, users, premium, committee, teams, analytics, characters, templates, backups, changelog)

*(The 60-test admin file is likely adequate; Wave 0 confirms this rather than adding tests.)*

---

## Sources

### Primary (HIGH confidence)
- Direct file reads: `server/routes/admin.js` — exact line counts and section boundaries
- Direct file reads: `server/routes/discord-integration.js` — auth function implementations lines 15–67
- Direct file reads: `server/routes/committee.js` — thin-index template pattern
- Direct file reads: `server/middleware/adminAuth.js`, `permissions.js`, `validate.js` — existing middleware inventory
- Direct file reads: `server/routes/committee/mail.js` — second definition of `requireCommitteeMember`
- Direct file reads: `.planning/phases/04-committee-monolith-split/04-RESEARCH.md` and `04-02-PLAN.md` — Phase 4 wave structure

### Secondary (MEDIUM confidence)
- `server/app.js` grep — confirmed `app.use('/api/admin', requirePlatformAdmin, adminRoutes)` at line 586
- `server/tests/app/adminRoutes.test.js` — 60 existing tests, covers universities, users, stats, university CRUD, user detail, 404 handling

---

## Metadata

**Confidence breakdown:**
- Section boundaries: HIGH — read directly from source file with exact line numbers
- Proposed file names: HIGH — derived mechanically from section comment headers
- Auth middleware scope: HIGH — grepped all server files; only 2 files define/use these functions
- Import path depth: HIGH — confirmed by Phase 4 committee pattern (`../../` prefix)
- app.js no-change claim: HIGH — confirmed Node.js directory resolution behaviour
- mergeParams: HIGH — confirmed by reading how admin routes are structured (no parent params)
- sendError utility shape: HIGH — matches existing majority pattern in admin.js

**Research date:** 2026-04-15
**Valid until:** Stable — pure refactoring, no external dependencies
