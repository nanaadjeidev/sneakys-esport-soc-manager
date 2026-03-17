# Phase 1: Security Hardening - Context

**Gathered:** 2026-03-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Close all 6 identified security vulnerabilities and replace console.log calls in production entry points with structured Winston logging. No new features — remediation only.

Requirements: SEC-01, SEC-02, SEC-03, SEC-04, SEC-05, SEC-06, OBS-01

</domain>

<decisions>
## Implementation Decisions

### Session Secret (SEC-01)
- Throw a startup error if SESSION_SECRET is not set when NODE_ENV=production
- Remove the hardcoded 'your-secret-key-change-this' fallback entirely
- Claude's discretion: exact error message wording

### SVG Upload (SEC-02)
- Remove 'svg' from the allowed extensions regex in committee.js multer fileFilter
- No other changes needed — mimetype check already in place

### President Privilege (SEC-03)
- Add `is_president` boolean column to `committeerole` table via migration
- Migration auto-sets is_president=TRUE for any role where LOWER(role_name) = 'president' (zero manual work)
- Only platform admin endpoints can set/change the is_president flag
- String comparison (LOWER(cr.role_name) = 'president') removed from ALL 12+ locations — clean break, no fallback
- Platform admins continue to bypass the president check (same as current behavior)

### CORS Startup Guard (SEC-04)
- Throw a startup error if CORS_ORIGINS is not set when NODE_ENV=production
- Claude's discretion: whether to combine with the SESSION_SECRET check in a single startup validation block

### Rate Limiting (SEC-05)
- Replace the in-memory Map (signupRateLimit) in trials.js with express-rate-limit
- Use the same pattern already established in the rest of the app (consistent approach)
- Claude's discretion: exact window/max values for the trial signup limiter

### Sanitization (SEC-06)
- Use `sanitize-html` npm package (server-side, mature library with configurable allowlists)
- Strip ALL HTML tags from: user bio, team description, welfare ticket content, articles, announcements, university page section content
- No safe-subset allowlist — strip everything (rich text editor doesn't exist yet; revisit when added)
- Forward-only: sanitize on write; no retroactive migration of existing data
- Claude's discretion: exact route handler locations to apply sanitization

### Observability (OBS-01)
- Replace all console.log/console.error in server/index.js and server/services/discordBot/index.js with logger.info/logger.error/logger.warn
- Winston logger already exists at server/utils/logger.js — use it directly
- console.warn in committee.js Discord degradation paths is intentional — leave as-is (per MEMORY.md)

### Claude's Discretion
- Exact startup error messages for SESSION_SECRET and CORS_ORIGINS guards
- Whether to consolidate both startup checks into a single validation function
- express-rate-limit window/max values for trial signup endpoint
- Exact route handler locations to insert sanitize-html calls

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/utils/logger.js`: Winston logger already in use across all routes — import and use directly for OBS-01
- `server/middleware/permissions.js`: Contains the president check logic (lines 33, 75, 91) — this is where is_president column check replaces string comparison
- `server/app.js:349`: Session secret assignment — location for SEC-01 startup guard
- `server/app.js:307-310`: CORS origins setup — location for SEC-04 startup guard
- `server/routes/committee.js:38-44`: multer fileFilter — location for SEC-02 SVG removal
- `server/routes/trials.js:16`: `const signupRateLimit = new Map()` — location for SEC-05 replacement

### Established Patterns
- express-rate-limit: Already used for global /api rate limiting — replicate pattern for trial signup
- Winston logger: `logger.info('event.category.action', ctx(req, {...}))` format established across all routes
- Migration pattern: IF NOT EXISTS guards, sequential numbering in database/migrations/ (next available: 074)

### Integration Points
- President check appears in: permissions.js (2 locations), committee.js (multiple), discord.js, admin.js — all must switch to is_president column
- sanitize-html: Applied at the route handler level before INSERT/UPDATE queries (not middleware — content is field-specific)
- Startup guards: server/app.js or server/index.js before the server begins listening

</code_context>

<specifics>
## Specific Ideas

No specific references — standard approaches for all items.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 01-security-hardening*
*Context gathered: 2026-03-08*
