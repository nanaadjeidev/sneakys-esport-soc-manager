# Requirements: Technical Debt Remediation

**Defined:** 2026-03-08
**Core Value:** The codebase becomes secure, consistent, and maintainable enough that new features can be added confidently without compounding existing debt.

## v1 Requirements

### Security

- [ ] **SEC-01**: Session secret startup guard — throw error if SESSION_SECRET is unset in production; remove insecure hardcoded fallback
- [ ] **SEC-02**: SVG removed from allowed upload extensions; existing upload validator updated to reject .svg files
- [ ] **SEC-03**: President privilege check migrated from string comparison to dedicated `is_president` boolean column on `committeerole` table
- [ ] **SEC-04**: CORS startup guard — throw error if CORS_ORIGINS is unset in production environment
- [ ] **SEC-05**: In-memory trial signup rate limiting replaced with DB-backed or express-rate-limit store consistent with rest of app
- [ ] **SEC-06**: Server-side sanitization added for user bio, team description, article content, and welfare ticket content (DOMPurify or sanitize-html)

### Observability

- [ ] **OBS-01**: All console.log/console.error calls in production server files replaced with structured Winston logger calls (server/index.js, discordBot service)

### Validation

- [ ] **VAL-01**: Zod schema validation introduced for `auth` route group — all req.body, req.params, req.query validated at entry
- [ ] **VAL-02**: Zod schema validation introduced for `committee` route group
- [ ] **VAL-03**: Zod schema validation introduced for `scrims` route group
- [ ] **VAL-04**: Zod schema validation introduced for `admin` route group
- [ ] **VAL-05**: Zod schema validation introduced for `users` and `settings` route groups
- [ ] **VAL-06**: PostgreSQL connection pool health check added — periodic ping with reconnect logic

### Architecture

- [ ] **ARCH-01**: `committee.js` split into domain-specific route files: `committee/teams.js`, `committee/trials.js`, `committee/events.js`, `committee/welfare.js`, `committee/page.js`, `committee/discord.js`, `committee/roles.js`
- [x] **ARCH-02**: Frontend API service layer created at `client/src/services/` — all 316 raw fetch calls migrated to typed service modules (committeService, scrimsService, teamsService, trialsService, adminService, etc.)
- [ ] **ARCH-03**: Remaining `.jsx` files converted to `.tsx` with typed props/state interfaces (App.jsx, Navbar.jsx, Homepage.jsx, SettingsPage.jsx, DashboardPage.jsx, AboutPage.jsx, VerifyEmail.jsx, AuthSuccess.jsx)
- [ ] **ARCH-04**: All `any` TypeScript types replaced with explicit interfaces (templates, page builder, team visibility, event modal components)

### Performance

- [ ] **PERF-01**: N+1 fixed in event reminder cron — single JOIN query replaces sequential per-reminder SELECT
- [ ] **PERF-02**: N+1 fixed in trial round scoring — bulk UPDATE via UNNEST replaces per-player loop
- [ ] **PERF-03**: N+1 fixed in trial start notifications — bulk INSERT via UNNEST replaces per-player loop
- [ ] **PERF-04**: N+1 fixed in Discord role mapping sync — bulk UPDATE replaces per-mapping loop
- [ ] **PERF-05**: SELECT * replaced with explicit column lists on hot paths (public.js university fetch, auth.js user fetch, scrims queries)

### Fragility

- [ ] **FRAG-01**: Duplicate migration numbers resolved — conflicting files at 060, 066, 067, 072, 073 renumbered with unique sequential IDs
- [ ] **FRAG-02**: React ErrorBoundary added to App.jsx wrapping all routes — prevents full app crash on unhandled component errors

### Test Coverage

- [ ] **TEST-01**: Committee route test coverage raised from 19% to 60%+ (trial management, welfare, team categories, page builder, handover)
- [ ] **TEST-02**: Trials route test coverage raised from 31% to 60%+ (signup with custom fields, rate limiting, character endpoints)
- [ ] **TEST-03**: Admin route test coverage raised from 38% to 60%+ (premium grant/revoke, secondary university, server log deletion)
- [ ] **TEST-04**: Discord route test coverage raised from 24% to 50%+ (guild sync, notify-unsigned, event import filtering)

## v2 Requirements

### Scalability (Deferred)

- **SCALE-01**: Move in-memory Socket.IO trial state to Redis for multi-instance support
- **SCALE-02**: Move in-memory stats cache to shared store
- **SCALE-03**: Replace in-memory rate limit maps with Redis-backed store

### Frontend Performance (Deferred)

- **PERF-06**: Code splitting with React.lazy / Suspense for large route components
- **PERF-07**: Bundle analysis and chunk optimisation

## Out of Scope

| Feature | Reason |
|---------|--------|
| New user-facing features | Remediation milestone only |
| Full 100% test coverage | Raises floor to defensible levels; perfection deferred |
| Multi-instance / Redis migration | Single-server target; deferred to v2 |
| Mobile-specific refactoring | Already implemented; not a debt item |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| SEC-01 | Phase 1 — Security Hardening | Pending |
| SEC-02 | Phase 1 — Security Hardening | Pending |
| SEC-03 | Phase 1 — Security Hardening | Pending |
| SEC-04 | Phase 1 — Security Hardening | Pending |
| SEC-05 | Phase 1 — Security Hardening | Pending |
| SEC-06 | Phase 1 — Security Hardening | Pending |
| OBS-01 | Phase 1 — Security Hardening | Pending |
| VAL-01 | Phase 2 — Validation and Migration Integrity | Pending |
| VAL-02 | Phase 2 — Validation and Migration Integrity | Pending |
| VAL-03 | Phase 2 — Validation and Migration Integrity | Pending |
| VAL-04 | Phase 2 — Validation and Migration Integrity | Pending |
| VAL-05 | Phase 2 — Validation and Migration Integrity | Pending |
| VAL-06 | Phase 2 — Validation and Migration Integrity | Pending |
| FRAG-01 | Phase 2 — Validation and Migration Integrity | Pending |
| PERF-01 | Phase 3 — Query Performance | Pending |
| PERF-02 | Phase 3 — Query Performance | Pending |
| PERF-03 | Phase 3 — Query Performance | Pending |
| PERF-04 | Phase 3 — Query Performance | Pending |
| PERF-05 | Phase 3 — Query Performance | Pending |
| ARCH-01 | Phase 4 — Committee Monolith Split | Pending |
| ARCH-02 | Phase 5 — Frontend Service Layer | Complete |
| ARCH-03 | Phase 6 — TypeScript Completeness | Pending |
| ARCH-04 | Phase 6 — TypeScript Completeness | Pending |
| FRAG-02 | Phase 6 — TypeScript Completeness | Pending |
| TEST-01 | Phase 7 — Test Coverage | Pending |
| TEST-02 | Phase 7 — Test Coverage | Pending |
| TEST-03 | Phase 7 — Test Coverage | Pending |
| TEST-04 | Phase 7 — Test Coverage | Pending |

**Coverage:**
- v1 requirements: 27 total
- Mapped to phases: 27
- Unmapped: 0

---
*Requirements defined: 2026-03-08*
*Last updated: 2026-03-08 — roadmap confirmed, phase names added to traceability*
