# Codebase Structure

**Analysis Date:** 2026-03-08

## Directory Layout

```
sneakys-esport-soc-manager/
├── client/                     # React SPA (Vite + TypeScript + Tailwind)
│   ├── public/                 # Static assets served by Vite
│   │   ├── fonts/              # Web fonts (Splatoon1.otf, etc.)
│   │   └── images/             # Game rank/character images (local copies)
│   └── src/
│       ├── App.jsx             # Root React component, all client-side routes
│       ├── main.jsx            # Vite entry point — mounts React app
│       ├── index.css           # Global Tailwind imports + custom CSS
│       ├── components/         # UI components organised by domain
│       │   ├── admin/          # Admin dashboard panels
│       │   │   └── shared/     # AdminSidebar
│       │   ├── committee/      # Committee dashboard panels
│       │   │   └── page/       # University page section config sub-panels
│       │   ├── scrims/         # Scrim board cards and modals
│       │   ├── shared/         # Cross-domain reusable components
│       │   ├── templates/      # Trial template board
│       │   └── university/
│       │       └── sections/   # Public profile section renderers (9 types)
│       ├── config/             # Static config objects (not env vars)
│       │   ├── homeTheme.js    # Colour/style constants for admin/committee UI
│       │   └── theme.ts        # Theme type definitions
│       ├── contexts/           # React context providers
│       ├── hooks/              # Custom React hooks
│       ├── pages/              # Top-level page components (route targets)
│       ├── tests/              # Frontend test files (Vitest + jsdom)
│       │   ├── components/     # Component tests
│       │   └── utils/          # Utility function tests
│       ├── types/              # Shared TypeScript interfaces
│       └── utils/              # Client-side utility functions
├── server/                     # Node.js/Express API server
│   ├── index.js                # Process entry: HTTP server + Socket.IO
│   ├── app.js                  # Express app factory (createApp)
│   ├── middleware/             # Express middleware
│   │   ├── adminAuth.js        # requirePlatformAdmin + createAuditLog
│   │   └── permissions.js      # requirePermission, requirePresident, hasPermission
│   ├── routes/                 # Route handlers (one file per domain)
│   ├── services/               # Long-running external service clients
│   │   ├── discordTrialBot.js  # Discord.js bot initialisation
│   │   └── discordBot/         # Modular Discord bot features
│   │       └── features/       # announcementFeed, memberSync, trialAutomation, voicePresence, etc.
│   ├── sockets/                # Socket.IO namespaces
│   │   └── trialSocket.js      # /trials namespace — real-time trial collaboration
│   ├── utils/                  # Shared server utilities
│   ├── data/                   # JSON player data files per game (splatoon_players.json, etc.)
│   ├── public/                 # Files served at /public/*
│   │   ├── uploads/            # User-uploaded images (can be overridden by UPLOADS_DIR env)
│   │   ├── logos/              # University logos (can be overridden by LOGOS_DIR env)
│   │   └── gameicons/          # Game icon images served at /public/gameicons/{name}
│   ├── logs/                   # Winston log files (daily rotating, gitignored)
│   └── tests/                  # Backend test files (Vitest)
├── database/
│   ├── migrations/             # Sequential SQL migration files (001–080+)
│   └── scripts/                # One-off DB utility scripts
├── data/                       # Shared game data JSON (valorant_agents.json, etc.)
├── images/                     # Shared game icon images served at /images/*
│   └── icons/                  # Per-game icon subdirectories
├── docs/                       # Internal documentation
├── scripts/                    # CLI utility scripts (seedTrial, etc.)
├── scrapers/                   # Data scraper scripts (game asset fetchers)
├── pixel-agents/               # Pixel art agent assets
├── docker-compose.yml          # Local dev PostgreSQL container definition
├── Dockerfile                  # Production Docker image
├── docker-entrypoint.sh        # Docker startup script
├── run.sh                      # Local dev server start script
└── package.json                # Root-level scripts (if any)
```

## Directory Purposes

**`client/src/components/admin/`:**
- Purpose: Admin-only dashboard panels, each managing a platform-wide resource
- Contains: `AdminDashboard.tsx` (route-based sub-routing), `AdminOverview.tsx`, `UniversitiesManager.tsx`, `UsersManager.tsx`, `TeamsManager.tsx`, `CommitteeManager.tsx`, `AuditLogs.tsx`, `ServerLogs.tsx`, `TemplatesManager.tsx`, `ReportsManager.tsx`
- Key files: `AdminDashboard.tsx`, `shared/AdminSidebar.tsx`

**`client/src/components/committee/`:**
- Purpose: Committee member dashboard — manages university-level resources
- Contains: Tab-based dashboard panels for members, roles, trials, teams, events, discord, welfare, audit, page builder
- Key files: `CommitteeDashboard.tsx` (tab state machine), `CommitteeSidebar.tsx`, `UniversityPageManager.tsx`, `TrialsManagement.tsx`

**`client/src/components/committee/page/`:**
- Purpose: Sub-panels for the university page builder (section config editors)
- Contains: Section-specific configuration forms used inside `UniversityPageManager.tsx`

**`client/src/components/university/sections/`:**
- Purpose: Public-facing section renderers for the dynamic university profile page
- Contains: One file per `section_type` value (`hero`, `teams_grid`, `achievement_list`, `events_feed`, `rich_text`, `custom_image`, `discord_widget`, `discord_announcements`, `committee_grid`)
- Key files: `HeroSection.tsx`, `TeamsGridSection.tsx`, `AchievementListSection.tsx`

**`client/src/components/shared/`:**
- Purpose: Reusable components with no domain ownership
- Contains: `GameBadge.tsx`, `PremiumBadge.tsx`, `TeamHoverCard.tsx`, `UserHoverCard.tsx`, `MultiSelectCharacters.tsx`, `FocalPointPicker.tsx`, `ShareButton.tsx`

**`client/src/pages/`:**
- Purpose: Top-level page components mounted directly by React Router
- Contains: `UniversityProfilePage.tsx`, `UserProfilePage.tsx`, `TeamPage.tsx`, `ScrimsPage.tsx`, `DashboardPage.jsx`, `SettingsPage.jsx`, `AboutPage.jsx`, `ErrorPage.tsx`, `UniversityPreviewPage.tsx`

**`client/src/contexts/`:**
- Purpose: React context providers wrapping the entire app
- Contains: `AuthContext.tsx` (auth state + Discord OAuth), `ThemeContext.tsx` (theme toggle), `DialogContext.tsx` (global modals)

**`client/src/types/`:**
- Purpose: TypeScript interfaces shared across multiple components
- Contains: `index.ts` (trial system: Player, Team, Lobby, Match, MetricDefinition), `universityProfile.ts` (PageConfig, Section types, PublicTeam)

**`server/routes/`:**
- Purpose: One Express router per domain — each file exports a router mounted in `app.js`
- Contains: `admin.js`, `auth.js`, `committee.js`, `dashboard.js`, `discord.js`, `notifications.js`, `public.js`, `scrims.js`, `settings.js`, `stats.js`, `teams.js`, `templates.js`, `trials.js`, `users.js`

**`server/utils/`:**
- Purpose: Pure utility modules imported by route handlers
- Contains: `logger.js`, `dbLogTransport.js`, `logContext.js`, `auditLog.js`, `email.js`, `push.js`, `discordDm.js`, `discord.js`, `trialHelpers.js`, `trialRating.js`, `trueskill.js`, `contentFilter.js`, `runMigrations.js`

**`server/services/discordBot/features/`:**
- Purpose: Modular Discord bot capabilities, each as an independent feature module
- Contains: `announcementFeed.js`, `committeeCommands.js`, `memberSync.js`, `trialAutomation.js`, `voicePresence.js`, `welfareCommands.js`

**`database/migrations/`:**
- Purpose: Sequential SQL migration files applied by `server/utils/runMigrations.js` on startup
- Contains: Files named `NNN_description.sql` starting at `001`. Current highest: `080`
- Key note: Always use `IF NOT EXISTS` / `IF EXISTS` guards. Run manually after writing.

## Key File Locations

**Entry Points:**
- `server/index.js`: Node.js process entry — creates HTTP server + Socket.IO
- `client/src/main.jsx`: Vite/React entry — mounts `<App />`
- `client/src/App.jsx`: All client-side routes + top-level context providers

**Configuration:**
- `server/app.js`: All Express middleware, route mounts, cron setup — the authoritative wiring file
- `client/src/config/homeTheme.js`: Colour constants used by admin and committee components
- `client/vite.config.*`: Vite build configuration
- `server/vitest.config.js`: Backend test configuration (`fileParallelism: false`)

**Core Auth:**
- `server/routes/auth.js`: Discord OAuth callback, session creation, email verification
- `server/middleware/adminAuth.js`: Platform admin guard
- `server/middleware/permissions.js`: Committee permission RBAC
- `client/src/contexts/AuthContext.tsx`: Frontend auth state
- `client/src/components/ProtectedRoute.tsx`: Client-side route guard

**Trial System:**
- `server/routes/trials.js`: REST endpoints for trial sessions and signups
- `server/routes/committee.js`: Committee-side trial management endpoints
- `server/sockets/trialSocket.js`: Real-time socket events for active trials
- `server/utils/trialHelpers.js`: `transformSignupsToPlayers()`, `buildGameConfig()`
- `server/utils/trialRating.js`: TrueSkill rating updates + match recommendations
- `server/utils/trueskill.js`: Core TrueSkill algorithm
- `client/src/hooks/useTrialSocket.ts`: Client socket connection hook
- `client/src/components/TrialsPage.tsx`: Live trial organiser UI

**University Profiles:**
- `server/routes/public.js`: All public-read university profile endpoints
- `client/src/pages/UniversityProfilePage.tsx`: Public profile page with tab detection
- `client/src/components/university/sections/`: Section renderers (9 files)
- `client/src/components/committee/UniversityPageManager.tsx`: Page builder UI
- `client/src/types/universityProfile.ts`: Shared types for all profile data

**Notifications:**
- `server/routes/notifications.js`: In-app notification CRUD + push subscription
- `server/utils/email.js`: Email sending via Resend or Nodemailer SMTP
- `server/utils/push.js`: Web Push via VAPID

**Testing:**
- `server/tests/`: Backend Vitest tests (26 files, 271 tests)
- `client/src/tests/`: Frontend Vitest tests (97 tests, 100% coverage enforced)

## Naming Conventions

**Files:**
- React components: `PascalCase.tsx` or `PascalCase.jsx` (e.g., `CommitteeDashboard.tsx`)
- Server routes: `camelCase.js` (e.g., `committee.js`, `scrims.js`)
- Server utilities: `camelCase.js` (e.g., `trialHelpers.js`, `logContext.js`)
- Database migrations: `NNN_snake_case.sql` (e.g., `072_trial_session_character_mappings.sql`)
- Types: `camelCase.ts` (e.g., `universityProfile.ts`, `index.ts`)

**Directories:**
- Frontend components: `camelCase/` (e.g., `admin/`, `committee/`, `shared/`)
- Backend: `camelCase/` (e.g., `routes/`, `middleware/`, `utils/`, `services/`)

**Database:**
- Tables: `PascalCase` for primary entities (`User`, `University`, `TrialSession`)
- Tables: `lowercase` for some secondary tables (`notification`, `team`, `session`)
- Columns: `snake_case` throughout

**API Routes:**
- Pattern: `/api/{domain}/{:id?}/{action?}`
- Examples: `/api/committee/:uni_id/trials`, `/api/scrims/board/:id/apply`, `/api/admin/users/:id/premium`

## Where to Add New Code

**New API feature (committee-scoped):**
- Route handler: `server/routes/committee.js` — add to existing router
- If large enough to warrant its own file: create `server/routes/{feature}.js` and mount in `server/app.js`
- Permission guard: use `requirePermission('permission_name')` from `server/middleware/permissions.js`
- DB changes: new migration file `database/migrations/NNN_description.sql` (next is 081)

**New API feature (public read):**
- Route handler: `server/routes/public.js`

**New admin endpoint:**
- Route handler: `server/routes/admin.js`
- Always protected by `requirePlatformAdmin` (applied at mount point in `app.js`)

**New frontend page:**
- Implementation: `client/src/pages/NewPage.tsx`
- Register route: `client/src/App.jsx`
- If auth-required: wrap with `<ProtectedRoute>` in `App.jsx`

**New committee panel/tab:**
- Implementation: `client/src/components/committee/NewPanel.tsx`
- Register: add tab to `CommitteeDashboard.tsx` tab state machine, add to `CommitteeSidebar.tsx`

**New admin panel:**
- Implementation: `client/src/components/admin/NewPanel.tsx`
- Register: add `<Route>` in `AdminDashboard.tsx`, add link to `shared/AdminSidebar.tsx`

**New university profile section type:**
- Add to `SectionType` union: `client/src/types/universityProfile.ts`
- Create renderer: `client/src/components/university/sections/NewSection.tsx`
- Register renderer: `client/src/pages/UniversityProfilePage.tsx` section map
- Also register in: `client/src/pages/UniversityPreviewPage.tsx` and `client/src/components/committee/page/PageBuilder.tsx`

**New shared component:**
- Implementation: `client/src/components/shared/ComponentName.tsx`

**Utilities (server):**
- New helper: `server/utils/helperName.js`

**Database migration:**
- File: `database/migrations/081_description.sql` (increment NNN sequentially)
- Always run immediately after writing (see CLAUDE.md for command)
- Always commit migration alongside the code that depends on it

## Special Directories

**`server/logs/`:**
- Purpose: Winston daily rotating log files (`error-YYYY-MM-DD.log`, `combined-YYYY-MM-DD.log`)
- Generated: Yes
- Committed: No (gitignored)

**`client/dist/`:**
- Purpose: Vite production build output, served as static files by Express
- Generated: Yes (`npm run build` in `client/`)
- Committed: No

**`server/public/uploads/`:**
- Purpose: User-uploaded image files (university hero images, user banners, etc.)
- Generated: Yes (runtime uploads)
- Committed: No — can be relocated via `UPLOADS_DIR` env var to persist across deployments

**`server/public/logos/`:**
- Purpose: University logo uploads
- Generated: Yes
- Committed: No — relocatable via `LOGOS_DIR` env var

**`server/public/gameicons/`:**
- Purpose: Game icon images served at `/public/gameicons/{name}`
- Generated: No (committed manually)
- Committed: Yes

**`data/`:**
- Purpose: Game data JSON files (`valorant_agents.json`, `overwatch_heroes.json`, etc.) used by character picker
- Generated: No (maintained manually / via scrapers)
- Committed: Yes

**`database/migrations/`:**
- Purpose: SQL migration files applied in sequence on server startup
- Generated: No
- Committed: Yes — always commit with the code that depends on the schema change

---

*Structure analysis: 2026-03-08*
