# External Integrations

**Analysis Date:** 2026-03-08

## APIs & External Services

**Discord (OAuth + Bot):**
- Discord OAuth 2.0 - Sole authentication mechanism; all users sign in via Discord
  - SDK/Client: `axios` for token exchange, `discord.js` ^14.25.1 for bot
  - Auth: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`
  - API Base: `https://discord.com/api/v10`
  - Scopes requested: `identify guilds`
  - Implementation: `server/routes/auth.js` (OAuth flow), `server/utils/discord.js` (token refresh helpers)
- Discord Bot - Optional server management bot for esports societies
  - Auth: `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`
  - Implementation: `server/services/discordTrialBot.js` (orchestrator), `server/services/discordBot/` (bot core)
  - Features: `trialAutomation.js` (voice/text channels for trials), `voicePresence.js`, `memberSync.js` (role sync), `announcementFeed.js`, `welfareCommands.js`, `committeeCommands.js`
  - Per-university config: `DISCORD_TRIAL_GUILD_MAP`, `DISCORD_TRIAL_CATEGORY_MAP`, `DISCORD_TRIAL_STAGING_VOICE_MAP`, `DISCORD_TRIAL_ANNOUNCE_MAP` (JSON maps keyed by `uni_id`)

**Email (dual provider, SMTP takes priority):**
- SMTP (primary) - Any SMTP provider
  - SDK/Client: `nodemailer` ^7.0.12
  - Auth: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
  - Used if: all three of `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` are set
- Resend (fallback) - Modern transactional email API
  - SDK/Client: `resend` ^6.6.0
  - Auth: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
  - Used if: SMTP not configured and `RESEND_API_KEY` is set
  - Implementation: `server/utils/email.js` (both providers + all email builder functions)
  - Selection logic: SMTP checked first; falls through to Resend; throws if neither configured

**Web Push Notifications:**
- Browser Push (Web Push API / VAPID)
  - SDK/Client: `web-push` ^3.6.7
  - Auth: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
  - Key generation: `npx web-push generate-vapid-keys`
  - Implementation: `server/utils/push.js`
  - Subscriptions stored in `push_subscription` table (endpoint, p256dh, auth keys per user device)
  - Expired subscriptions (HTTP 410/404) auto-removed from DB

## Data Storage

**Databases:**
- PostgreSQL 16 - Primary and only data store
  - Connection: `DATABASE_URL` environment variable
  - Client: `pg` ^8.16.3 (raw SQL via Pool, no ORM)
  - Session store: `connect-pg-simple` using `session` table in same PostgreSQL instance
  - Test DB: separate connection via `TEST_DATABASE_URL` in vitest runs
  - Pool created in `server/app.js`, injected into every request as `req.db`

**File Storage:**
- Local filesystem only (no S3 or CDN)
  - Uploads dir: `server/public/uploads/` (configurable via `UPLOADS_DIR` env var)
  - Logos dir: `server/public/logos/` (configurable via `LOGOS_DIR` env var)
  - Game icons: `server/public/gameicons/` (served at `/public/gameicons/{name}`)
  - Images: `images/` in project root (served at `/images`)
  - In Docker: `app_public_uploads` and `app_public_logos` named volumes persist uploads across deployments
  - Upload handling: `multer` ^2.0.2; max 5MB; images only (jpeg, jpg, png, gif, svg, webp)

**Caching:**
- No dedicated caching layer (no Redis, Memcached)
- Stats endpoint (`/api/stats`) uses in-memory 15-minute TTL cache in the route handler

## Authentication & Identity

**Auth Provider:**
- Discord OAuth 2.0 (custom implementation, no Passport.js)
  - Flow: `GET /api/auth/discord` → Discord → `GET /api/auth/callback` → session
  - Session: PostgreSQL-backed via `express-session` + `connect-pg-simple`, stored in `session` table
  - Cookie: HTTP-only, secure in production, `sameSite: lax`, 90-day rolling expiry
  - Discord tokens (access + refresh) stored encrypted in `User` table; refreshed via `server/utils/discord.js`
  - University membership verified via email domain after Discord login; 6-digit code sent to university email
  - Secondary auth step: `POST /api/auth/send-verification-code` → `POST /api/auth/verify-code`

**Role System:**
- Platform admin: `is_platform_admin` flag on `User` table; enforced by `server/middleware/adminAuth.js`
- Committee roles: stored in `usercommitteerole` table with role name and optional Discord role ID
- Team captains: `captain_id` column on `team` table; helper `requireCaptain` in `server/routes/teams.js`
- All RBAC enforced server-side; client never trusted for permission checks

## Monitoring & Observability

**Structured Logging:**
- Winston ^3.19.0 with daily rotating files
  - Error logs: `server/logs/error-YYYY-MM-DD.log` (30-day retention, gzipped)
  - Combined logs: `server/logs/combined-YYYY-MM-DD.log` (14-day retention, gzipped)
  - Config: `server/utils/logger.js`
- Database log transport: warn+ events written to `server_log` table (`server/utils/dbLogTransport.js`)
  - Auto-pruned after 30 days by cron job (daily at 03:00)
  - Queryable via admin UI at `/api/admin/server-logs`
- Log context helper: `server/utils/logContext.js` — always attaches `userId` + `ip` to structured log entries
- In production: only `warn+` surfaces to stdout (Docker logs); all levels go to file transports

**Error Tracking:**
- No external service (no Sentry, Datadog, etc.)
- Unhandled errors caught by Express error middleware in `server/app.js` and logged via Winston

**Health Check:**
- `GET /api/health` returns `{ status: 'ok' }` — used by Docker Compose healthcheck

## CI/CD & Deployment

**Hosting:**
- Docker container (see `Dockerfile` multi-stage build)
- Docker Compose orchestration (`docker-compose.yml`)
- No specific cloud provider locked in; any Docker-capable host

**CI Pipeline:**
- None configured (no GitHub Actions, CircleCI, etc.)

**Tunnel for Development:**
- `ngrok` ^5.0.0-beta.2 (root devDependency) — used to expose local server for Discord OAuth redirect URI testing
- Allowed hosts in Vite: `.ngrok-free.app`, `.ngrok.io`

## Real-Time Communication

**WebSockets:**
- Socket.IO 4.8.3 server (`server/index.js`) + socket.io-client 4.8.3 (frontend)
- Session middleware shared between Express and Socket.IO (`io.engine.use(sessionMiddleware)`)
- Trial session namespace: `server/sockets/trialSocket.js` — real-time trial management (player movements, board updates)
- CORS on Socket.IO uses same `allowedOrigins` as Express

## Scheduled Jobs

**node-cron ^4.2.1** — two jobs configured in `server/app.js`:
- Every minute: process due event reminders from `event_reminder` table → send in-app notifications + email + push
- Daily at 03:00: prune `server_log` rows older than 30 days

## Open Graph / Social Previews

**Bot Detection Middleware** (`server/app.js`):
- `BOT_UA_RE` regex detects Discord, Twitter, Slack, Facebook, WhatsApp, LinkedIn, Telegram, Apple, Google, Bing, Yandex bots
- Dynamic OG HTML served for: university profiles, trial pages, user profiles, team pages
- Static OG HTML served for: `/universities`, `/trials`, `/scrims`, `/about`, `/templates`
- Real users receive the React SPA; bots receive lightweight HTML with `<meta>` tags only
- `PLATFORM_URL` env var controls canonical URLs; `PLATFORM_OG_IMAGE` controls default OG image

## Environment Configuration

**Required env vars (app will fail without these):**
- `DATABASE_URL` - PostgreSQL connection string
- `SESSION_SECRET` - Express session signing key
- `DISCORD_CLIENT_ID` - Discord application client ID
- `DISCORD_CLIENT_SECRET` - Discord application client secret
- `DISCORD_REDIRECT_URI` - OAuth callback URL (must match Discord app settings)

**Functional but optional:**
- `DISCORD_BOT_TOKEN` + `DISCORD_GUILD_ID` - Discord bot features disabled if absent
- `SMTP_HOST` + `SMTP_USER` + `SMTP_PASS` OR `RESEND_API_KEY` - Email disabled if neither set
- `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` - Push notifications disabled if absent

**Secrets location:**
- `.env` file at project root (not committed; `.env.example` is committed as template)
- In production Docker Compose: environment variables injected from host `.env` via `${VAR}` substitution

## Webhooks & Callbacks

**Incoming:**
- `GET /api/auth/callback` - Discord OAuth 2.0 redirect callback (code exchange)
- No webhook endpoints for external services (no Stripe, no GitHub webhooks, etc.)

**Outgoing:**
- Discord API calls via `axios` (OAuth token exchange, user profile fetch)
- Discord bot events via `discord.js` WebSocket gateway connection
- Email sent via SMTP or Resend HTTP API (fire-and-forget; errors logged, not surfaced to users)
- Web Push sent via VAPID to browser push endpoints (expired subscriptions auto-cleaned)

---

*Integration audit: 2026-03-08*
