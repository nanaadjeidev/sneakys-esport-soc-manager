# Codebase Structure

**Analysis Date:** 2026-04-15

## Directory Layout

```
project-root/
├── client/                          # React frontend (TypeScript + Vite)
│   ├── src/
│   │   ├── components/              # React components (pages, modals, sections)
│   │   ├── pages/                   # Full-page route components
│   │   ├── services/                # API service modules
│   │   ├── contexts/                # React context providers
│   │   ├── hooks/                   # Custom React hooks
│   │   ├── types/                   # TypeScript types and game data
│   │   ├── utils/                   # Utility functions
│   │   ├── tests/                   # Test files (co-located strategy)
│   │   ├── config/                  # Configuration objects (themes, colors)
│   │   ├── App.tsx                  # Router and provider setup
│   │   ├── main.tsx                 # Entry point
│   │   └── index.css                # Tailwind CSS imports
│   ├── public/                      # Static assets (fonts, images)
│   ├── dist/                        # Build output (generated)
│   ├── package.json                 # Dependencies and scripts
│   ├── vite.config.js               # Vite + test config
│   └── tsconfig.json                # TypeScript config
│
├── server/                          # Express backend (JavaScript)
│   ├── routes/
│   │   ├── committee/               # Committee domain routes (sub-routers)
│   │   ├── admin.js                 # Admin dashboard routes
│   │   ├── auth.js                  # Login, logout, session routes
│   │   ├── public.js                # Public university/team/user endpoints
│   │   ├── trials.js                # Trial signup/roster endpoints
│   │   ├── committee.js             # Committee router index (mounts sub-routers)
│   │   ├── scrims.js                # Scrim board endpoints
│   │   ├── teams.js                 # Team management endpoints
│   │   ├── discord-integration.js   # Discord webhook/command processing
│   │   ├── users.js                 # User profile/settings endpoints
│   │   ├── notifications.js         # Notification endpoints
│   │   ├── dashboard.js             # Dashboard data endpoints
│   │   ├── settings.js              # Platform settings endpoints
│   │   ├── stats.js                 # Statistics/analytics endpoints
│   │   ├── changelog.js             # Changelog endpoints
│   │   ├── errors.js                # Error reporting endpoints
│   │   └── templates.js             # Template management endpoints
│   │
│   ├── middleware/
│   │   ├── adminAuth.js             # Platform admin verification + audit logging
│   │   ├── permissions.js           # Committee role/permission checks
│   │   └── validate.js              # Zod schema validation factory
│   │
│   ├── services/
│   │   ├── discordBot/              # Discord bot implementation
│   │   │   ├── features/            # Command and event handlers
│   │   │   └── ...
│   │   └── discordTrialBot.js       # Trial-specific Discord integration
│   │
│   ├── sockets/
│   │   └── trialSocket.js           # Socket.io event handlers for live trials
│   │
│   ├── utils/
│   │   ├── email.js                 # Email template builders (Resend)
│   │   ├── push.js                  # Web push notifications
│   │   ├── discord.js               # Discord API helpers
│   │   ├── auditLog.js              # Audit log creation
│   │   ├── trialHelpers.js          # Trial business logic (seeding, rating)
│   │   ├── trialRating.js           # TrueSkill rating algorithm
│   │   ├── logger.js                # Winston logger setup
│   │   ├── dbLogTransport.js        # Winston transport to database
│   │   ├── backup.js                # Database backup utilities
│   │   ├── runMigrations.js         # Migration runner
│   │   ├── logContext.js            # Request context helpers
│   │   ├── trueskill.js             # TrueSkill math utilities
│   │   ├── contentFilter.js         # Content moderation helpers
│   │   ├── sanitize.js              # HTML sanitization
│   │   └── universityEmailDomains.js # Email domain verification
│   │
│   ├── tests/
│   │   ├── app/                     # Route handler tests
│   │   ├── app/committee/           # Committee-specific route tests
│   │   ├── middleware/              # Middleware tests
│   │   ├── helpers/                 # Test utilities (db setup, app factory)
│   │   └── utils/                   # Utility function tests
│   │
│   ├── logs/                        # Log output (generated at runtime)
│   ├── data/                        # Game character/player data JSON files
│   ├── public/                      # Static assets served by Express
│   ├── backups/                     # Database backups (generated)
│   ├── coverage/                    # Test coverage reports (generated)
│   ├── app.js                       # Express app setup and middleware config
│   ├── index.js                     # Server entry point
│   ├── package.json                 # Dependencies and test scripts
│   └── vitest.config.js             # Test runner config
│
├── database/
│   ├── migrations/                  # Numbered SQL migration files (001_*.sql)
│   └── seeds/                       # Optional seed data
│
├── .planning/
│   ├── codebase/                    # Codebase analysis documents
│   ├── phases/                      # Implementation phase plans
│   └── config.json                  # Planning configuration
│
├── docs/                            # User-facing documentation
├── images/                          # Repository images (README, etc.)
├── data/                            # Game data files (champions, agents, etc.)
├── .github/workflows/               # CI/CD pipeline definitions
├── .env.example                     # Example environment variables
├── package.json                     # Monorepo scripts
├── ROUTES.md                        # API endpoint documentation
├── PATCHNOTES.md                    # User-facing changelog
├── STORYBOARD.MD                    # Product timeline and features
├── VERSION                          # Current version number
└── README.md                        # Project documentation
```

## Directory Purposes

**client/src/components/:**
- Purpose: Reusable and page components for UI
- Contains: React components (.tsx files), modals, form components, sections
- Key files: `TrialsPage.tsx` (trial management UI), `AdminDashboard.tsx`, `CommitteeDashboard.tsx`, `UniversitiesPage.tsx`
- Structure: Top-level pages, subdirectories for domains (`admin/`, `committee/`, `university/`)

**client/src/pages/:**
- Purpose: Full-page route components, one per major URL pattern
- Contains: Page components like `DashboardPage.tsx`, `TeamPage.tsx`, `SettingsPage.tsx`
- Key files: `UniversityProfilePage.tsx` (university detail with sub-tabs), `UserProfilePage.tsx` (user detail)

**client/src/services/:**
- Purpose: Centralize all API calls, handle response parsing and error mapping
- Contains: TypeScript service modules, one per API domain
- Key files: 
  - `committeeService.ts` (all committee endpoints)
  - `adminService.ts` (admin dashboard endpoints)
  - `userService.ts` (user profile/settings)
  - `publicService.ts` (public university/team data)
  - `trialsService.ts` (trial endpoints)
  - `api.ts` (error classes and parseResponse helper)

**client/src/contexts/:**
- Purpose: Global state management via React Context
- Contains: Context creators and provider components
- Key files:
  - `AuthContext.tsx` (user auth state, login/logout)
  - `ThemeContext.tsx` (light/dark theme toggle)
  - `DialogContext.tsx` (modal/dialog management)
  - `DemoTrialContext.tsx` (demo trial walkthrough state)

**client/src/hooks/:**
- Purpose: Custom React hooks for reusable logic
- Contains: `useTrialSocket.ts` (Socket.io connection), `useTheme.ts`, etc.

**client/src/types/:**
- Purpose: TypeScript types and game data arrays
- Contains: Interface definitions and static data (champions, agents, weapons)
- Key files: `index.ts` (main type exports), `overwatch.ts`, `valorant.ts`, `league.ts` (game-specific types)

**server/routes/:domain/:**
- Purpose: Route handlers grouped by feature domain
- Contains: Express routers, one file or sub-router per domain
- Key files:
  - `committee/members.js` (committee member CRUD)
  - `committee/teams.js` (committee team management)
  - `committee/trials.js` (trial creation/configuration)
  - `committee/trials-conduct.js` (during-trial operations)
  - `committee/trials-live.js` (live trial state)
  - `admin.js` (admin dashboard, user management, university management)
  - `public.js` (public university pages, team pages, user profiles)

**server/middleware/:**
- Purpose: Request validation and permission/auth checks
- Contains: Middleware factories and functions
- Key files:
  - `validate.js` (Zod schema validation)
  - `adminAuth.js` (platform admin check)
  - `permissions.js` (committee role checks)

**server/utils/:function/:**
- Purpose: Business logic and utilities not tied to HTTP
- Contains: Helper functions, algorithms, external service integrations
- Key files:
  - `trialHelpers.js` (trial creation, seeding logic)
  - `trialRating.js` (TrueSkill rating calculations)
  - `email.js` (email template builders)
  - `logger.js` (Winston logging setup)
  - `auditLog.js` (audit log creation)

**server/tests/:**
- Purpose: Test files for route handlers, middleware, utilities
- Contains: Vitest test files (.test.js)
- Structure mirrors source: `tests/app/` for routes, `tests/middleware/` for middleware, `tests/helpers/` for test utilities

**database/migrations/:**
- Purpose: SQL schema changes in chronological order
- Contains: Numbered migration files (e.g., `001_initial_schema.sql`, `104_create_trial_live_tables.sql`)
- Key invariant: Migrations must be applied in ascending order, use IF NOT EXISTS guards

## Key File Locations

**Entry Points:**
- `server/index.js` - Server startup, creates HTTP + Socket.io servers
- `server/app.js` - Express app configuration, middleware setup, route mounting
- `client/src/main.tsx` - React entry point, renders App to DOM
- `client/src/App.tsx` - Router setup, provider composition

**Configuration:**
- `server/app.js` - Game configs, OG page templates, cron schedule, rate limits
- `client/vite.config.js` - Build config, test config, proxy settings
- `client/tsconfig.json` - TypeScript compiler options

**Core Logic:**
- `server/utils/trialHelpers.js` - Trial creation, seeding, match recording
- `server/utils/trialRating.js` - TrueSkill algorithm, rating deltas
- `client/components/TrialsPage.tsx` - Trial UI with drag-and-drop, real-time sync
- `server/sockets/trialSocket.js` - WebSocket event handlers for live trials

**Testing:**
- `server/tests/helpers/app.js` - `createTestApp()` factory for integration tests
- `server/tests/helpers/db.js` - Database setup and cleanup
- `client/src/tests/setup.ts` - Vitest configuration

## Naming Conventions

**Files:**
- Routes: `camelCase.js` for Express route modules (e.g., `admin.js`, `trials.js`)
- Utils: `camelCase.js` for utility modules (e.g., `logger.js`, `email.js`)
- Components: `PascalCase.tsx` for React components (e.g., `TrialsPage.tsx`, `PlayerCard.tsx`)
- Services: `camelCase.ts` for API service modules (e.g., `committeeService.ts`)
- Tests: `camelCase.test.js` or `camelCase.test.ts` for test files
- Migrations: `NNN_snake_case.sql` where NNN is zero-padded number (e.g., `001_initial_schema.sql`, `104_create_trial_live_tables.sql`)

**Directories:**
- Route domains: `snake_case/` for sub-routers (e.g., `committee/`, `discordBot/`)
- Components: `PascalCase/` for component directories (e.g., `admin/`, `committee/`)
- Utilities: `camelCase/` for utility directories (e.g., not used; files are top-level in `utils/`)

**Functions:**
- Routes: `const router = express.Router(); router.get('/path', (req, res) => {})`
- Middleware: `export const middlewareName = (req, res, next) => {}`
- Utilities: `export function functionName(arg) {}` or `export const functionName = (arg) => {}`
- Components: `const ComponentName: React.FC<Props> = (props) => {}`

**Variables:**
- Styles/classes: `className={` with Tailwind utilities and conditional strings
- State: `const [stateName, setStateName] = useState(initial)`
- DOM refs: `const nodeRef = useRef(null)` or `const { setNodeRef } = useDroppable()`

**Types:**
- Interfaces: `PascalCaseInterface` (e.g., `CommitteePermissions`, `AuthUser`)
- Enums: `PascalCaseEnum` for type-safe constants
- Unions: `'value1' | 'value2'` for literal strings representing states

## Where to Add New Code

**New Feature (UI + API):**

1. **Backend route:** `server/routes/{domain}/{feature}.js`
   - Create Express router
   - Mount in `server/routes/committee.js` or `server/app.js`
   - Test in `server/tests/app/{domain}/{feature}.test.js`

2. **Frontend service:** `client/src/services/{domain}Service.ts`
   - Add typed API functions
   - Export interfaces for responses

3. **Frontend component:** `client/src/components/{Domain}/{FeatureName}.tsx`
   - Consume service module via async function calls
   - Use AuthContext, ThemeContext, DialogContext as needed
   - Add test in `client/src/tests/components/{featureName}.test.tsx`

4. **Database:** `database/migrations/{next_NNN}_description.sql`
   - Add table/columns with IF NOT EXISTS
   - Reference migration number in MEMORY.md after applied

**New Committee Sub-domain (e.g., welfare, events):**

1. Create `server/routes/committee/{feature}.js`
2. Export Express router, use `req.params.uni_id` for university scope
3. Use middleware for permission checks: `router.use(requirePermission('feature.view'))`
4. Mount in `server/routes/committee.js` with `router.use('/:uni_id', featureRouter)`

**New Component (Reusable):**

1. Create `client/src/components/shared/{ComponentName}.tsx`
2. Accept props for flexibility, avoid hard-coded values
3. Use composition: break large components into smaller ones
4. Add tests if logic is non-trivial

**New Utility (Shared):**

1. For server logic: `server/utils/{functionName}.js`
2. For client logic: `client/src/utils/{functionName}.ts`
3. Export named functions, avoid default exports
4. Add JSDoc comments

**New Game Integration:**

1. Add game data JSON to `data/{gameName}_*.json` or `server/data/{gameName}_*.json`
2. Reference in `server/app.js` `getGameConfig()` function
3. Add character/weapon data to `client/src/types/{gameName}.ts`
4. Update trials/scrims UI to handle new game

**New Admin Report/Dashboard Page:**

1. Create `client/src/pages/AdminReportPage.tsx`
2. Create admin API endpoint `server/routes/admin.js` POST route
3. Add service function `client/src/services/adminService.ts`
4. Route in `client/src/App.tsx` under ProtectedRoute with admin check

## Special Directories

**logs/:**
- Purpose: Runtime application logs
- Generated: Yes (created by Winston logger)
- Committed: No (git-ignored)
- Contents: Daily-rotated files (error-YYYY-MM-DD.log, combined-YYYY-MM-DD.log)

**client/dist/:**
- Purpose: Vite build output (minified JavaScript, CSS, assets)
- Generated: Yes (run `npm run build` in client directory)
- Committed: No (git-ignored)
- Served: By Express as static fallback for SPA routing

**server/coverage/:**
- Purpose: Vitest coverage reports
- Generated: Yes (run `npm run coverage`)
- Committed: No (git-ignored)

**server/backups/:**
- Purpose: Database backup files
- Generated: Yes (via cron job or manual admin trigger)
- Committed: No (git-ignored)

**public/uploads/:**
- Purpose: User-uploaded files (team logos, avatars, etc.)
- Generated: Yes (via POST endpoints with multer)
- Committed: No (git-ignored, stored on persistent volume in production)

---

*Structure analysis: 2026-04-15*
