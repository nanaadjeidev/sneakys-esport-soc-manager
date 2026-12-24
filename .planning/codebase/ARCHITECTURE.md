# Architecture

**Analysis Date:** 2026-04-15

## Pattern Overview

**Overall:** Multi-tier monolith with clear separation between backend API, frontend UI, and real-time systems. Frontend is a React SPA consuming REST API with WebSocket complements for live trial operations. Backend uses Express with domain-scoped routes and middleware-based permission/validation layers.

**Key Characteristics:**
- **Server-side rendering (OG tags):** Express handles SSR for Open Graph metadata to support rich link previews across platforms (Discord, Twitter, etc.)
- **Stateful WebSocket layer:** Real-time trial management via Socket.io for live lobby claims, player presence, match claims
- **Middleware-first request handling:** Zod validation, permission checks, admin auth, and audit logging as pluggable middleware
- **Database-driven authorization:** Permissions pulled from database on every request (no token-based claims)
- **Monolithic routes with domain organization:** Routes grouped by feature domain (committee, admin, trials, etc.) under `/api/{domain}` with university scoping for committee operations

## Layers

**Frontend (React/TypeScript):**
- Purpose: User-facing interactive UI for universities, trials, committees, scrims, teams
- Location: `client/src/`
- Contains: Components, pages, services, contexts, hooks, utilities, types
- Depends on: Backend API (`/api/*`), Socket.io server, static assets
- Used by: Web browsers (desktop, mobile)

**Backend API (Express):**
- Purpose: Data access, business logic, authentication, authorization, file uploads
- Location: `server/`
- Contains: Routes, middleware, services, utilities, database queries
- Depends on: PostgreSQL database, Discord.js SDK, email/push providers, external APIs
- Used by: Frontend, Discord bot, public crawlers (for OG tags)

**Database (PostgreSQL):**
- Purpose: Persistent storage for users, universities, teams, trials, events, committees, etc.
- Location: `database/migrations/`
- Contains: SQL schemas, relationships, constraints
- Depends on: Migrations must be applied in order
- Used by: Backend via pg driver

**Real-time Layer (Socket.io):**
- Purpose: Live synchronization of trial state (player claims, match results, lobby locks)
- Location: `server/sockets/trialSocket.js`
- Contains: In-memory state maps (lobbyLocks, sessionPresence, matchClaims, etc.)
- Depends on: Express session middleware for authentication, PostgreSQL for trial data
- Used by: Trial operators during active sessions

**Discord Integration:**
- Purpose: Bot commands, webhooks, DM notifications, role syncing
- Location: `server/services/discordBot/`, `server/routes/discord-integration.js`
- Contains: Command handlers, event listeners, webhook processing
- Depends on: discord.js SDK, Database
- Used by: Discord servers linked to universities

## Data Flow

**User Login & Session:**

1. User clicks Discord login link → `POST /api/auth/discord` (frontend redirects to Discord OAuth)
2. Discord returns auth code → `GET /api/auth/discord/callback` receives code
3. Backend verifies code with Discord API → fetches user profile, guilds
4. Backend creates/updates User record in database, sets express-session cookie
5. Frontend receives session cookie → calls `GET /api/auth/user` to fetch user details
6. AuthContext stores user globally, subsequent API calls include session cookie

**Trial Creation & Live Operations:**

1. Committee admin creates trial → `POST /api/committee/:uni_id/trials` (validates, inserts TrialSession, TrialRound, LobbyAssignment records)
2. Trial page loads → fetches initial state via `GET /api/committee/:uni_id/trials/:trial_id`
3. Operator joins trial lobby → WebSocket connection established, sends `join_trial` event
4. Socket.io session linked via session middleware (uses express-session to identify user)
5. Player drag-and-drop in UI → emits `lobby_claim` or `release_lobby` events
6. Server in-memory state updated (lobbyLocks map), broadcasts to all connected operators via `state_update`
7. Match completion → `POST /api/committee/:uni_id/trials/:trial_id/matches` submits ratings, updates database
8. TrueSkill algorithm recalculates ratings → rating deltas computed → broadcasted to UI

**Public University Page Loading:**

1. User visits `/university/:url_slug` → Express checks if it's a bot crawling
2. If bot (Discord, Twitter, etc.) detected → SSR endpoint `GET /university/:slug` serves HTML with OG meta tags
3. If human browser → serves index.html, React Router takes over client-side
4. React component calls `GET /api/university/:slug/details` for page data (sections, teams, articles, etc.)
5. Sections render based on type (TeamsVisibility, ArticlesSection, EventsSection, etc.)

**Scrim Scheduling & Matching:**

1. Player creates scrim lobby → `POST /api/scrims` with game, date, description
2. Players join scrim → `POST /api/scrims/:scrim_id/players`
3. When 10 players ready → UI shows "Ready to Create Match" button
4. Click button → `POST /api/scrims/:scrim_id/teams` triggers match formation
5. Server uses ELO/rating data to suggest balanced teams
6. Match link shared → players navigate to match detail page, view results

**State Management:**
- **Frontend:** React Context (AuthContext, ThemeContext, DialogContext, DemoTrialContext) for global state, local component state for UI interactions
- **Backend:** Database (source of truth), in-memory Socket.io state (ephemeral during trial sessions), cron jobs (event reminders, backups)

## Key Abstractions

**Permission Checks (Middleware):**
- Purpose: Verify user has required role/permission before accessing resource
- Examples: `server/middleware/permissions.js`, `server/middleware/adminAuth.js`
- Pattern: Middleware functions attached to routes, query database to get user roles, return 403 if denied

**Service Modules (Client):**
- Purpose: Encapsulate API calls with typed responses, handle error parsing, centralize endpoint definitions
- Examples: `client/src/services/committeeService.ts`, `client/src/services/trialsService.ts`, `client/src/services/userService.ts`
- Pattern: Functions that call `fetch()`, parse response via `parseResponse()` helper, throw custom error classes (AuthError, ValidationError, etc.)

**Route Handlers (Server):**
- Purpose: Receive request, validate input, execute business logic, return JSON response
- Examples: `server/routes/committee/*.js` (sub-routers for each domain)
- Pattern: Express route with validation middleware → async handler → query database → log action → respond

**Contexts (Frontend):**
- Purpose: Provide global state to nested components without prop drilling
- Examples: `client/src/contexts/AuthContext.tsx` provides user + login/logout functions
- Pattern: Create context → Create provider component with useState/useEffect hooks → Export useCustom hook

**Trial Socket Events:**
- Purpose: Real-time sync of trial state across operators
- Examples: `join_trial`, `leave_trial`, `release_lobby`, `lobby_claim`, `match_complete`
- Pattern: Client emits event → server handler validates permissions → updates in-memory state → broadcasts to all in trial

## Entry Points

**Backend Server:**
- Location: `server/index.js`
- Triggers: `npm run dev` or `npm run start` from server directory
- Responsibilities: Create HTTP server, initialize Socket.io, set up cron jobs, start listening on port 3000

**Express App Setup:**
- Location: `server/app.js`
- Triggers: Imported by `index.js` during startup
- Responsibilities: Configure middleware (CORS, session, rate limiting), mount all route handlers, set up error handling, initialize Discord bot

**Frontend Entry:**
- Location: `client/src/main.tsx`
- Triggers: Bundled by Vite, runs in browser
- Responsibilities: Render React App component to DOM, initialize error boundary

**App Routing (Frontend):**
- Location: `client/src/App.tsx`
- Triggers: After React renders, imported by main.tsx
- Responsibilities: Define route structure via React Router, mount provider components (AuthProvider, ThemeProvider, DialogProvider)

## Error Handling

**Strategy:** Layered error responses with graceful degradation. Backend returns structured JSON errors. Frontend catches errors from `parseResponse()` and routes to appropriate UI handlers.

**Patterns:**

**Server Route Errors (Express):**
```javascript
// Validation error caught by middleware
POST /api/users (validation fails) → middleware returns 400 { error: 'field: message' }

// Permission error caught by middleware
GET /api/admin (not admin) → requirePlatformAdmin middleware returns 403 { error: 'Unauthorised' }

// DB error in route handler
try {
  const result = await req.db.query(...);
} catch (err) {
  logger.error('action.type', { error: err.message });
  return res.status(500).json({ error: 'Internal server error' });
}

// Unhandled error → Express error middleware catches and logs
app.use((err, req, res, next) => {
  logger.error('Unhandled Express error', { message, stack, method, url });
  res.status(500).json({ error: 'Internal server error', message: err.message });
});
```

**Client Error Handling (React):**
```typescript
// parseResponse throws custom error based on status
async function parseResponse(res) {
  if (res.status === 401 || res.status === 403) throw new AuthError(message);
  if (res.status === 400 || res.status === 422) throw new ValidationError(message);
  if (res.status === 410) throw new GoneError(message);
  throw new ServerError(message);
}

// Service catches and re-throws
async function fetchTrial(id) {
  const res = await fetch(`/api/trials/${id}`);
  return parseResponse(res); // throws on error
}

// Component catches and renders error UI
try {
  const data = await fetchTrial(id);
} catch (err) {
  if (err instanceof AuthError) redirectToLogin();
  if (err instanceof ValidationError) showValidationMsg();
  if (err instanceof ServerError) showErrorNotification();
}
```

**WebSocket Errors:**
- Socket.io auto-reconnects on connection loss
- Invalid events silently ignored or log warning
- Server validates permission for every socket event before processing

## Cross-Cutting Concerns

**Logging:** 
- Framework: Winston (server), console/Toast (client)
- Approach: Server logs events with structured metadata (event type, user ID, affected resource ID) to daily-rotated files + database table (`server_log`). Frontend console.error/warn for debugging.

**Validation:**
- Framework: Zod (server), runtime checks (client)
- Approach: Server uses Zod schemas in middleware to validate body/params/query before route handler sees it. Client validates form inputs, disabled submit buttons for invalid forms.

**Authentication:**
- Approach: Discord OAuth 2.0 for login. Backend issues express-session cookie on successful auth. Subsequent requests include cookie. For sensitive operations, backend re-verifies user role from database (doesn't trust session claims alone).

**Database Transactions:**
- Approach: Each operation wraps related inserts/updates in explicit transaction where needed (e.g., creating trial includes TrialSession + multiple TrialRound + LobbyAssignment rows)

**Rate Limiting:**
- Framework: express-rate-limit
- Approach: Global limiter on all `/api` routes (100 req/minute per IP). Custom limiters on auth routes (stricter). Tracked by IP with Cloudflare CF-Connecting-IP headers for proxy support.

**Audit Logging:**
- Approach: Admin actions logged via `createAuditLog()` helper → stored in `audit_log` table with adminUserId, actionType, targetUserId/targetUniId, timestamp, IP address

---

*Architecture analysis: 2026-04-15*
