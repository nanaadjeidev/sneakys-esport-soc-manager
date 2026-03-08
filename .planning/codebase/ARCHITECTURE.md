# Architecture

**Analysis Date:** 2026-03-08

## Pattern Overview

**Overall:** Monorepo with a Node.js/Express REST API backend + React SPA frontend, served as a single deployment unit. The server serves the built client from `client/dist/` and provides all API routes under `/api/`. Real-time collaboration for trials uses Socket.IO as a separate layer.

**Key Characteristics:**
- Single Express app factory (`server/app.js`) initialises all middleware, routes, and crons in sequence
- PostgreSQL is the sole data store; the db `Pool` instance is attached to every request as `req.db`
- No ORM — all data access is raw parameterised SQL queries written directly in route handlers
- Session-based authentication (PostgreSQL-backed via `connect-pg-simple`), not JWT
- Role-Based Access Control (RBAC) enforced at the middleware layer via `server/middleware/permissions.js`

## Layers

**Entry Point:**
- Purpose: Wire HTTP server, Socket.IO, and the Express app together
- Location: `server/index.js`
- Contains: HTTP server creation, Socket.IO instantiation, trial socket setup
- Depends on: `server/app.js`, `server/sockets/trialSocket.js`
- Used by: Process startup only

**App Factory:**
- Purpose: Create and configure the Express application
- Location: `server/app.js`
- Contains: All middleware registration, route mounting, cron jobs, OG-meta bot handling, static file serving, global error handler
- Depends on: All route files, middleware files, utility files
- Used by: `server/index.js` and test suite (`createApp({ testSessionUserId })`)

**Route Handlers:**
- Purpose: HTTP request handling — validate session, check permissions, query DB, return JSON
- Location: `server/routes/` (14 files: `admin.js`, `auth.js`, `committee.js`, `dashboard.js`, `discord.js`, `notifications.js`, `public.js`, `scrims.js`, `settings.js`, `stats.js`, `teams.js`, `templates.js`, `trials.js`, `users.js`)
- Contains: Business logic inline with DB queries; no separate repository/service layer for most routes
- Depends on: `req.db` (pool), middleware from `server/middleware/`, utilities from `server/utils/`
- Used by: Express router mount points in `server/app.js`

**Middleware:**
- Purpose: Cross-cutting request concerns — authentication, authorisation
- Location: `server/middleware/`
  - `adminAuth.js` — `requirePlatformAdmin` guard + `createAuditLog` helper
  - `permissions.js` — `requirePermission()`, `requirePresident()`, `hasPermission()`, `getUserPermissions()`
- Depends on: `req.db`, `req.session`
- Used by: Route files and `server/app.js`

**Services:**
- Purpose: Long-running external service integrations
- Location: `server/services/`
  - `discordTrialBot.js` — initialises the Discord.js bot
  - `discordBot/` — modular Discord bot features: `announcementFeed.js`, `committeeCommands.js`, `memberSync.js`, `trialAutomation.js`, `voicePresence.js`, `welfareCommands.js`
- Depends on: Discord.js, PostgreSQL pool
- Used by: `server/app.js` (passed through to socket layer)

**Utilities:**
- Purpose: Shared server-side helpers
- Location: `server/utils/`
  - `logger.js` — Winston logger with daily-rotate files + DB transport
  - `dbLogTransport.js` — Winston custom transport → `server_log` table
  - `logContext.js` — `ctx(req, extra)` helper attaches userId + IP to log entries
  - `auditLog.js` — `logCommitteeAction()` writes to `committeeauditlog` table
  - `email.js` — Email dispatch via Resend or Nodemailer SMTP
  - `push.js` — Web Push via `web-push` (VAPID)
  - `discordDm.js` — Sends Discord DMs to users
  - `discord.js` — Discord API helpers
  - `trialHelpers.js` — `transformSignupsToPlayers()`, `buildGameConfig()`, `processRoundRatings()`
  - `trialRating.js` — TrueSkill-based per-role rating updates and match recommendations
  - `trueskill.js` — TrueSkill algorithm implementation
  - `contentFilter.js` — Content moderation helpers
  - `runMigrations.js` — Sequential SQL migration runner (runs on startup in non-test envs)

**Socket Layer:**
- Purpose: Real-time multi-operator trial collaboration
- Location: `server/sockets/trialSocket.js`
- Contains: In-memory state (lobby locks, presence map, match claims, chat history), Socket.IO event handlers, Discord voice presence relay
- Depends on: `server/middleware/permissions.js`, PostgreSQL pool, `discordTrialBot`
- Used by: `server/index.js`

**Frontend — Pages:**
- Purpose: Top-level route components rendered by React Router
- Location: `client/src/pages/` (`AboutPage.jsx`, `DashboardPage.jsx`, `ErrorPage.tsx`, `ScrimsPage.tsx`, `SettingsPage.jsx`, `TeamPage.tsx`, `UniversityPreviewPage.tsx`, `UniversityProfilePage.tsx`, `UserProfilePage.tsx`)
- Depends on: API calls via `fetch`, components from `client/src/components/`
- Used by: `client/src/App.jsx`

**Frontend — Components:**
- Purpose: Reusable UI components organised by domain
- Location: `client/src/components/`
  - `admin/` — Admin dashboard panels (Universities, Users, Teams, Committee, Logs, Templates)
  - `committee/` — Committee dashboard panels (Members, Roles, Trials, Teams, Events, Discord, Welfare, Page Builder)
  - `committee/page/` — University page section config panels
  - `university/sections/` — Public profile section renderers (Hero, TeamsGrid, AchievementList, EventsFeed, RichText, CustomImage, DiscordWidget, DiscordAnnouncements, CommitteeMembers)
  - `scrims/` — Scrim board cards and modals
  - `shared/` — Cross-domain reusables (GameBadge, PremiumBadge, TeamHoverCard, UserHoverCard, MultiSelectCharacters, FocalPointPicker, ShareButton)
  - Root-level components: TrialsPage, TrialSignupPage, Homepage, Navbar, UniversitiesPage, ProtectedRoute, etc.

**Frontend — Contexts:**
- Purpose: Global state shared via React context
- Location: `client/src/contexts/`
  - `AuthContext.tsx` — User session, `useAuth()` hook, `activeUniId` derived state, Discord OAuth login/logout
  - `ThemeContext.tsx` — Theme state exposed as `useTheme()`
  - `DialogContext.tsx` — Global dialog/modal state

**Frontend — Hooks:**
- Purpose: Reusable stateful logic
- Location: `client/src/hooks/`
  - `useTrialSocket.ts` — Socket.IO client connection, all trial event emitters/receivers, lock/claim management

**Frontend — Types:**
- Purpose: Shared TypeScript interfaces
- Location: `client/src/types/`
  - `index.ts` — Trial system types (Player, Team, Lobby, Match, MetricDefinition, etc.)
  - `universityProfile.ts` — Public university profile types (PageConfig, Section, PublicTeam, etc.)
  - `league.ts`, `overwatch.ts`, `valorant.ts`, `siege.ts`, `weapons.ts` — Game-specific types

## Data Flow

**HTTP Request Flow:**

1. Client calls `fetch('/api/...')` with `credentials: 'include'`
2. Express applies global rate limiter, CORS, session middleware
3. `req.db = pool` is attached via middleware
4. Route file handler is invoked; session checked inline (`if (!req.session.userId)`)
5. Permission middleware (`requirePermission`, `requirePresident`, `requirePlatformAdmin`) queries DB to verify access
6. Route handler executes parameterised SQL query via `req.db.query()`
7. JSON response returned: `res.json({ ... })` or `res.status(4xx).json({ error: '...' })`

**Socket.IO (Trials) Flow:**

1. `useTrialSocket` hook connects to `io('/trials')` namespace
2. Socket middleware verifies `req.session.userId` exists
3. Client emits `join-trial` with `{ trialSessionId, uniId }`
4. Server checks `hasPermission()`, adds socket to room `trial:{id}`
5. Updates (lobby-update, match-status-change, round-update) are persisted to DB, then broadcast via `socket.to(room).emit()`
6. Disconnect cleanup releases locks, claims, presence

**Authentication Flow:**

1. User clicks login → `AuthContext.login()` calls `GET /api/auth/discord` → receives OAuth URL
2. Browser redirected to Discord OAuth
3. Discord redirects to `GET /api/auth/callback` → session created with `req.session.userId`
4. New users without `uni_id` are redirected to `/verify-email`
5. `AuthContext` fetches `GET /api/auth/user` on mount to hydrate user state
6. `activeUniId` = `user.active_uni_id ?? user.uni_id` (supports dual enrollment)

**Notification Flow:**

1. Server-side action (welfare ticket, event RSVP, trial update, etc.) writes to `notification` table
2. Optionally calls `sendEmailIfPreferred()` (checks user's email preference, sends via Resend or SMTP)
3. Optionally calls `sendPushToUser()` (sends Web Push via VAPID)
4. Client polls `GET /api/notifications` for in-app badge/list

**Cron Flow:**

- Every minute: `app.js` `setupCron()` queries `event_reminder` for due reminders, sends notification + email + push per RSVP
- Daily at 03:00: Prunes `server_log` rows older than 30 days

## Key Abstractions

**req.db:**
- Purpose: PostgreSQL connection pool attached to every Express request
- Pattern: Inline middleware `app.use((req, _res, next) => { req.db = pool; next(); })`
- Usage: `req.db.query(sql, params)` directly in route handlers — no repository abstraction

**requirePermission(permissionType):**
- Purpose: Express middleware factory that DB-checks a committee permission before allowing a route
- Examples: `server/middleware/permissions.js`
- Pattern: `router.post('/path', requirePermission('manage_teams'), handler)`
- Handles: president auto-elevation, game-scoped permissions, team-scoped permissions

**createApp({ testSessionUserId }):**
- Purpose: Testable Express app factory; injects mock session for tests
- Examples: `server/app.js` — exported function used by all 26 test files
- Pattern: `const { app } = await createApp({ testSessionUserId: 1 })`

**AuthContext / useAuth():**
- Purpose: Single source of truth for authenticated user on the frontend
- Examples: `client/src/contexts/AuthContext.tsx`
- Pattern: All components that need the user call `const { user, activeUniId, isAuthenticated } = useAuth()`

**Section Renderers:**
- Purpose: Polymorphic page section rendering for university public profiles
- Examples: `client/src/components/university/sections/` (9 section types)
- Pattern: `UniversityProfilePage` maps `section.section_type` to the corresponding renderer component

## Entry Points

**Server Process:**
- Location: `server/index.js`
- Triggers: `node server/index.js` or via `run.sh`
- Responsibilities: Create HTTP server, attach Socket.IO, call `createApp()`, listen on PORT

**Client SPA:**
- Location: `client/src/main.jsx`
- Triggers: Browser loads `index.html`, Vite bundles entry
- Responsibilities: Mount React app into DOM

**React Router Root:**
- Location: `client/src/App.jsx`
- Triggers: React render
- Responsibilities: Provide `ThemeProvider`, `AuthProvider`, `DialogProvider` context wrappers; define all client-side routes

## Error Handling

**Strategy:** Centralised global Express error handler in `server/app.js`; inline try/catch in every route with consistent JSON error responses.

**Patterns:**
- Route errors: `try { ... } catch (error) { logger.error(...); res.status(500).json({ error: '...' }); }`
- Multer errors: Caught by global handler, return 400 with specific message
- Auth errors: 401 for unauthenticated, 403 for unauthorised (never 404 to avoid info leak)
- Client-side errors: `ErrorPage.tsx` rendered for `/error/:code` routes; 404 catch-all `Route path="*"`
- Socket errors: `callback?.({ error: '...' })` pattern with structured logger calls

## Cross-Cutting Concerns

**Logging:**
- Winston logger (`server/utils/logger.js`) — daily rotating files: errors 30d, combined 14d
- DB transport (`server/utils/dbLogTransport.js`) — warn+ written to `server_log` table (pruned after 30d)
- All log calls use `logger.info('event.category.action', ctx(req, { ... }))` format
- Context helper: `ctx(req, extra)` from `server/utils/logContext.js` always attaches `userId` + `ip`

**Validation:**
- No shared schema library — input validated inline in route handlers using manual checks and parseInt/parseFloat
- File uploads validated by multer `fileFilter` (extension + mimetype)

**Authentication:**
- Session presence checked inline: `if (!req.session.userId) return res.status(401).json(...)`
- Platform admin guard: `requirePlatformAdmin` middleware in `server/middleware/adminAuth.js`
- Frontend: `ProtectedRoute` component wraps routes needing auth, checks `useAuth()` context

**Audit Logging:**
- Committee actions: `logCommitteeAction()` from `server/utils/auditLog.js` → `committeeauditlog` table
- Platform admin actions: `createAuditLog()` from `server/middleware/adminAuth.js` → `AdminAuditLog` table
- Discord audit: `sendDiscordAuditLog()` from `server/utils/auditLog.js` posts to Discord channel

---

*Architecture analysis: 2026-03-08*
