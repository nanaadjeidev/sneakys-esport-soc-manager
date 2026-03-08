# Codebase Concerns

**Analysis Date:** 2026-03-08

---

## Tech Debt

**No Schema Validation Library (Zod/Joi):**
- Issue: All API input validation is hand-rolled with ad-hoc `if (!field || !field.trim())` checks scattered across route handlers. There is no centralized schema validation library.
- Files: `server/routes/committee.js`, `server/routes/admin.js`, `server/routes/scrims.js`, `server/routes/users.js`, `server/routes/settings.js`
- Impact: Inconsistent validation coverage — some endpoints check inputs thoroughly, others skip checks entirely. Fields like `offsets` array items in `server/routes/committee.js:7192` receive minimal validation. Easy to miss edge cases when adding new fields.
- Fix approach: Introduce Zod schemas per route group; validate all `req.body`, `req.params`, `req.query` at entry. Apply as middleware before business logic.

**`committee.js` is a 7,215-line Monolith:**
- Issue: A single route file handles committee members, roles, permissions, teams, trials, welfare, events, articles, announcements, page builder, Discord integration, and achievements.
- Files: `server/routes/committee.js`
- Impact: Very high cognitive overhead for changes. Low test coverage (19% per MEMORY.md) is partly a consequence — it is harder to test a monolith. Any change risks unintended side effects on unrelated features.
- Fix approach: Split into domain-specific route files: `committee/teams.js`, `committee/trials.js`, `committee/events.js`, `committee/welfare.js`, `committee/page.js`, `committee/discord.js`.

**Inline `fetch('/api/...')` Scattered Across 76 Frontend Components:**
- Issue: 316 raw `fetch` calls spread across 76 component files with no service abstraction layer. Duplicated URL construction, duplicated credential handling, duplicated error parsing.
- Files: All files in `client/src/components/` and `client/src/pages/` — see full list via `grep fetch('/api` src/`
- Impact: Any API URL change requires hunting down all call sites. No consistent error handling shape. Directly violates the project's "centralise API calls into a service layer" rule from CLAUDE.md.
- Fix approach: Create `client/src/services/` with domain modules (`committeService.ts`, `scrimsService.ts`, etc.) wrapping fetch with shared error handling, credential options, and response parsing.

**Mixed `.jsx` and `.tsx` File Extensions:**
- Issue: Core app files (`App.jsx`, `Navbar.jsx`, `Homepage.jsx`, `SettingsPage.jsx`, `DashboardPage.jsx`, `AboutPage.jsx`, `VerifyEmail.jsx`, `AuthSuccess.jsx`) remain as `.jsx` without TypeScript, while most of the codebase has migrated to `.tsx`.
- Files: `client/src/App.jsx`, `client/src/components/Navbar.jsx`, `client/src/components/Homepage.jsx`, `client/src/pages/SettingsPage.jsx`, `client/src/pages/DashboardPage.jsx`, `client/src/pages/AboutPage.jsx`
- Impact: No type safety on the most-frequently-modified files. Runtime errors in these high-traffic components cannot be caught at compile time.
- Fix approach: Convert each `.jsx` to `.tsx` incrementally, adding interfaces for props and state.

**Widespread Use of `any` in TypeScript:**
- Issue: `any` is used throughout components, particularly in the `templates/` and `committee/page/` sub-directories. Examples: `custom_fields?: any[]`, `handleCreateTemplate(templateData: any)`, `handleUpdateTemplate(templateData: any)`, `TeamVisibilityManager` uses `useState<any[]>`.
- Files: `client/src/components/templates/TemplateBoardPage.tsx`, `client/src/components/committee/page/TeamVisibilityManager.tsx`, `client/src/components/committee/page/EventModal.tsx`, `client/src/components/templates/TemplateSelector.tsx`, `client/src/components/university/sections/EventsFeedSection.tsx`
- Impact: Defeats TypeScript's safety guarantees. Errors in template data shapes will only surface at runtime.
- Fix approach: Define explicit interfaces for template/section/event data structures; replace all `any` with typed interfaces.

---

## Security Considerations

**Hardcoded Fallback Session Secret:**
- Risk: If `SESSION_SECRET` environment variable is not set, the app falls back to the string `'your-secret-key-change-this'`, which is committed in the repository. Any deployment that forgets to set this env var would have sessions that can be forged.
- Files: `server/app.js:349`
- Current mitigation: None — the fallback is always active when `SESSION_SECRET` is absent.
- Recommendations: Throw a startup error if `SESSION_SECRET` is not set in production (`process.env.NODE_ENV === 'production'`). Remove the insecure default entirely.

**File Upload SVG Acceptance (XSS Vector):**
- Risk: The page builder image upload in `committee.js` accepts `.svg` files. SVGs can contain embedded `<script>` tags and are executed as JavaScript when served with the wrong MIME type. These uploads are served back at `/public/uploads/` as static files.
- Files: `server/routes/committee.js:42` (`/jpeg|jpg|png|gif|webp|svg/.test(...)`)
- Current mitigation: The MIME type check (`/image/.test(file.mimetype)`) provides some protection, but browsers may re-parse SVG as XML and execute scripts regardless of declared MIME type.
- Recommendations: Remove SVG from the allowed upload extensions for user-uploaded content. If SVG is needed, serve with `Content-Type: text/plain` or sanitize with a library like DOMPurify server-side before saving.

**President Role Identified by String Comparison:**
- Risk: President privileges are determined by `LOWER(cr.role_name) = 'president'` across 12+ query sites. If a committee creates a role called "President (Emeritus)" or similar, the check would fail. Conversely, naming any role "president" grants full access.
- Files: `server/middleware/permissions.js:33`, `server/middleware/permissions.js:91`, `server/routes/committee.js:129`, `server/routes/discord.js:41`, `server/routes/admin.js:1492`, and 7 other locations
- Current mitigation: None — the role name is the sole source of authority.
- Recommendations: Add a dedicated boolean `is_president` column to `committeerole` table, set by platform admins only. Migrate checks to use this flag rather than string matching.

**In-Memory Rate Limiting for Trial Signups:**
- Risk: `server/routes/trials.js` uses a local `Map` for rate limiting trial signups per IP. This resets on every server restart and provides no protection in multi-instance deployments.
- Files: `server/routes/trials.js:16-56`
- Current mitigation: The global `express-rate-limit` middleware on `/api` routes still applies, providing a secondary cap.
- Recommendations: Replace the in-memory map with the same `express-rate-limit` + Redis (or PostgreSQL) store used elsewhere, or leverage the existing DB-based approach used in `auth.js`.

**`console.log` in `server/index.js` (Production Entry Point):**
- Risk: Two `console.log` calls remain in `server/index.js` (startup message and Discord bot status). While not a critical security issue, this bypasses the structured Winston logging system and will be invisible in log aggregation tools.
- Files: `server/index.js:20`, `server/services/discordBot/index.js:4`, `server/services/discordBot/index.js:30`, `server/services/discordBot/index.js:59`
- Current mitigation: None — these are active in production.
- Recommendations: Replace with `logger.info()` calls.

---

## Performance Bottlenecks

**N+1 Query Pattern in Cron Job (Event Reminders):**
- Problem: The event reminder cron (`server/app.js:221`) iterates over up to 100 due reminders and issues a separate `SELECT user_id FROM event_rsvp` query per reminder. For 100 reminders each with 50 RSVPs, this is up to 100 sequential DB round-trips per minute.
- Files: `server/app.js:232-263`
- Cause: Sequential `for` loop with `await pool.query` inside, not batched.
- Improvement path: Use a JOIN in the initial query (`event_reminder JOIN event_rsvp`) to fetch all user IDs in one query; group by reminder in application code. Or use `UNNEST` to bulk-insert notifications in a single query.

**N+1 Rating Writes During Trial Round Submission:**
- Problem: When a trial round is submitted, `server/routes/committee.js:4064` loops over all players and issues an individual `UPDATE TrialSignup` per player. A session with 40 players generates 40 sequential UPDATE statements.
- Files: `server/routes/committee.js:4064-4069`
- Cause: `for...of` loop with `await req.db.query` inside.
- Improvement path: Use a single `UPDATE ... FROM UNNEST($1::int[], $2::numeric[], $3::jsonb[])` bulk update.

**N+1 Notification Writes on Trial Start:**
- Problem: `server/routes/committee.js:3204` issues one `INSERT INTO notification` per signed-up player when a trial starts. Sessions with 40+ signups produce 40+ sequential inserts.
- Files: `server/routes/committee.js:3204-3212`
- Cause: `for...of` loop with `await req.db.query` inside.
- Improvement path: Batch insert with `UNNEST` arrays.

**N+1 Discord Role Mapping Updates:**
- Problem: `server/routes/committee.js:791` loops over every role mapping and issues one `UPDATE committeerole` per mapping. A university with 10 roles generates 10 sequential queries.
- Files: `server/routes/committee.js:791-797`
- Cause: `for...of` loop with `await req.db.query` inside.
- Improvement path: Single `UPDATE ... FROM UNNEST(...)` or a `CASE WHEN` bulk update.

**`SELECT *` Queries Fetching Excess Data:**
- Problem: Multiple routes use `SELECT *` on tables with many columns, including potentially large JSONB columns. Notably: `public.js:29` fetches all `university` columns for every profile page load; `committee.js:5451` fetches full `universitypageconfig`; `auth.js:73` fetches full `User` row including token fields.
- Files: `server/routes/public.js:29`, `server/routes/committee.js:5451`, `server/routes/auth.js:73`, `server/routes/admin.js:278`, `server/routes/scrims.js:377,591,635,684`
- Cause: Convenience shortcut during development.
- Improvement path: Replace with explicit column lists scoped to what each handler actually uses.

---

## Fragile Areas

**Duplicate Migration Numbers:**
- Files: `database/migrations/060_welfare_discord.sql` + `database/migrations/060_trial_no_show.sql`; `database/migrations/066_notifications.sql` + `database/migrations/066_fix_nse_link_constraint.sql`; `database/migrations/067_event_rsvp.sql` + `database/migrations/067_dual_enrollment.sql`; `database/migrations/072_add_committee_audit_log.sql` + `database/migrations/072_trial_session_character_mappings.sql`; `database/migrations/073_add_task_role_assignment.sql` + `database/migrations/073_trial_lobby_mode.sql` + `database/migrations/073_profile_bg_full_page.sql`
- Why fragile: `runMigrations.js` sorts files lexicographically (`.sort()`). When two files share the same numeric prefix, their execution order is alphabetical-by-suffix, which may not be the intended order. On a fresh database, both will run — but the ordering guarantee is fragile.
- Safe modification: Always use the next available unique number. To fix the duplicates: renumber one file from each collision pair with the next unused sequential number and update `schema_migrations` tracking if already applied.
- Test coverage: None — `runMigrations` is not covered by automated tests.

**Socket.IO Trial State is Purely In-Memory:**
- Files: `server/sockets/trialSocket.js:6-18`
- Why fragile: All trial lobby locks, presence maps, match claims, lobby claims, rate modal state, and chat history are stored in module-level `Map` objects. A server restart or crash mid-trial wipes all in-progress session state. Multiple server instances cannot share this state.
- Safe modification: Never scale to multiple server instances without migrating this state to Redis or the database first.
- Test coverage: No tests for WebSocket behavior.

**In-Memory Stats Cache Shared Across Requests:**
- Files: `server/routes/stats.js:13`
- Why fragile: The `let cache = null` module-level variable is shared across all requests. In a multi-instance deployment, each instance maintains its own cache. On server restart, cache is lost. Not a correctness issue but will surprise in multi-instance setups.
- Safe modification: Acceptable for single-instance; document the limitation.

**`CORS_ORIGINS` Defaults to Localhost in Production:**
- Files: `server/app.js:307-310`
- Why fragile: If `CORS_ORIGINS` is not set in the production environment, the app defaults to `['http://localhost:5173', 'http://localhost:3000']`. Production API requests from the real domain would be blocked by CORS, but it is easy to miss this env var in a deployment.
- Safe modification: Add a startup check that fails if `NODE_ENV === 'production'` and `CORS_ORIGINS` is not set.

---

## Test Coverage Gaps

**Committee Routes (19% Coverage):**
- What's not tested: Most trial management endpoints, welfare ticket operations, team category management, page builder sections, event reminder creation, handover flow, Discord sync endpoints.
- Files: `server/routes/committee.js`, `server/tests/app/committeeRoutes.test.js`
- Risk: Breaking changes to the most complex route file in the codebase will go undetected.
- Priority: High

**Trials Routes (31% Coverage):**
- What's not tested: Trial signup with custom fields, rate-limit enforcement, character/rank data endpoints, signup confirmation email path.
- Files: `server/routes/trials.js`, `server/tests/app/trialsRoutes.test.js`
- Risk: Regressions in the core trial signup flow (public-facing) are not caught automatically.
- Priority: High

**Discord Routes (24% Coverage):**
- What's not tested: Guild sync flows, welfare forum setup, channel creation, notify-unsigned-members endpoint, event import filtering.
- Files: `server/routes/discord.js`, `server/tests/app/discordRoutes.test.js`
- Risk: Discord integration failures are silent in CI; bugs only surface in live environments.
- Priority: Medium

**Admin Routes (38% Coverage):**
- What's not tested: Premium grant/revoke, secondary university assignment, server log deletion, most university management operations, bulk admin actions.
- Files: `server/routes/admin.js`, `server/tests/app/adminRoutes.test.js`
- Risk: Admin privilege escalation bugs or data corruption could go undetected.
- Priority: High

**No React Error Boundaries:**
- What's not tested: Component-level crash handling. There are no `ErrorBoundary` components anywhere in `client/src/`.
- Files: `client/src/App.jsx` (no ErrorBoundary wrapping routes)
- Risk: An unhandled error in any deeply nested component will unmount the entire React tree, showing a blank page with no user feedback.
- Priority: Medium

**No Frontend Code Splitting (React.lazy / Suspense):**
- What's not tested: The entire app is bundled into a single chunk. All 76+ component files load on every page visit.
- Files: `client/src/App.jsx`
- Risk: As the app grows, initial load time will increase linearly. Not a correctness issue but a performance concern for users on slow connections.
- Priority: Low

---

## Missing Critical Features

**No Input Sanitization for Rich Text / User Bio Fields:**
- Problem: User bio, team descriptions, article content, and welfare ticket content are stored and rendered without server-side sanitization. There is no `sanitize-html` or equivalent library in use on the server.
- Files: `server/routes/users.js` (bio update), `server/routes/committee.js` (articles, announcements, welfare)
- Blocks: Prevents safe rendering of user-supplied HTML if rich-text editors are ever added. Currently mitigated by React's default escaping, but any future `dangerouslySetInnerHTML` usage (e.g. for article content) would be an XSS risk.

**No Database Connection Pooling Health Check:**
- Problem: The PostgreSQL pool (`pg.Pool`) is created but there is no periodic health check or reconnect logic beyond what `pg` provides by default. If the database connection is lost and not automatically reconnected, all API calls silently fail.
- Files: `server/app.js:296`
- Blocks: Production reliability under database restarts or network interruptions.

---

*Concerns audit: 2026-03-08*


/