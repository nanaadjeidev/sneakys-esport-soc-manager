# Codebase Concerns

**Analysis Date:** 2026-04-15

## Tech Debt

**Large Monolithic Route Files:**
- Issue: Admin and committee routes are single large files making navigation and testing difficult
- Files: `server/routes/admin.js` (4382 lines), `server/routes/scrims.js` (1729 lines), `server/routes/committee/members.js` (1466 lines), `server/routes/discord-integration.js` (1447 lines)
- Impact: Difficult to isolate logic for testing, harder to understand data flow, increased risk of unintended side effects when making changes
- Fix approach: Break large route files into smaller domain-focused modules using sub-routers, group related endpoints logically, extract complex middleware into separate files

**Authorization Logic Scattered Across Routes:**
- Issue: Authorization checks are duplicated across files (`requireCommitteeMember`, `requirePresidentRole`, `requirePresidentOrAdmin` defined in `server/routes/discord-integration.js` and elsewhere)
- Files: `server/routes/discord-integration.js`, `server/routes/committee/roles.js`, `server/routes/committee/members.js`
- Impact: Risk of inconsistent authorization checks, difficult to audit permission rules, makes it hard to enforce uniform access control
- Fix approach: Centralize all authorization middleware in `server/middleware/permissions.js`, create typed permission validators

**Repeated SQL Joins Without Indexing Strategy:**
- Issue: Multiple complex multi-table joins used frequently without visible index strategy documentation
- Files: `server/routes/stats.js`, `server/routes/committee/roles.js`, `server/routes/committee/teams.js`, `server/routes/committee/tasks.js`
- Example: 5-6 table joins in stats queries combining scrim_match, Team, University tables
- Impact: Potential N+1 query performance issues as data grows, slow response times for committee dashboards
- Fix approach: Document database indexing strategy in `database/README.md`, add EXPLAIN ANALYZE comments to complex queries, create migration to add strategic indexes on JOIN keys

**Inconsistent Error Handling:**
- Issue: Mix of error handling approaches - some routes use try/catch, others use promise chains; inconsistent response formats
- Files: Throughout `server/routes/*` - some return `{ error: string }`, others return `{ message: string }` or structured error objects
- Impact: Client error handling must account for multiple response formats, hard to build generic error recovery
- Fix approach: Create standardized error response wrapper, enforce in all routes via middleware, document error shape in API types

## Security Considerations

**Session-Based Authorization Vulnerable to Race Conditions:**
- Risk: Multiple authorization queries checking `req.session.userId` and committee membership without transaction isolation
- Files: `server/routes/discord-integration.js` (lines 15-49), `server/routes/committee/members.js` (role assignment endpoints)
- Current mitigation: Database constraints on foreign keys, role-based access control at middleware layer
- Recommendation: Use database transactions for multi-step authorization checks, add audit logging for all privilege escalation attempts, implement request-scoped user context to avoid repeated queries

**Missing Input Validation on Some Admin Endpoints:**
- Risk: Admin routes accept `req.body` directly in some cases before validation (though Zod is used in admin.js)
- Files: Some committee sub-routes may accept updates without full schema validation
- Current mitigation: Admin endpoints require `requirePlatformAdmin` middleware, Zod validation in admin.js
- Recommendations: Audit all admin/committee routes for comprehensive Zod schema coverage, add runtime type checking for critical mutations, implement request logging for admin actions

**Discord Token Storage and Refresh:**
- Risk: Discord OAuth tokens may be stored in session without explicit refresh strategy
- Files: `server/utils/discord.js`, `server/routes/discord-integration.js`
- Current mitigation: Tokens obtained from `getValidDiscordToken` function
- Recommendations: Document token refresh lifecycle, implement token expiry tracking, add graceful degradation when Discord is unreachable

**Email Domain Validation Bypass Risk:**
- Risk: `isAcademicEmailDomain()` function used to restrict enrollment but implementation not verified
- Files: `server/routes/admin.js` (lines 97-98), `server/utils/universityEmailDomains.js`
- Current mitigation: Admin-only endpoint, custom domain validation logic
- Recommendations: Add unit tests for academic domain detection, document false-positive/false-negative scenarios, consider hardcoded allowlist for critical institutions

## Performance Bottlenecks

**TrialsPage Component Size and Complexity:**
- Problem: 3637-line React component with drag-and-drop, real-time updates, and multiple state managers
- Files: `client/src/components/TrialsPage.tsx`
- Cause: Trial organizer combines team assignment, rating calculations, WebSocket updates, UI state in single component
- Improvement path: Extract drag-and-drop logic into custom hook, separate rating panel into sub-component with memo, consider moving WebSocket connection to context to prevent re-renders

**Socket.io State Management in Trial Sessions:**
- Problem: `server/sockets/trialSocket.js` manages presence, locks, claims, and rating state with multiple in-memory maps
- Files: `server/sockets/trialSocket.js`
- Cause: Returns empty objects `{}` and arrays `[]` when data missing, making it hard to track missing state
- Improvement path: Use explicit null types instead of empty defaults, add Redis backing for persistent state across server restarts, implement state versioning for consistency

**PageBuilder Component Complexity:**
- Problem: 2007-line component handling drag-and-drop section building, preview, and form state simultaneously
- Files: `client/src/components/committee/page/PageBuilder.tsx`
- Cause: All concerns (editing, validation, preview, storage) in one component
- Improvement path: Extract preview into separate component, use state machine for form validation flow, move local state to reducer pattern

**Frontend Build with Unresolved TypeScript Errors:**
- Problem: Build succeeds despite 14+ TypeScript strict mode errors preventing type safety during development
- Files: `client/src/components/committee/DiscordSettings.tsx`, `client/src/components/committee/MembersPortal.tsx`, `client/src/utils/gameAssets.ts`
- Cause: TypeScript compilation not enforced as pre-commit check, Vite build ignores errors
- Impact: Runtime type errors possible, IDE type checking unreliable, refactoring risk increases
- Improvement path: Run `tsc --noEmit` in CI/pre-commit, fix type errors in DiscordSettings (allCategories/allVoiceChannels naming), fix MembersPortal User type to include university field, fix gameAssets.ts filter predicate

## Test Coverage Gaps

**Committee Routes (19% coverage):**
- What's not tested: Member assignment, role removal, handover flows, year management, permission syncing
- Files: `server/routes/committee/members.js`, `server/routes/committee/roles.js`, `server/routes/committee/tasks.js`
- Risk: Critical business logic (president handover, role lifecycle) untested — accidental privilege escalation or data loss during changes
- Priority: **High** — these routes manage access control

**Discord Integration (24% coverage):**
- What's not tested: Guild linking, channel fetching, webhook setup, bot presence checks
- Files: `server/routes/discord-integration.js`, `server/services/discordBot/*`, `server/utils/discord.js`
- Risk: Discord link failures silent, bot failures ungraceful, missing error scenarios for 3rd party outages
- Priority: **High** — Discord is critical to trials and scrims

**Trial Routes (31% coverage):**
- What's not tested: Trial state transitions (draft → scheduled → live → completed), WebSocket updates, observer token creation
- Files: `server/routes/committee/trials-live.js`, `server/sockets/trialSocket.js`, `server/routes/committee/trials-signups.js`
- Risk: Edge cases in trial lifecycle (cancellation mid-trial, rapid state changes) untested
- Priority: **High** — core platform functionality

**Admin Routes (38% coverage):**
- What's not tested: University CRUD operations, email domain validation, backup triggers, user verification
- Files: `server/routes/admin.js` (4382 lines, mostly untested)
- Risk: Admin actions (user deletion, university creation) may have undetected bugs, cascading deletes could fail silently
- Priority: **High** — admin operations affect platform-wide state

## Known Issues

**Discord Channel Picker Naming Inconsistency:**
- Symptoms: DiscordSettings component references undefined properties `allCategories` and `allVoiceChannels`
- Files: `client/src/components/committee/DiscordSettings.tsx` (lines 739, 745, 755-757)
- Trigger: When fetching Discord channels, mismatch between returned type shape and component's usage
- Workaround: Pre-trial channel picker still functions because separate logic handles channel grouping

**User Type Missing University Field:**
- Symptoms: MembersPortal component tries to access `user.university` but User type doesn't include it
- Files: `client/src/components/committee/MembersPortal.tsx` (lines 604, 607)
- Trigger: When rendering member list and attempting to show university affiliation
- Workaround: University passed separately from list endpoint, component may show undefined

**GameAssets Type Predicate Incorrect:**
- Symptoms: Type checking fails for filtered MR heroes array, undefined included in typed array
- Files: `client/src/utils/gameAssets.ts` (lines 45, 47)
- Trigger: When building game asset list for Marvel Rivals with hero roles
- Impact: Type safety lost for downstream components using game assets

## Fragile Areas

**Trial State Machine (TrialsPage + sockets):**
- Files: `client/src/components/TrialsPage.tsx`, `server/sockets/trialSocket.js`, `server/routes/committee/trials-live.js`
- Why fragile: Multiple sources of truth for trial state (WebSocket broadcast, local React state, in-memory socket maps), race conditions possible if updates arrive out of order, early returns with `{}` and `[]` hide missing state
- Safe modification: Add state versioning to WebSocket messages, use optimistic updates with server confirmation, write integration tests covering concurrent updates
- Test coverage: Low — trial state transitions not thoroughly tested

**Committee Role Assignment Flow:**
- Files: `server/routes/committee/members.js` (role assignment), `server/utils/discordBot/features/memberSync.js` (Discord sync), database FK constraints
- Why fragile: Role assignment must coordinate with Discord sync, FK constraints can cause cascading issues, no transaction wrapping multi-step role changes
- Safe modification: Wrap role changes in database transactions, add idempotency tokens, test with multiple simultaneous assignments
- Test coverage: Not covered — potential for privilege escalation bugs

**Page Builder Section Rendering:**
- Files: `client/src/components/committee/page/PageBuilder.tsx`, `client/src/components/university/SectionRenderer.tsx`
- Why fragile: Section preview must match production render, changes to section types require updates in multiple places, drag-and-drop may leave sections orphaned
- Safe modification: Extract section renderers to shared library, add section validation schema, test each section type independently
- Test coverage: No unit tests for individual section types or rendering logic

**Email Domain Validation and Enrollment:**
- Files: `server/utils/universityEmailDomains.js`, `server/routes/admin.js` (university creation/update), database constraints
- Why fragile: Open enrollment vs closed enrollment logic split across validation and middleware, email domain changes could lock users out, academic domain detection may have false negatives
- Safe modification: Create comprehensive domain validation spec, add migration tests for all domain scenarios, implement audit log for domain changes
- Test coverage: Logic not unit tested

## Scaling Limits

**Socket.io In-Memory State:**
- Current capacity: Trial sessions with active players stored as in-memory maps in Node process
- Limit: Single server can handle limited concurrent trials; data lost on restart; no cross-server communication
- Scaling path: Back socket state with Redis, implement state versioning, use Redis Pub/Sub for multi-server broadcasts

**Database Connection Pool:**
- Current capacity: Default pool sizing in application (likely 10-20 connections)
- Limit: High-traffic committee pages may exhaust connections; long-running queries block others
- Scaling path: Review connection pool config in `server/app.js`, add query timeouts, implement read replicas for reporting queries

**Large Trial Sessions:**
- Current capacity: Drag-and-drop with 100+ players has perceptible lag on lower-end devices
- Limit: TrialsPage re-renders on every state update, no virtual scrolling or pagination
- Scaling path: Implement React virtualization for large player lists, use `useMemo` for player cards, implement batched WebSocket updates

## Dependencies at Risk

**Moment.js (17248 lines bundled):**
- Risk: Unmaintained library, large bundle size, modern replacement available (date-fns)
- Impact: Bundle size bloat, missing timezone features, security updates unlikely
- Migration plan: Audit date manipulation usage, create date utility wrapper layer, gradually replace moment calls with date-fns, test thoroughly

**Discord.js (Complex dependency tree):**
- Risk: Rapid release cycle, breaking changes between versions, heavy dependencies on other packages
- Impact: Discord bot features may break with updates, type safety issues
- Migration plan: Pin Discord.js version, test bot features in CI, document expected version compatibility

**Lodash (17248 lines):**
- Risk: Large utility library bundled for minimal usage (likely only a few functions used)
- Impact: Unnecessary bundle size, modern JS has many Lodash functions built-in
- Migration plan: Audit actual usage, replace with native methods or smaller alternatives (lodash-es for tree-shaking)

## Missing Critical Features

**Observability and Error Tracking:**
- Problem: No centralized error tracking (Sentry, Datadog, etc.), errors only logged to Winston
- Blocks: Can't identify which endpoints are failing most, hard to debug production issues, no performance monitoring
- Recommendation: Implement error tracking SDK, add distributed tracing for trial sessions, create SLA monitoring dashboard

**Rate Limiting on Critical Routes:**
- Problem: No rate limiting observed on auth, email verification, or API endpoints
- Blocks: Vulnerable to brute force attacks, email spam, API abuse
- Recommendation: Implement `express-rate-limit` on auth routes (10 req/min per IP), verify/signup (5 req/min), general API (100 req/min per session)

**API Versioning Strategy:**
- Problem: Single `/api` endpoint with no versioning for breaking changes
- Blocks: Can't deploy breaking API changes without disrupting all clients simultaneously
- Recommendation: Implement API versioning (`/api/v1`, `/api/v2`), create deprecation policy, document breaking changes in ROUTES.md

**Data Export/Backup for Users:**
- Problem: No GDPR-compliant data export endpoint for users
- Blocks: GDPR compliance issues, users can't take data with them
- Recommendation: Create `/api/users/me/export` endpoint that returns user data as JSON/CSV, implement async CSV generation for large exports

## Database Migration Risks

**Large Migration History (145 migrations):**
- Issue: Migration 145 (drop_university_manager.sql) suggests incomplete refactoring
- Files: `database/migrations/145_drop_university_manager.sql`
- Risk: Column drop without data migration could lose data if column was populated
- Verification: Check if university_manager column was used, ensure no references remain

**Missing IF NOT EXISTS Guards:**
- Issue: Some older migrations may lack defensive guards on schema changes
- Files: `database/migrations/` (first 50 files not audited for guards)
- Risk: Rerunning migration on partially updated database could fail
- Fix approach: Audit early migrations, add IF NOT EXISTS / IF EXISTS guards, test idempotency

**Foreign Key Constraint Complexity:**
- Issue: 132_fix_user_delete_fk_constraints.sql shows ForeignKey issues found late in development
- Files: `database/migrations/132_fix_user_delete_fk_constraints.sql`
- Risk: Similar ForeignKey issues may exist elsewhere, cascading deletes could fail unexpectedly
- Fix approach: Add `ON DELETE` policy audit, document cascade strategy, add migration to enforce policies

---

*Concerns audit: 2026-04-15*
