# Roadmap: Technical Debt Remediation

## Overview

This milestone remediates the security vulnerabilities, query inefficiencies, architectural fragility, and test coverage gaps identified in the 2008-03-08 codebase audit. Phases are ordered by risk priority: security and observability first, then systematic validation, then performance, then the high-risk committee.js refactor, then frontend architecture, and finally test coverage to lock in the improvements.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Security Hardening** - Eliminate the six security vulnerabilities and replace console.log in production
- [x] **Phase 2: Validation and Migration Integrity** - Introduce Zod schema validation across all route groups and fix duplicate migration numbers
- [x] **Phase 3: Query Performance** - Eliminate all five N+1 patterns and replace SELECT * on hot paths
- [x] **Phase 4: Committee Monolith Split** - Split the 7,215-line committee.js into domain-specific route files
- [x] **Phase 5: Frontend Service Layer** - Consolidate frontend fetch calls into a unified service layer with unified error handling
- [ ] **Phase 6: TypeScript Completeness** - Convert remaining .jsx files to .tsx, eliminate any types, and add ErrorBoundary
- [x] **Phase 7: Test Coverage** - Raise coverage on committee, trials, admin, and Discord routes to defensible levels
- [x] **Phase 8: Database Backup System** - Implement manual and automated database backups via the admin portal
- [x] **Phase 9: SEO Enhancement** - Implement sitemaps, robots.txt, humans.txt, and metadata optimization (completed 2026-03-16)

## Phase Details

### Phase 1: Security Hardening
**Goal**: All known security vulnerabilities are closed and production entry points use structured logging
**Depends on**: Nothing (first phase)
**Requirements**: SEC-01, SEC-02, SEC-03, SEC-04, SEC-05, SEC-06, OBS-01
**Success Criteria** (what must be TRUE):
  1. Starting the server without SESSION_SECRET set in production throws an error and refuses to start
  2. Uploading an SVG file via the page builder image upload endpoint returns a 400 error
  3. President privileges are enforced by a database boolean flag, not role name string comparison
  4. Starting the server without CORS_ORIGINS set in production throws an error and refuses to start
  5. User bio, team description, article content, and welfare ticket content are sanitized server-side before storage
**Plans**: 5 plans

Plans:
- [x] 01-01-PLAN.md — Startup env guards (SEC-01, SEC-04): validateProductionEnv() in app.js
- [x] 01-02-PLAN.md — Replace console.log/error with structured logger (OBS-01): server/index.js + discordBot
- [x] 01-03-PLAN.md — SVG upload block + trial rate limit (SEC-02, SEC-05): committee.js + trials.js
- [x] 01-04-PLAN.md — is_president migration + full code sweep (SEC-03): migration 081 + 6 files
- [x] 01-05-PLAN.md — sanitize-html installation + all write paths (SEC-06): sanitize utility + 3 route files

### Phase 2: Validation and Migration Integrity
**Goal**: All route groups validate input with Zod schemas, the database pool is health-checked, and migration file numbering is unambiguous
**Depends on**: Phase 1
**Requirements**: VAL-01, VAL-02, VAL-03, VAL-04, VAL-05, VAL-06, FRAG-01
**Success Criteria** (what must be TRUE):
  1. Sending malformed or missing fields to any auth, committee, scrims, admin, users, or settings endpoint returns a structured 400 validation error
  2. Each route group uses a Zod schema defined at the top of the file (or in a sibling schemas file) rather than inline if-checks
  3. No two migration files share the same numeric prefix — all files in database/migrations/ have unique sequential numbers
  4. The PostgreSQL pool performs a periodic health check and logs a warning if the connection is lost
**Plans**: 6 plans

Plans:
- [x] 02-01-PLAN.md — validate() middleware + Zod install (VAL-01..05 foundation): server/middleware/validate.js
- [x] 02-02-PLAN.md — Migration renaming 008-098 + lint script (FRAG-01): database/migrations/ + scripts/
- [x] 02-03-PLAN.md — Pool health check (VAL-06): server/app.js
- [x] 02-04-PLAN.md — Zod schemas for auth, scrims, users, settings (VAL-01, VAL-03, VAL-05)
- [x] 02-05-PLAN.md — Zod schemas for admin (VAL-04): server/routes/admin.js
- [x] 02-06-PLAN.md — Zod schemas for committee (VAL-02): server/routes/committee.js

### Phase 3: Query Performance
**Goal**: All identified N+1 query loops are replaced with bulk SQL operations and SELECT * is eliminated on hot paths
**Depends on**: Phase 2
**Requirements**: PERF-01, PERF-02, PERF-03, PERF-04, PERF-05
**Success Criteria** (what must be TRUE):
  1. The event reminder cron executes a single JOIN query to fetch all RSVP user IDs rather than one SELECT per reminder
  2. Trial round submission updates all player scores in a single UNNEST bulk UPDATE rather than one UPDATE per player
  3. Trial start notifications are inserted in a single UNNEST bulk INSERT rather than one INSERT per player
  4. Discord role mapping sync updates all mappings in a single bulk UPDATE rather than one UPDATE per mapping
  5. The university profile fetch, auth user fetch, and scrim queries use explicit column lists instead of SELECT *
**Plans**: 6 plans

Plans:
- [x] 03-01-PLAN.md — cronReminders.test.js stub (PERF-01 Wave 0 test)
- [x] 03-02-PLAN.md — Event reminder cron bulk rewrite (PERF-01)
- [x] 03-03-PLAN.md — Trial round + start notification UNNEST rewrites (PERF-02, PERF-03)
- [x] 03-04-PLAN.md — Discord role mapping UNNEST bulk UPDATE (PERF-04)
- [x] 03-05-PLAN.md — SELECT * elimination on hot paths (PERF-05)
- [x] 03-06-PLAN.md — Full suite verification + human sign-off

### Phase 4: Committee Monolith Split
**Goal**: The 7,215-line committee.js is split into focused domain route files with no change to existing API contracts
**Depends on**: Phase 3
**Requirements**: ARCH-01
**Success Criteria** (what must be TRUE):
  1. committee/teams.js, committee/trials.js, committee/events.js, committee/welfare.js, committee/page.js, committee/discord.js, and committee/roles.js exist as separate route files
  2. All committee API endpoints respond identically to before the split (no contract changes)
  3. The backend test suite remains fully green after the split
  4. No single new route file exceeds 1,000 lines
**Plans**: 5 plans

Plans:
- [x] 04-01-PLAN.md — Wave 0: verify committee smoke test coverage baseline (17 tests)
- [x] 04-02-PLAN.md — Wave 1: create members.js, roles.js, teams.js, team-categories.js, tasks.js
- [x] 04-03-PLAN.md — Wave 1: create trials.js, trials-conduct.js, trials-live.js, trials-signups.js
- [x] 04-04-PLAN.md — Wave 2: create page.js, welfare.js, events.js, discord.js + wire thin index + rename discord-integration.js
- [x] 04-05-PLAN.md — Wave 3: final line-count check + full suite + human sign-off

### Phase 5: Frontend Service Layer
**Goal**: All 319 raw fetch calls are replaced with typed service modules in client/src/services/ with consistent error handling
**Depends on**: Phase 4
**Requirements**: ARCH-02
**Success Criteria** (what must be TRUE):
  1. client/src/services/ exists with domain modules (committeeService.ts, scrimsService.ts, teamsService.ts, trialsService.ts, adminService.ts, and others covering all domains)
  2. No component file contains a direct fetch('/api/...') call — all API calls go through service modules
  3. All service functions return typed responses (no untyped fetch Response objects handed to components)
  4. Error handling is consistent across all service calls — a shared parse-error utility handles non-ok responses
**Plans**: 8 plans

Plans:
- [x] 05-01-PLAN.md — Wave 1 foundation: services/api.ts + all 12 domain stubs + trialsSocketService + ESLint config + api.test.ts
- [x] 05-02-PLAN.md — Wave 2: migrate 20 committee/*.tsx callers to committeeService
- [x] 05-03-PLAN.md — Wave 2: migrate 8 committee/page/*.tsx callers to committeePageService
- [x] 05-04-PLAN.md — Wave 3: migrate 17 admin/*.tsx callers to adminService
- [x] 05-05-PLAN.md — Wave 3: migrate public pages + university sections + templates to publicService/templatesService
- [x] 05-06-PLAN.md — Wave 3: migrate UserProfilePage + SettingsPage + Navbar to userService/settingsService/notificationsService
- [x] 05-07-PLAN.md — Wave 3: migrate scrims + auth + teams + trials public + MultiSelectCharacters
- [x] 05-08-PLAN.md — Wave 4: exhaustive verification sweep + human sign-off

### Phase 6: TypeScript Completeness
**Goal**: All frontend files are TypeScript, any types are replaced with explicit interfaces, and the app is protected by an ErrorBoundary
**Depends on**: Phase 5
**Requirements**: ARCH-03, ARCH-04, FRAG-02
**Success Criteria** (what must be TRUE):
  1. App.jsx, Navbar.jsx, Homepage.jsx, SettingsPage.jsx, DashboardPage.jsx, AboutPage.jsx, VerifyEmail.jsx, and AuthSuccess.jsx are .tsx files with typed props and state
  2. No component in client/src/components/templates/ or client/src/components/committee/page/ uses any as a type annotation
  3. An ErrorBoundary component wraps the router in App.tsx — an unhandled component error shows a fallback UI rather than a blank page
**Plans**: 6 plans

Plans:
- [ ] 06-01-PLAN.md — Wave 0: ErrorBoundary test scaffold (FRAG-02 RED tests)
- [ ] 06-02-PLAN.md — Wave 1: ErrorBoundary component + App.jsx → App.tsx (FRAG-02, ARCH-03)
- [ ] 06-03-PLAN.md — Wave 1: JSX → TSX bulk conversion — Navbar, DashboardPage, Homepage, VerifyEmail, AuthSuccess, AboutPage, SettingsPage (ARCH-03)
- [ ] 06-04-PLAN.md — Wave 2: any elimination in templates/ + CustomField/TemplatePayload/TemplateSettings to templatesService.ts (ARCH-04)
- [ ] 06-05-PLAN.md — Wave 2: any elimination in committee/page/ — co-located form interfaces + local team/event types (ARCH-04)
- [ ] 06-06-PLAN.md — Wave 3: full verification sweep + human sign-off (ARCH-03, ARCH-04, FRAG-02)

### Phase 7: Test Coverage
**Goal**: Committee, trials, admin, and Discord route test coverage reaches 60%+, 60%+, 60%+, and 50%+ respectively
**Depends on**: Phase 6
**Requirements**: TEST-01, TEST-02, TEST-03, TEST-04
**Success Criteria** (what must be TRUE):
  1. Running the backend test suite reports committee route statement coverage at or above 60%
  2. Running the backend test suite reports trials route statement coverage at or above 60%
  3. Running the backend test suite reports admin route statement coverage at or above 60%
  4. Running the backend test suite reports Discord route statement coverage at or above 50%
  5. The total backend test count is materially higher than the starting 271 tests
**Plans**: 6 plans

Plans:
- [x] 07-01-PLAN.md — Wave 0: factories.js helpers + discordRoutes.test.js replacement with vi.mock infrastructure (TEST-01..04 foundation)
- [x] 07-02-PLAN.md — Wave 1: committee-members, committee-roles, committee-teams, committee-welfare test files + migrate committeeRoutes.test.js (TEST-01)
- [x] 07-03-PLAN.md — Wave 1: committee-trials, committee-page, committee-events, committee-tasks test files + delete committeeRoutes.test.js (TEST-01)
- [x] 07-04-PLAN.md — Wave 2: extend adminRoutes.test.js — secondary-university, server-logs, university management, committee-role admin endpoints (TEST-03)
- [x] 07-05-PLAN.md — Wave 2: extend trialsRoutes.test.js — signup edge cases, closed session, character mappings (TEST-02, TEST-04 verified)
- [x] 07-06-PLAN.md — Wave 3: full coverage run + gap-filling + human sign-off (TEST-01..04)

### Phase 8: Database Backup System
**Goal**: Platform admins can trigger manual database backups from the admin portal, download the resulting .sql.gz files, and rely on automated daily backups at 3am with 14-day retention and failure email alerts
**Depends on**: Phase 7
**Requirements**: BACKUP-FOUNDATION, BACKUP-API, BACKUP-CRON, BACKUP-UI, BACKUP-VERIFY
**Success Criteria** (what must be TRUE):
  1. Platform admins can trigger a backup from the Admin Portal and download it as a .sql.gz file
  2. The system automatically performs a backup every day at 3am and prunes backups older than 14 days
  3. Backup failures are logged and trigger a high-priority system alert/email
**Plans**: 6 plans

Plans:
- [x] 08-01-PLAN.md — Wave 0 test stubs: backup.js stub + backup.test.js + adminRoutes backup describes
- [x] 08-02-PLAN.md — Migration 102 + full backup.js utility (runPgDump, verifyBackupFile, runBackup)
- [x] 08-03-PLAN.md — Admin API endpoints: GET /backups, GET /disk-status, POST /trigger, GET /:id/download, DELETE /:id
- [x] 08-04-PLAN.md — Cron integration: automated 3am backup + retention pruning + failure email builder
- [x] 08-05-PLAN.md — Admin UI: BackupsManager.tsx + AdminSidebar Backups item + AdminDashboard routing
- [x] 08-06-PLAN.md — Human verification: end-to-end backup flow, download, polling UX

### Phase 9: SEO Enhancement
**Goal**: The platform is discoverable by search engines with optimized metadata, a dynamic sitemap, and standard compliance files (robots.txt, humans.txt)
**Depends on**: Phase 8
**Requirements**: SEO-01, SEO-02, SEO-03
**Success Criteria** (what must be TRUE):
  1. A dynamic `sitemap.xml` is generated and serves all public university and team pages
  2. `robots.txt` and `humans.txt` are present and correctly configured
  3. Meta tags for OpenGraph and Twitter are dynamically set for university and team profiles
**Plans**: 3 plans

Plans:
- [ ] 09-01-PLAN.md — Wave 0 test scaffolds: seoRoutes.test.js + extend ogRoutes.test.js (SEO-01, SEO-02, SEO-03)
- [ ] 09-02-PLAN.md — humans.txt static file + /robots.txt + /sitemap.xml Express routes (SEO-01, SEO-02)
- [ ] 09-03-PLAN.md — OG enhancements: canonical tag, article OG route, dynamic universities OG, trial status OG + human sign-off (SEO-03)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9

| Phase | Plans Complete | Status | Date |
|-------|----------------|--------|------|
| 1     | 5/5            | Complete | 2026-03-16 |
| 2     | 6/6            | Complete | 2026-03-16 |
| 3     | 6/6            | Complete | 2026-03-16 |
| 4     | 5/5            | Complete | 2026-03-16 |
| 5     | 8/8            | Complete | 2026-03-16 |
| 7     | 6/6            | Complete | 2026-03-16 |
| 8     | 6/6            | Complete | 2026-03-16 |
| 9     | 5/5            | Complete | 2026-03-16 |
| 10    | 4/4            | Complete | 2026-04-15 |
| 11    | 6/6            | Complete | 2026-04-16 |
| 12    | 7/7            | Complete | 2026-04-17 |

### Phase 10: Server stats on admin page, investigating discord dm notifications not working, investigating title screen coinciding with the task bar on some displays

**Goal:** Platform admins can view live server health metrics in the admin portal; the Discord notify-unsigned DM uses the correct URL and a bulk query; the homepage hero heading never overlaps the fixed Navbar on any display size.
**Requirements**: TBD
**Depends on:** Phase 9
**Status:** Complete

Plans:
- [x] 10-01-PLAN.md — Wave 0: test stubs — server-stats cases in adminRoutes.test.js + PLATFORM_URL assertion in discordRoutes.test.js
- [x] 10-02-PLAN.md — Wave 1: GET /api/admin/server-stats endpoint + ServerStats.tsx component + AdminDashboard/AdminSidebar wiring
- [x] 10-03-PLAN.md — Wave 1: Discord DM fix (PLATFORM_URL + bulk query + message copy) + Homepage.jsx hero title screen fix
- [x] 10-04-PLAN.md — Wave 2: Full test suite run + human verification checkpoint

### Phase 11: Code Quality & Architecture Cleanup

**Goal:** Eliminate the most impactful technical debt items identified in the April 2026 codebase audit — centralise authorization middleware, standardise error response shapes, and split the 4382-line admin.js monolith into domain sub-routers
**Requirements**: ARCH-ADMIN-SPLIT, ARCH-AUTH-CENTRALISE, ARCH-ERROR-SHAPE, ARCH-DOC
**Depends on:** Phase 10
**Status:** Complete

Plans:
- [x] 11-01-PLAN.md — Wave 0: confirm test baseline (adminRoutes.test.js 60 tests green)
- [x] 11-02-PLAN.md — Wave 1: create sendError utility + auth.js middleware (new files only)
- [x] 11-03-PLAN.md — Wave 1: extract admin sub-routers batch 1 — upload, universities, users, premium, committee, teams, analytics
- [x] 11-04-PLAN.md — Wave 1: extract admin sub-routers batch 2 — characters, templates, backups, support-server, scrims-admin, reverification, changelog
- [x] 11-05-PLAN.md — Wave 2: wire admin/index.js thin index + delete monolith + full suite green
- [x] 11-06-PLAN.md — Wave 3: update auth import sites in discord-integration.js + mail.js + document conventions in AGENTS.MD

### Phase 12: Test Coverage Increase + SQL Indexing Strategy

**Goal:** Raise backend test coverage to 70%+ per-file for all committee sub-routes, trials sub-routes, and admin sub-routers; raise discord-integration.js to 50%+; ship a targeted migration adding the two missing indexes on scrim_match; document the indexing strategy in database/README.md.
**Requirements**: TEST-01, TEST-02, TEST-03, TEST-04, INDEX, DOCS
**Depends on:** Phase 11
**Status:** Complete

Plans:
- [x] 12-01-PLAN.md — Wave 1: scaffolding — factories.js extensions, admin/ test directory + 14 stubs (migrate adminRoutes.test.js), migration 145, README.md indexing section, EXPLAIN ANALYZE annotations
- [x] 12-02-PLAN.md — Wave 2: committee/members.js + committee/meetings.js to 70%+ (TEST-01)
- [x] 12-03-PLAN.md — Wave 2: committee/trials-live.js + committee/trials-signups.js to 70%+ (TEST-01, TEST-02)
- [x] 12-04-PLAN.md — Wave 3: committee/teams.js + roles.js + page.js + trials.js to 70%+ (TEST-01, TEST-02)
- [x] 12-05-PLAN.md — Wave 3: discord-integration.js verify 50%+ + game-servers route tests (TEST-04)
- [x] 12-06-PLAN.md — Wave 4: admin sub-routers — reverification, scrims-admin, support-server + 5 moderate-gap files to 70%+ (TEST-03)
- [x] 12-07-PLAN.md — Wave 5: full suite + coverage gate + migration applied to dev DB + human sign-off (TEST-01..04, INDEX, DOCS)
