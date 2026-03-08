# Technology Stack

**Analysis Date:** 2026-03-08

## Languages

**Primary:**
- JavaScript (ES Modules) - Backend (Node.js) and Frontend (React JSX)
- TypeScript - Frontend type definitions (`client/src/types/`, `client/tsconfig.json`); strict errors pre-exist but do not block build

**Secondary:**
- SQL (PostgreSQL dialect) - Database schema and migrations in `database/`

## Runtime

**Environment:**
- Node.js v20 (Docker image: `node:20-alpine`; local runtime at v22.13.1)

**Package Manager:**
- npm (three separate `package.json` files: root, `client/`, `server/`)
- Lockfiles: `package-lock.json` present in root, `client/`, and `server/`

## Frameworks

**Frontend Core:**
- React 18.3.1 - UI framework (`client/src/`)
- React Router DOM 7.11.0 - Client-side routing (`client/src/App.jsx`)
- Tailwind CSS 3.4.17 - Utility-first CSS (`client/tailwind.config.js`)
- Vite 6.0.5 - Build tool and dev server (`client/vite.config.js`)

**Backend Core:**
- Express 4.21.2 - HTTP server and routing (`server/app.js`)
- Socket.IO 4.8.3 - Real-time bidirectional events for trial sessions (`server/index.js`, `server/sockets/trialSocket.js`)

**Testing:**
- Vitest 4.x (frontend) - test runner with jsdom environment (`client/vite.config.js`)
- Vitest 2.1.9 (backend) - test runner with node environment (`server/vitest.config.js`)
- @testing-library/react 16.3.2 - React component testing
- Supertest 7.0.0 - HTTP assertion for backend routes

## Key Dependencies

**Frontend Critical:**
-
- Drag-and-drop for TrialsPage player ranking
- `socket.io-client` ^4.8.3 - Real-time trial session updates
- `react-markdown` ^10.1.0 + `remark-gfm` ^4.0.1 - Markdown rendering in articles/sections
- `@uiw/react-md-editor` ^4.0.11 - WYSIWYG markdown editor for committee content
- `simple-icons` ^16.9.0 - Brand SVG icons for user social links and game profiles

**Backend Critical:**
- `pg` ^8.16.3 - PostgreSQL client (`server/app.js` pool, all routes)
- `express-session` ^1.18.2 + `connect-pg-simple` ^10.0.0 - Session management stored in PostgreSQL `session` table
- `discord.js` ^14.25.1 - Discord bot SDK (`server/services/discordTrialBot.js`, `server/services/discordBot/`)
- `multer` ^2.0.2 - File upload handling for logos, banners, avatars
- `web-push` ^3.6.7 - VAPID-based browser push notifications (`server/utils/push.js`)
- `nodemailer` ^7.0.12 - SMTP email transport (`server/utils/email.js`)
- `resend` ^6.6.0 - Resend API email transport fallback (`server/utils/email.js`)
- `node-cron` ^4.2.1 - Scheduled jobs: event reminders (every minute), log pruning (daily 03:00)
- `express-rate-limit` ^8.2.1 - Global 500 req/15min + auth 20 req/15min rate limiting
- `winston` ^3.19.0 + `winston-daily-rotate-file` ^5.0.0 - Structured logging (`server/utils/logger.js`)
- `axios` ^1.13.2 - HTTP client for Discord OAuth token exchange

**Build/Dev:**
- `@vitejs/plugin-react` ^4.3.4 - Vite React plugin with fast refresh
- `ngrok` ^5.0.0-beta.2 (root devDependency) - Local tunnel for Discord OAuth testing
- `eslint` ^9.17.0 + `eslint-plugin-react` + `eslint-plugin-react-hooks` - Linting

## Configuration

**Environment:**
- Single `.env` file at project root, loaded by `dotenv` from `server/app.js` via `path.join(__dirname, '../.env')`
- `.env.example` documents all required and optional keys
- Key required variables: `DATABASE_URL`, `SESSION_SECRET`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`
- Optional variables: `DISCORD_BOT_TOKEN`, `SMTP_*`, `RESEND_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PLATFORM_URL`
- `CORS_ORIGINS` comma-separated; defaults to `http://localhost:5173,http://localhost:3000`
- `UPLOADS_DIR` and `LOGOS_DIR` allow storing file uploads outside the repo directory

**Build:**
- Vite config: `client/vite.config.js` (proxy `/api`, `/images`, `/public`, `/socket.io` to `localhost:3000`)
- Tailwind config: `client/tailwind.config.js` (content: all `src/**/*.{js,ts,jsx,tsx}`, typography plugin)
- PostCSS config: `client/postcss.config.js`
- TypeScript config: `client/tsconfig.json`

## Platform Requirements

**Development:**
- Node.js 20+ (Dockerfile uses `node:20-alpine`)
- PostgreSQL 16 (Docker image: `postgres:16-alpine`)
- Two dev servers: `npm run dev:client` (Vite on port 5173) and `npm run dev:server` (Express on port 3000)
- Test database: `esports_manager_test` (separate from dev DB)

**Production:**
- Docker multi-stage build (`Dockerfile`): client built in stage 1, server deps in stage 2, combined in runner
- Docker Compose (`docker-compose.yml`): `app` container (port 3000) + `postgres` container + optional `pgadmin`
- Express serves built React SPA from `client/dist/` as static files
- Migrations run automatically on startup via `server/utils/runMigrations.js` (skippable with `SKIP_MIGRATIONS=true`)
- Named Docker volumes for `uploads` and `logos` persist across deployments

---

*Stack analysis: 2026-03-08*
