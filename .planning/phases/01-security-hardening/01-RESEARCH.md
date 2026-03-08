# Phase 1: Security Hardening - Research

**Researched:** 2026-03-08
**Domain:** Node.js/Express security hardening, PostgreSQL schema migration, Winston logging
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **SEC-01**: Throw a startup error if SESSION_SECRET is not set when NODE_ENV=production. Remove the hardcoded 'your-secret-key-change-this' fallback entirely.
- **SEC-02**: Remove 'svg' from the allowed extensions regex in committee.js multer fileFilter. No other changes needed — mimetype check already in place.
- **SEC-03**: Add `is_president` boolean column to `committeerole` table via migration. Migration auto-sets is_president=TRUE for any role where LOWER(role_name) = 'president'. Only platform admin endpoints can set/change the is_president flag. String comparison (LOWER(cr.role_name) = 'president') removed from ALL 12+ locations — clean break, no fallback. Platform admins continue to bypass the president check.
- **SEC-04**: Throw a startup error if CORS_ORIGINS is not set when NODE_ENV=production.
- **SEC-05**: Replace the in-memory Map (signupRateLimit) in trials.js with express-rate-limit. Use the same pattern already established in the rest of the app.
- **SEC-06**: Use `sanitize-html` npm package (server-side). Strip ALL HTML tags from: user bio, team description, welfare ticket content, articles, announcements, university page section content. No safe-subset allowlist — strip everything. Forward-only: sanitize on write; no retroactive migration.
- **OBS-01**: Replace all console.log/console.error in server/index.js and server/services/discordBot/index.js with logger.info/logger.error/logger.warn. Winston logger already exists at server/utils/logger.js.
- console.warn in committee.js Discord degradation paths is intentional — leave as-is.

### Claude's Discretion
- Exact startup error messages for SESSION_SECRET and CORS_ORIGINS guards
- Whether to consolidate both startup checks into a single validation function
- express-rate-limit window/max values for trial signup endpoint
- Exact route handler locations to insert sanitize-html calls

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| SEC-01 | Session secret startup guard — throw error if SESSION_SECRET is unset in production; remove insecure hardcoded fallback | app.js line 349 is the exact location; NODE_ENV check pattern already used elsewhere in app.js |
| SEC-02 | SVG removed from allowed upload extensions; existing upload validator updated to reject .svg files | committee.js lines 38-44 contain the multer fileFilter with the `/jpeg|jpg|png|gif|webp|svg/` regex |
| SEC-03 | President privilege check migrated from string comparison to dedicated `is_president` boolean column on `committeerole` table | 12+ LOWER(cr.role_name)='president' occurrences mapped; permissions.js, committee.js, discord.js, admin.js all affected; migration next number is 081 |
| SEC-04 | CORS startup guard — throw error if CORS_ORIGINS is unset in production environment | app.js lines 307-310 is the exact location for guard |
| SEC-05 | In-memory trial signup rate limiting replaced with express-rate-limit consistent with rest of app | trials.js lines 16-56 contains the Map-based signupRateLimit; express-rate-limit 8.2.1 already installed with the app's global/auth limiter pattern to follow |
| SEC-06 | Server-side sanitization added for user bio, team description, article content, and welfare ticket content | sanitize-html not yet installed; write locations identified in users.js, teams.js, committee.js (articles, welfare, events, section content) |
| OBS-01 | All console.log/console.error calls in production server files replaced with structured Winston logger calls | server/index.js has 1 console.log; server/services/discordBot/index.js has 4 console calls; Winston logger already imported and used everywhere else |
</phase_requirements>

---

## Summary

Phase 1 is a pure remediation phase with no new features. All 7 requirements have well-defined, narrow change locations that have already been identified during the context discussion. The codebase is well-structured — Winston logging is already ubiquitous across all routes, express-rate-limit is already installed and in active use, and the existing patterns make each fix a low-risk, surgical change.

The only item with significant blast radius is SEC-03 (is_president migration). There are 12+ occurrences of `LOWER(cr.role_name) = 'president'` across permissions.js, committee.js, discord.js, and admin.js — all must be converted in a single wave to avoid mixed-state bugs. The migration itself is safe (auto-sets the boolean from existing role names) but the code sweep is the risk area.

SEC-06 (sanitize-html) requires a new package install and touches 6+ write paths across 3 route files. The decision to strip ALL tags (no allowlist) keeps the implementation simple — a single `sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} })` call at each write point.

**Primary recommendation:** Implement in dependency order — SEC-03 migration first (database must be updated before code uses new column), then SEC-01/SEC-04 startup guards (fail-fast, zero logic), then SEC-02 (one-liner), then SEC-05 (pattern copy), then SEC-06 (install + multi-route application), then OBS-01 (mechanical substitution).

---

## Standard Stack

### Core (all already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| express-rate-limit | ^8.2.1 | Per-route rate limiting | Already used for globalLimiter + authLimiter in app.js |
| winston | ^3.19.0 | Structured logging | Already the project logger — all routes use it |
| multer | existing | File upload handling | Already handles image uploads in committee.js |

### New Install Required
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| sanitize-html | ^2.x | Strip HTML from user input | Apply at every user-controlled text write path |

**Installation (run in server/ directory):**
```bash
cd server && npm install sanitize-html
```

Note: `sanitize-html` ships its own types via `@types/sanitize-html` but the project is currently JS on the backend — no types needed.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| sanitize-html | DOMPurify (server) | DOMPurify needs jsdom on Node; sanitize-html is purpose-built for Node — better choice |
| sanitize-html | validator.js stripLow | Too basic; doesn't handle full HTML stripping reliably |

---

## Architecture Patterns

### SEC-01 + SEC-04: Startup Guards

The guards belong in `createApp()` in `server/app.js`, before any middleware or routes are configured. This ensures the process throws synchronously during startup rather than silently running with insecure defaults.

**Pattern — consolidate into a single validation block:**
```javascript
// Source: established Node.js production-guard pattern
function validateProductionEnv() {
  if (process.env.NODE_ENV !== 'production') return;
  const missing = [];
  if (!process.env.SESSION_SECRET) missing.push('SESSION_SECRET');
  if (!process.env.CORS_ORIGINS) missing.push('CORS_ORIGINS');
  if (missing.length > 0) {
    throw new Error(
      `[startup] Missing required environment variables in production: ${missing.join(', ')}. ` +
      `Server refused to start.`
    );
  }
}
```

Call `validateProductionEnv()` as the very first line inside `createApp()` (before line 300). The hardcoded fallback on line 349 is deleted and becomes simply `secret: process.env.SESSION_SECRET`.

### SEC-02: SVG Upload Removal

One-character change in `committee.js` lines 41-43:
```javascript
// BEFORE (line 42):
if (/jpeg|jpg|png|gif|webp|svg/.test(...)

// AFTER:
if (/jpeg|jpg|png|gif|webp/.test(...)
```

No other changes needed. The `mimetype` check (`/image/.test(file.mimetype)`) already rejects `image/svg+xml` in most cases but SVGs can also be served as `image/svg+xml` or `text/xml` — the extension check is the reliable gate here.

### SEC-03: is_president Migration and Code Sweep

**Migration (081):**
```sql
-- database/migrations/081_is_president_column.sql
ALTER TABLE committeerole
  ADD COLUMN IF NOT EXISTS is_president BOOLEAN NOT NULL DEFAULT FALSE;

-- Auto-seed: any existing role named 'president' (case-insensitive) becomes is_president=TRUE
UPDATE committeerole
SET is_president = TRUE
WHERE LOWER(role_name) = 'president';
```

**permissions.js changes (2 SQL queries):**
```sql
-- hasPermission() elevated check: replace LOWER(cr.role_name) = 'president' with:
cr.is_president = TRUE

-- isPresident() query: replace LOWER(cr.role_name) = 'president' with:
cr.is_president = TRUE
```

**Full sweep of affected locations (verified by grep):**
- `server/middleware/permissions.js` lines 33, 91 — 2 SQL occurrences
- `server/routes/committee.js` lines 129, 195, 202, 302, 413, 576, 623, 685, 909, 1003, 1147, 2489 — logic + SQL
- `server/routes/discord.js` lines 41, 59 — 2 SQL occurrences
- `server/routes/admin.js` lines 1380, 1485, 1492 — logic + SQL
- `server/services/discordBot/features/welfareCommands.js` line 143
- `server/services/discordBot/features/committeeCommands.js` line 383

**Admin endpoint for setting is_president:** The admin.js route that creates/manages committee roles must add a `SET is_president = $N` on role create/update — only platform admins reach these endpoints.

### SEC-05: Trial Signup Rate Limiting

Replace the custom Map implementation (lines 16-56 of trials.js) with express-rate-limit, matching the app's existing pattern:

```javascript
// Source: mirrors app.js authLimiter pattern
import rateLimit from 'express-rate-limit';

const trialSignupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,   // 1 hour — matches existing Map RATE_LIMIT_WINDOW
  max: 5,                      // matches existing MAX_SIGNUPS_PER_WINDOW
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket?.remoteAddress ||
    req.ip,
  message: {
    error: 'Too many signup attempts',
    message: 'You have exceeded the maximum number of signups allowed per hour. Please try again later.',
  },
});
```

Apply as middleware on the trial signup POST route. Delete the `signupRateLimit` Map, `RATE_LIMIT_WINDOW`, `MAX_SIGNUPS_PER_WINDOW` constants, `getClientIp` helper, and `checkRateLimit` function — all replaced by the limiter.

**Window/max recommendation:** Keep existing values (1 hour / 5 signups). Rationale: these were deliberately chosen to prevent abuse of the public trial signup endpoint and there is no user request to change them.

### SEC-06: sanitize-html Application Points

**Sanitizer helper (create once, import everywhere):**
```javascript
// server/utils/sanitize.js
import sanitizeHtml from 'sanitize-html';

// Strip ALL HTML — no allowlist. Call this on every user-controlled text write.
export function sanitizeText(value) {
  if (value == null) return value;
  return sanitizeHtml(String(value), { allowedTags: [], allowedAttributes: {} });
}
```

**Apply at write time (not read time) in these locations:**

| File | Field | Handler |
|------|-------|---------|
| `server/routes/users.js` ~line 337 | `bio` | PUT /me/profile |
| `server/routes/teams.js` ~line 256 | `description` | PUT /:id/description |
| `server/routes/committee.js` ~line 5877 | `content` | POST universityarticle |
| `server/routes/committee.js` ~line 5907 | `content` | PUT universityarticle |
| `server/routes/committee.js` ~line 6130 | `description` | POST welfare_ticket |
| `server/routes/committee.js` ~line 6312 | `description` | POST welfare_ticket (discord path) |
| `server/routes/committee.js` ~line 6495 | `content` | POST welfare_ticket_activity |
| `server/routes/committee.js` (section content) | section config JSONB | POST/PUT universitypage section |

University page section content is stored as JSONB — the text fields within need extraction + sanitisation before storage (target the user-editable text fields in the section config, not the entire JSONB blob).

### OBS-01: console Replacement in Two Files

**server/index.js (1 occurrence):**
```javascript
// BEFORE (line 20):
console.log(`Server running on http://localhost:${PORT}`);

// AFTER:
logger.info('server.startup', { event: 'server.startup', port: PORT });
```
Import `logger` from `./utils/logger.js` at the top of index.js.

**server/services/discordBot/index.js (4 occurrences):**
```javascript
// Disabled (token not set) — line 4:
console.log('[DiscordBot] Disabled ...')
// → logger.info('discord.bot.disabled', { event: 'discord.bot.disabled', reason: 'DISCORD_BOT_TOKEN not set' })

// Failed to load discord.js — line 12:
console.error('[DiscordBot] Disabled (failed to load discord.js):', error.message)
// → logger.error('discord.bot.load_failed', { event: 'discord.bot.load_failed', error: error.message })

// Logged in — line 30:
console.log(`[DiscordBot] Logged in as ${client.user?.tag}`)
// → logger.info('discord.bot.ready', { event: 'discord.bot.ready', tag: client.user?.tag })

// Failed to login — line 37:
console.error('[DiscordBot] Failed to login:', error.message)
// → logger.error('discord.bot.login_failed', { event: 'discord.bot.login_failed', error: error.message })
```

Import logger from `'../utils/logger.js'` (path relative to services/discordBot/).

### Anti-Patterns to Avoid

- **Mixed president check state:** Do not leave any LOWER(role_name) = 'president' string comparisons after migrating. A half-migrated state means privilege escalation via role rename still works.
- **Startup guard after middleware:** Placing the env guard after session/CORS setup defeats the purpose — if SESSION_SECRET is wrong, the session store is already misconfigured. Guard must be first.
- **Sanitizing on read:** Sanitize on write (before INSERT/UPDATE), not on read. Sanitizing on read means unsanitized data stays in the DB and the sanitization can be bypassed by direct DB access or future endpoints that forget the step.
- **Per-route rate-limit instances:** Do not create multiple `rateLimit()` instances for the trial endpoint. One instance applied as middleware on the POST route is sufficient.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HTML stripping | Custom regex to remove `<tags>` | sanitize-html | Regex misses edge cases: SVG events, encoded entities, CSS injection, nested tags, malformed HTML |
| Rate limiting | In-memory Map with timestamp arrays | express-rate-limit | The Map approach leaks memory on server-side (entries never cleaned up on crash/restart), doesn't respect proxy headers correctly in all cases, and duplicates maintained library logic |
| Startup env validation | Try/catch around undefined env reads | Explicit throw before server starts | Silent failures with undefined secrets are worse than a clear startup error |

---

## Common Pitfalls

### Pitfall 1: Partial is_president Migration
**What goes wrong:** Code in one route still uses `LOWER(role_name) = 'president'` while another uses `cr.is_president = TRUE`. An attacker creates a role named 'PRESIDENT' (blocked by old path) but the new path grants access because `is_president` is FALSE on that role.
**Why it happens:** Large blast radius (12+ locations) makes it easy to miss one.
**How to avoid:** Use the grep list above as a checklist. Run `grep -rn "LOWER.*role_name.*president\|role_name.*toLowerCase.*president" server/` after the sweep to verify zero matches.
**Warning signs:** Any remaining match from the grep above.

### Pitfall 2: Migration Number Collision
**What goes wrong:** Next migration is labelled 081 but FRAG-01 (Phase 2) notes there are already duplicate numbers in the 060-073 range — there may be un-applied migrations with higher numbers.
**Why it happens:** The project has some un-numbered migrations (add_logo_url.sql, etc.) and some duplicates.
**How to avoid:** Before writing 081, verify that 080 is the actual current highest applied number. Run `ls database/migrations/ | sort` to confirm the sequence.
**Warning signs:** `ls database/migrations/ | sort | tail -10` shows gaps or out-of-order names.

### Pitfall 3: sanitize-html Strips Legitimate Content
**What goes wrong:** Content that was stored with formatting (e.g., existing articles with `<br>`) gets stripped on next edit, changing saved content.
**Why it happens:** Strip-all config is applied at write time to existing content fields.
**How to avoid:** This is acceptable per the locked decision (forward-only, no retroactive migration). Document in code comments that the allowlist will be revisited when a rich-text editor is added.
**Warning signs:** User reports content disappearing on save.

### Pitfall 4: discordBot index.js logger import path
**What goes wrong:** `import logger from '../utils/logger.js'` fails because discordBot/index.js is in `server/services/discordBot/` — the relative path must be `../../utils/logger.js`.
**Why it happens:** Path depth is 2 levels down from server/.
**How to avoid:** Path is `../../utils/logger.js` from `server/services/discordBot/index.js`.

---

## Code Examples

### Existing express-rate-limit pattern to replicate (app.js)
```javascript
// Source: server/app.js lines 328-335
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: getRealIp,
  message: { error: 'Too many requests, please try again later.' },
});
```

### Existing Winston logger usage pattern
```javascript
// Source: server/utils/logContext.js pattern used throughout all routes
logger.info('event.category.action', ctx(req, { event: 'event.category.action', ...fields }));
logger.error('event.category.action', ctx(req, { event: 'event.category.action', error: err.message }));
```

### sanitize-html minimal strip-all config
```javascript
// Source: sanitize-html official docs (strip everything)
sanitizeHtml(dirty, {
  allowedTags: [],
  allowedAttributes: {}
});
// Returns plain text with all HTML removed
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| String-based role name privilege check | Boolean column on role record | This phase | Rename attack vector closed; admin must explicitly set flag |
| In-memory rate limit Map | express-rate-limit middleware | This phase | Consistent approach, process restart clears state correctly |
| Hardcoded session secret fallback | Hard startup failure in production | This phase | Eliminates silent insecure default |

---

## Open Questions

1. **University page section content sanitization scope**
   - What we know: Section content is stored as JSONB in `universitypagesection.config`; user-controlled text fields exist within it
   - What's unclear: Which specific JSONB keys within the config blob contain free-text user input vs. structured config values (e.g., display_mode, team IDs)
   - Recommendation: During implementation, read the PageBuilder schema to identify exactly which config keys are user-editable text; sanitize only those keys rather than the entire JSONB

2. **Admin endpoint for setting is_president flag**
   - What we know: The decision says "only platform admin endpoints can set/change the is_president flag"
   - What's unclear: Whether admin.js already has a role create/update endpoint that needs an `is_president` parameter added, or whether this is handled implicitly by the migration auto-set
   - Recommendation: Check admin.js role management endpoints; if they allow role_name changes (renaming 'president' to something else), they must also handle is_president accordingly

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (via `npx vitest`) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose 2>&1 \| tail -20` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SEC-01 | Server throws on missing SESSION_SECRET in production | unit | `TEST_DATABASE_URL=... npx vitest run tests/app/basicRoutes.test.js` | ✅ (extend existing) |
| SEC-02 | SVG upload returns 400 | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/committeeRoutes.test.js` | ✅ (extend existing) |
| SEC-03 | isPresident uses is_president column, not role name string | unit | `TEST_DATABASE_URL=... npx vitest run tests/middleware/permissions.test.js` | ✅ (extend existing) |
| SEC-04 | Server throws on missing CORS_ORIGINS in production | unit | `TEST_DATABASE_URL=... npx vitest run tests/app/basicRoutes.test.js` | ✅ (extend existing) |
| SEC-05 | Trial signup rate limit enforced by express-rate-limit | integration | `TEST_DATABASE_URL=... npx vitest run tests/app/trialsRoutes.test.js` | ✅ (extend existing) |
| SEC-06 | Bio/description/content stripped of HTML before storage | unit | `TEST_DATABASE_URL=... npx vitest run tests/utils/sanitize.test.js` | ❌ Wave 0 |
| OBS-01 | No console calls remain in index.js / discordBot/index.js | manual code review | n/a (linting/grep) | n/a |

Note: OBS-01 is verifiable by grep — automated test not required. A post-implementation grep check is the validation: `grep -rn "console\.(log|error)" server/index.js server/services/discordBot/index.js` should return zero matches.

### Sampling Rate
- **Per task commit:** `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run tests/middleware/permissions.test.js tests/app/committeeRoutes.test.js tests/app/trialsRoutes.test.js`
- **Per wave merge:** `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `server/tests/utils/sanitize.test.js` — unit tests for the sanitizeText helper covering: null passthrough, plain text passthrough, HTML stripped, nested tags stripped, encoded entities stripped (covers SEC-06)

*(All other test infrastructure is in place — 26 test files, vitest configured, DB test environment operational)*

---

## Sources

### Primary (HIGH confidence)
- Direct code inspection — server/app.js, server/middleware/permissions.js, server/routes/trials.js, server/routes/committee.js, server/routes/teams.js, server/routes/users.js, server/services/discordBot/index.js, server/index.js, server/utils/logger.js
- server/package.json — verified express-rate-limit ^8.2.1 and winston ^3.19.0 installed
- server/vitest.config.js — test runner configuration
- grep output confirming all 12+ LOWER(role_name)='president' locations

### Secondary (MEDIUM confidence)
- sanitize-html npm package — verified not installed, standard choice for server-side HTML stripping in Node.js; version ^2.x is current stable

### Tertiary (LOW confidence)
- None — all research findings based on direct codebase inspection

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified by direct package.json and node_modules inspection
- Architecture: HIGH — change locations identified by reading actual source lines
- Pitfalls: HIGH — derived from actual code patterns (12+ string comparison locations confirmed by grep)
- Test infrastructure: HIGH — vitest config and existing test files directly inspected

**Research date:** 2026-03-08
**Valid until:** 2026-04-08 (stable domain; expires if major dependency updates)
