# External Integrations

**Analysis Date:** 2026-04-15

## APIs & External Services

**Discord OAuth:**
- Service: Discord OAuth 2.0
- What it's used for: User authentication and authorization
- Implementation: `server/routes/auth.js`, `server/utils/discord.js`
- Auth: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`
- SDK: `discord.js` 14.25.1
- Scope: oauth2, identify guilds

**Discord Trial Bot:**
- Service: Discord.js Bot (separate from OAuth)
- What it's used for: Automated trial management, voice channel provisioning, member sync, welfare commands
- Implementation: `server/services/discordTrialBot.js`, `server/services/discordBot/`
- Auth: `DISCORD_BOT_TOKEN`
- Features:
  - Trial automation (channel creation, staging)
  - Voice presence tracking
  - Member sync
  - Announcement feed
  - Welfare commands
  - Committee commands
  - Support server sync
  - Scrim automation and role management
- Configuration:
  - Per-university guild mapping: `DISCORD_TRIAL_GUILD_MAP`, `DISCORD_TRIAL_CATEGORY_MAP`, `DISCORD_TRIAL_STAGING_VOICE_MAP`, `DISCORD_TRIAL_ANNOUNCE_MAP` (JSON)
  - Sync debounce: `DISCORD_TRIAL_SYNC_DEBOUNCE_MS` (default 1500ms)

**Twitch API:**
- Service: Twitch Helix API
- What it's used for: Checking if university/team Twitch channels are live (university page sections)
- Implementation: `server/routes/public.js` (endpoints for live status checking)
- Auth: `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`
- Endpoint usage: OAuth token endpoint, Streams endpoint
- Optional: Not required for core functionality

**YouTube Data API v3:**
- Service: Google YouTube Data API
- What it's used for: Checking if university/team YouTube channels are live (university page sections)
- Implementation: `server/routes/public.js`
- Auth: `YOUTUBE_API_KEY`
- Endpoints: Channels (by username/handle), Search (live events)
- Optional: Not required for core functionality

## Data Storage

**Primary Database:**
- Type: PostgreSQL 16
- Connection: `DATABASE_URL` environment variable
- Client: `pg` 8.16.3 (node-postgres)
- Session Store: PostgreSQL via `connect-pg-simple` 10.0.0
- Location: Docker service in `docker-compose.yml` (lines 53-74)
- Schema: `database/schema.sql`
- Seeding: `database/seed.sql`
- Migrations: `database/migrations/` (numbered SQL files)
- Tables: University, teams, users, trials, scrims, committees, notifications, settings, etc.

**File Storage:**
- Type: Local filesystem (Docker volumes recommended for production)
- Locations:
  - `/app/server/public/uploads` - User file uploads
  - `/app/server/public/logos` - University and team logos
  - `/app/server/logs` - Application logs (daily rotation)
- Upload Handling: `multer` 2.0.2 middleware

**Caching:**
- Strategy: None explicitly defined
- In-memory: Some data (character weapons, agents) loaded from JSON files (`server/data/`)

## Authentication & Identity

**Auth Provider:**
- Primary: Discord OAuth 2.0
- Implementation: Custom flow in `server/routes/auth.js`
  - OAuth callback at `/auth/callback` redirected from Discord
  - Token validation via `getValidDiscordToken()` in `server/utils/discord.js`
  - Guild membership verification
  - Session creation via express-session + PostgreSQL store

**Session Management:**
- Framework: express-session 1.18.2
- Store: PostgreSQL (`connect-pg-simple`)
- Cookie: Secure, SameSite (configured in `server/app.js`)
- Secret: `SESSION_SECRET` environment variable

**User Resolution:**
- Pending committee invites auto-applied on login (`server/routes/auth.js` lines 18-53)
- Pending team invites auto-applied on login (`server/routes/auth.js` lines 59-80)
- Email-based university affiliation detection (via `findUniversityByEmail()`)
- Discord username used for pending invite matching

## Email Services

**Primary (Fallback):**
- Service: SMTP (generic email provider)
- Provider: User's own SMTP server
- Configuration: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- Client: `nodemailer` 7.0.12
- Implementation: `server/utils/email.js` (lines 1-150+)

**Modern Email API (Preferred):**
- Service: Resend
- Provider: Resend email service
- Configuration: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- Client: `resend` 6.6.0
- Implementation: `server/utils/email.js`
- Used when `RESEND_API_KEY` is configured (takes priority over SMTP)

**Email Features:**
- HTML + plain text conversion for spam filter compliance
- Standard headers: `List-Unsubscribe`, `List-Unsubscribe-Post` (required by Gmail/Yahoo since Feb 2024)
- Email templates for:
  - Event reminders (cron jobs)
  - Backup failure notifications
  - Verification codes
  - Committee invitations
  - Team invitations
- Settings URL: `${PLATFORM_URL}/settings#email-notifications`

## Web Push Notifications

**Service:** Web Push Protocol (VAPID)
- Client: `web-push` 3.6.7
- Configuration: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- Implementation: `server/utils/push.js`
- User Preference: Respects `push_preferences` table for notification type toggles
- Cleanup: Auto-removes expired subscriptions (HTTP 410/404)

## Monitoring & Observability

**Error Tracking:**
- Strategy: Custom logging + database logs
- Not detected: No third-party error tracking (Sentry, Rollbar, etc.)

**Logging:**
- Framework: Winston 3.19.0
- Location: `server/utils/logger.js`
- Output:
  - File: Daily rotation (error, combined logs) in `server/logs/`
  - Console: Only dev mode (or warn+ in production)
- Format: JSON for structured logging
- Database: Optional DbLogTransport writes logs to `server_log` table
- Structured fields: `event`, `userId`, `error`, `duration`, `status`, etc.

**Health Check:**
- Endpoint: `GET /api/health`
- Docker compose: 10s interval, 5s timeout, 5 retries

## CI/CD & Deployment

**Hosting:**
- Strategy: Docker Compose (recommended)
- Runtime: Docker (node:20-alpine)
- Orchestration: `docker-compose.yml`
- Services: app, postgres, pgadmin

**CI Pipeline:**
- Not detected: No GitHub Actions, GitLab CI, or other CI service configured

**Database Initialization:**
- Docker compose: Runs `database/schema.sql` then `database/seed.sql` on postgres service startup
- Migrations: Applied via `server/utils/runMigrations.js` on app startup
- Entry point: `docker-entrypoint.sh` (fixes volume ownership, runs app)

## Environment Configuration

**Required env vars (critical for operation):**
- `DATABASE_URL` - PostgreSQL connection string
- `DISCORD_CLIENT_ID` - OAuth client ID
- `DISCORD_CLIENT_SECRET` - OAuth client secret
- `SESSION_SECRET` - Session encryption key
- `DISCORD_REDIRECT_URI` - OAuth callback URL
- Either `SMTP_*` OR `RESEND_API_KEY` - Email sending

**Optional env vars (feature-dependent):**
- `DISCORD_BOT_TOKEN` - Enables trial automation features
- `DISCORD_TRIAL_GUILD_MAP` - Per-university Discord guild mapping (JSON)
- `DISCORD_TRIAL_CATEGORY_MAP` - Category mappings
- `DISCORD_TRIAL_STAGING_VOICE_MAP` - Staging channel mappings
- `DISCORD_TRIAL_ANNOUNCE_MAP` - Announcement channel mappings
- `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` - Twitch live section
- `YOUTUBE_API_KEY` - YouTube live section
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` - Web push notifications
- `PLATFORM_URL` - Public domain (used in emails, push, Discord DMs)
- `PLATFORM_OG_IMAGE` - OG image for social sharing
- `LOG_LEVEL` - Winston log level (default: info)
- `LOG_REQUESTS` - Log every HTTP request (default: false)

**Secrets location:**
- Local development: `.env` file (in project root)
- Docker: Environment variables passed to `docker-compose.yml` (via outer `.env` or `-e` flags)
- Production: Managed externally (Kubernetes secrets, AWS Secrets Manager, etc.)

## Webhooks & Callbacks

**Incoming Webhooks:**
- Discord OAuth Callback: `POST /auth/callback?code={code}` - OAuth redirect target
- None detected: No Discord or external service webhooks receiving events

**Outgoing Webhooks:**
- None detected: No outgoing webhooks to external services

## Rate Limiting

**Strategy:**
- Package: `express-rate-limit` 8.2.1
- Implementation: Applied to routes as needed (configured per route)
- Authentication: Real client IP extracted via `cf-connecting-ip` (Cloudflare) or `x-forwarded-for`

---

*Integration audit: 2026-04-15*
