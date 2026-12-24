# Technology Stack

**Analysis Date:** 2026-04-15

## Languages

**Primary:**
- JavaScript (ES Modules) - Server backend (`server/`) and build tooling
- TypeScript - Client frontend (`client/`) with strict mode enabled, build uses Vite
- JSX - React component syntax in client

**Runtime Versions:**
- Node.js v20 (Alpine Linux in production Docker)
- npm 11.12.1

## Runtime

**Environment:**
- Node.js 20-alpine (see `Dockerfile` for production)
- ESM modules throughout (`"type": "module"` in both package.json files)

**Package Manager:**
- npm (monorepo layout with root `package.json`, separate `server/package.json` and `client/package.json`)
- Lockfile: `package-lock.json` present in root

## Frameworks

**Backend:**
- Express.js 4.21.2 - HTTP server (`server/app.js`, `server/index.js`)
- Socket.io 4.8.3 - Real-time bidirectional communication (see `server/sockets/trialSocket.js`)
- PostgreSQL (16-alpine in Docker) - Primary database via `pg` 8.16.3

**Frontend:**
- React 18.3.1 - UI framework
- React Router DOM 7.11.0 - Client-side routing
- Vite 6.0.5 - Build tool and dev server
- Tailwind CSS 3.4.17 - Utility-first CSS
- TypeScript 5.x (via `@typescript-eslint/*`) - Type safety

**Testing:**
- Vitest 2.1.9 (backend) - Test runner with v8 coverage provider
- Vitest 4.0.18 (frontend) - Test runner with v8 coverage provider
- jsdom 28.1.0 - DOM simulation for frontend tests
- Testing Library (React, User Event) - Component testing
- Supertest 7.0.0 - HTTP assertion library for backend

**Build/Dev:**
- @vitejs/plugin-react 4.3.4 - React plugin for Vite
- ESLint 9.17.0 (root) / 10.0.3 (client) - Linting
- TypeScript ESLint - TypeScript linting rules
- Autoprefixer 10.4.20 - CSS vendor prefixes
- PostCSS 8.4.49 - CSS transformation

## Key Dependencies

**Critical:**

- `pg` 8.16.3 - PostgreSQL client library (all database queries)
- `express` 4.21.2 - HTTP framework (all routes in `server/routes/`)
- `socket.io` 4.8.3 - Real-time trial updates and notifications (see `server/sockets/trialSocket.js`)
- `discord.js` 14.25.1 - Discord API client for bot integration (see `server/services/discordTrialBot.js`, `server/services/discordBot/`)
- `axios` 1.13.2 - HTTP client for external API calls (Twitch, YouTube, Discord OAuth)
- `nodemailer` 7.0.12 - Email sending (fallback when Resend not configured)
- `resend` 6.6.0 - Email sending via Resend API (modern email provider)

**Authentication & Session:**
- `express-session` 1.18.2 - Session management
- `connect-pg-simple` 10.0.0 - PostgreSQL session store
- Discord OAuth 2.0 (custom implementation in `server/routes/auth.js`, `server/utils/discord.js`)

**Infrastructure & Utilities:**
- `zod` 4.3.6 - Schema validation and type inference
- `node-cron` 4.2.1 - Scheduled cron jobs (email reminders, trial automation - see `server/app.js`)
- `web-push` 3.6.7 - Web push notifications (VAPID keys in env)
- `multer` 2.0.2 - File upload handling (university logos, team uploads)
- `cheerio` 1.2.0 - HTML parsing (for scraping or content parsing)
- `sanitize-html` 2.17.1 - HTML sanitization for user content
- `cors` 2.8.5 - Cross-Origin Resource Sharing middleware
- `express-rate-limit` 8.2.1 - API rate limiting
- `dotenv` 17.2.3 - Environment variable loading from `.env`
- `winston` 3.19.0 - Logging framework (see `server/utils/logger.js`)
- `winston-daily-rotate-file` 5.0.0 - Daily log rotation

**Frontend Utilities:**
- `react-markdown` 10.1.0 - Markdown rendering
- `@uiw/react-md-editor` 4.0.11 - Markdown editor component
- `@dnd-kit/core` 6.3.1 - Drag-and-drop functionality (trials UI)
- `@dnd-kit/sortable` 10.0.0 - Sortable drag-and-drop
- `@tailwindcss/typography` 0.5.19 - Typography plugin for Tailwind
- `simple-icons` 16.9.0 - SVG icon library
- `remark-gfm` 4.0.1 - GitHub Flavored Markdown support
- `socket.io-client` 4.8.3 - Client-side Socket.io

## Configuration

**Environment:**
- `.env` file in project root (see `.env.example` for template)
- Variables loaded via `dotenv` in `server/app.js` (loads parent directory `.env`)
- Docker compose environment mapping in `docker-compose.yml` lines 13-39

**Key configs required:**
- `DATABASE_URL` - PostgreSQL connection string
- `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` - OAuth
- `SESSION_SECRET` - Express session encryption
- `SMTP_*` OR `RESEND_API_KEY` - Email configuration (one method)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` - Web push
- `PLATFORM_URL` - Public platform domain
- Optional: `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `YOUTUBE_API_KEY` - Media live checking
- Optional: `DISCORD_BOT_TOKEN` - Trial automation bot

**Build:**
- `client/vite.config.js` - Vite frontend build config
  - Test environment: jsdom
  - Coverage thresholds: 100% for included files
  - API proxy to localhost:3000
  - Supports ngrok tunneling for external access
- `server/vitest.config.js` - Backend test config
  - Test environment: node
  - Coverage thresholds: 50% statements/functions, 40% branches, 50% lines
  - Sequential file execution (`fileParallelism: false`)
- `client/tsconfig.json` - TypeScript strict mode enabled

## Platform Requirements

**Development:**
- Node.js 20+
- npm 11+
- PostgreSQL 16 (via Docker recommended)
- Port 3000 (Express server)
- Port 5173 (Vite dev server)
- Port 5432 (PostgreSQL, if running locally)

**Production:**
- Docker (multi-stage build in `Dockerfile`)
- Docker Compose (orchestration)
- PostgreSQL 16 (external or containerized)
- Persistent volumes for:
  - `/app/server/public/uploads` - User uploads
  - `/app/server/public/logos` - University/team logos
  - PostgreSQL data volume

## Logging

**Winston Logger:**
- Location: `server/utils/logger.js`
- Log levels: error (daily), combined (14 days), console (dev only)
- Daily rotation with 30-day max archive
- JSON format for structured logging
- Custom DbLogTransport available (see `server/utils/dbLogTransport.js`)

## Build Process

**Client:**
```bash
cd client && npm run build  # Outputs to client/dist/
```
Creates optimized production build with Vite.

**Server:**
```bash
npm run start  # Runs "npm run build --prefix client && npm run start --prefix server"
```

**Docker:**
Multi-stage build in `Dockerfile`:
1. Build client (Vite)
2. Install server deps
3. Runtime image with both built client and server

---

*Stack analysis: 2026-04-15*
