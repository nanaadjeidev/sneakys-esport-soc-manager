# Sneaky's Esport Soc Manager — Technical Debt Remediation

## What This Is

A systematic remediation milestone for an existing university esports society management platform. The platform is feature-complete but carrying significant technical debt identified in a codebase audit: security vulnerabilities, N+1 query patterns, a 7,215-line route monolith, no API service layer, inconsistent TypeScript coverage, and low test coverage on critical routes.

## Core Value

The codebase becomes secure, consistent, and maintainable enough that new features can be added confidently without compounding existing debt.

## Requirements

### Validated

- ✓ Authentication with Discord OAuth and email/password — existing
- ✓ University profile pages with sections and page builder — existing
- ✓ Trial management with drag-and-drop, scoring, and signups — existing
- ✓ Scrim board with applications, match results, and confirmations — existing
- ✓ Committee management with roles, welfare, events, and announcements — existing
- ✓ Team pages, hover cards, categories, and logos — existing
- ✓ Admin panel with user/university management, premium, server logs — existing
- ✓ Discord bot integration with role sync and notifications — existing
- ✓ Email notifications with preference management — existing
- ✓ Real-time trial lobby via Socket.IO — existing
- ✓ Premium system with banner images and profile customisation — existing
- ✓ Dual enrollment and active university switching — existing

### Active

- [ ] Fix hardcoded session secret fallback (security)
- [ ] Fix SVG upload XSS vector (security)
- [ ] Fix president role string comparison privilege check (security)
- [ ] Add CORS startup guard for production (security)
- [ ] Replace in-memory trial rate limiting with DB-backed rate limit (security)
- [ ] Remove console.log from production entry points (observability)
- [ ] Introduce Zod schema validation across all route groups (reliability)
- [ ] Split committee.js monolith into domain route files (maintainability)
- [ ] Create frontend API service layer — replace 316 raw fetch calls (maintainability)
- [ ] Convert remaining .jsx files to .tsx with typed interfaces (type safety)
- [ ] Replace `any` TypeScript types with explicit interfaces (type safety)
- [ ] Fix N+1 queries in event reminders, trial scoring, trial start notifications, Discord role sync (performance)
- [ ] Replace SELECT * queries with explicit column lists on hot paths (performance)
- [ ] Renumber duplicate migration files (fragility)
- [ ] Add React ErrorBoundary components (resilience)
- [ ] Raise committee route test coverage from 19% toward 60%+ (quality)
- [ ] Raise trials route test coverage from 31% toward 60%+ (quality)
- [ ] Raise admin route test coverage from 38% toward 60%+ (quality)
- [ ] Raise Discord route test coverage from 24% toward 50%+ (quality)
- [ ] Add server-side input sanitization for user bio and rich text fields (security)
- [ ] Add PostgreSQL connection pool health check (reliability)

### Out of Scope

- Multi-instance / Redis migration — deferred, single-server deployment is current target
- New user-facing features — this milestone is remediation only
- Full 100% test coverage — raising to defensible levels is the goal, not perfection
- Frontend code splitting (React.lazy) — low priority, deferred

## Context

- Stack: React 18 + TypeScript + Vite, Express 4 + Node 20, PostgreSQL, Socket.IO, Winston logging
- Codebase map: `.planning/codebase/` (7 documents from 2026-03-08 audit)
- Key concern: `committee.js` is 7,215 lines handling 12+ domains — the highest-risk refactor in this milestone
- Test setup: Vitest, `createTestApp({ testSessionUserId })` helper, `fileParallelism: false`
- Migration pattern: Sequential numbered SQL files in `database/migrations/`; duplicate numbers at 060, 066, 067, 072, 073

## Constraints

- **Compatibility**: No breaking changes to existing API contracts or database schema (additive only)
- **Test suite**: Backend suite must remain green (271 tests passing) throughout all changes
- **Migration safety**: All migration files must use IF NOT EXISTS / IF EXISTS guards
- **No new features**: Scope is strictly remediation — no feature additions during this milestone

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Split committee.js by domain | Monolith is untestable at 7,215 lines; splitting enables targeted coverage | — Pending |
| Zod for schema validation | Consistent with CLAUDE.md requirement; catch-all for input sanitisation | — Pending |
| Service layer via `client/src/services/` | CLAUDE.md mandates centralised API calls; 316 raw fetches are unmaintainable | — Pending |
| Target 60%+ coverage (not 100%) | Raises safety floor without blocking feature work; 100% is a later goal | — Pending |

---
*Last updated: 2026-03-08 after initialization*
