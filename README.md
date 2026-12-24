# Sneaky's Esport SoC Manager

Sneaky's Esport SoC Manager is a full stack platform for running a university esports society. It combines public society pages, Discord-assisted onboarding, committee tooling, trials operations, scrims coordination, player profiles, notifications, and platform administration in one codebase.

The project is split into a React client in [`client/`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/client) and an Express/PostgreSQL server in [`server/`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/server). The backend serves both JSON APIs and the built single page application.

## What The Platform Does

- Manages universities, users, committee roles, and society configuration
- Runs committee workflows for teams, meetings, events, page content, and welfare tickets with subject profiles, evidence file uploads, multi-profile linking, Discord thread creation, and a shareable anonymous submission form
- Supports full trial lifecycle management from signup to live lobbies and final team export, including adding Discord server members to trials without platform accounts
- Includes guided committee setup and demo trial walkthroughs to help new societies learn the platform
- Provides a public Help Centre with step-by-step guides and screenshots, editable by platform admins
- Provides reusable trial templates with custom fields, role mappings, and sharing workflows
- Supports public-facing university pages with articles, achievements, events, committee listings, member listings, linked contact methods, and a public changelog view surfaced through the site
- Handles scrim discovery, applications, match scheduling, results, disputes, and start confirmation flows
- Includes committee-to-committee society mail for inter-university communication and coordination
- Stores user profile customisation, game profiles, spotlight content, and privacy preferences; includes a Privacy Policy page and a personal data export so users can download all data held for their account
- Integrates with Discord for onboarding, guild linking, bidirectional committee role sync (platform ↔ Discord guild roles, including automatic assignment on login), multi-game server support (game-specific servers for trial and scrim channels), event import, and operational utilities
- Includes platform admin tooling for changelog publishing, backups, audit logs, reports, templates, reverification, and moderation

## Repository Layout

```text
sneakys-esport-soc-manager/
├── client/              React application built with Vite
├── server/              Express application, route handlers, middleware, utilities
├── database/            Schema, seed data, and SQL migrations
├── docs/                Additional documentation
├── data/                Static JSON datasets used by parts of the app
├── images/              Public image assets
├── docker-compose.yml   Local development services
├── ROUTES.md            Route inventory and endpoint behaviour reference
└── README.md            Project overview and setup guide
```

## Technology Stack

### Frontend

- React 18
- Vite
- Tailwind CSS
- Testing Library
- Vitest
- Socket.IO client

### Backend

- Node.js with ES modules
- Express
- PostgreSQL
- `express-session` with PostgreSQL session storage
- Zod request validation
- Vitest and Supertest
- Socket.IO

### Infrastructure

- Docker Compose for local PostgreSQL
- File uploads for logos and profile media
- Environment-variable based configuration for uploads, email, OAuth, and push notifications

## Release Table

| Version | Status | Release Date | Summary |
| --- | --- | --- | --- |
| `1.0.0-beta` | Initial documented beta baseline | 2026-03-01 | Stable baseline covering university management, committee tooling, trials, templates, public pages, scrims, Discord integration, notifications, and platform administration |
| `1.1.0-beta` | Scrim improvements and alumni flows | 2026-03-01 | Expanded scrim workflows and sign-up related improvements |
| `1.1.1-beta` | Feature release | 2026-03-23 | Adds the public/admin changelog system, committee society mail, linked public contact information, and supporting tests/migrations |
| `1.1.2-beta` | Previous documented release | 2026-03-23 | Adds changelog editing and follow-up UI fixes for mobile layouts, sidebar overflow, contact actions, and markdown-editor list styling |
| `1.2.0-beta` | Previous documented release | 2026-03-25 | Adds major university page section expansion, NSE achievement import/review tools, bulk achievement actions, centred committee cards, and dialog-based confirmations |
| `1.2.1-beta` | Previous documented release | 2026-03-27 | Adds guided setup and demo trial walkthroughs, committee pre-invites by Discord username, pending invite management, and follow-up trials flow fixes |
| `1.2.2-beta` | Previous documented release | 2026-03-31 | Improves mobile and light-mode walkthrough behaviour, touch-friendly trial organiser actions, demo walkthrough reset/persistence handling, client-side type cleanup, and internal admin portal fixes |
| `1.2.3-beta` | Previous documented release | 2026-04-06 | Expands support-server administration with president/game-role tooling, scrim role announcements and sync actions, adds clearer About-page support links, and fixes live-section Docker configuration issues |
| `1.2.4-beta` | Previous documented release | 2026-04-07 | Automatically assigns platform committee roles from Discord guild roles on login and email verification; fixes Zod v4 `z.record()` crash in profile and signup validation |
| `1.2.5-beta` | Previous documented release | 2026-04-08 | Adds multi-domain university email support, notification-email deep links into settings, stronger email deliverability, and fixes the unverified dashboard banner and scrolling navbar transparency |
| `1.3.0-beta` | Previous documented release | 2026-04-14 | Adds multi-game Discord server support, pre-trial server picker with category-grouped channels, per-game scrim announcement channels, society mail content blocks with author attribution, dedicated Manage Team modal, and locked President role order |
| `2.0.0` | Current release | 2026-05-04 | Welfare system overhaul: subject profiles, evidence uploads, multi-profile ticket linking, Discord thread creation from the platform, /welfare link bot command, and shareable anonymous welfare request form |

## Getting Started

## Prerequisites

- Node.js 18 or newer
- npm
- PostgreSQL, either local or via Docker Compose

## Install Dependencies

Install everything from the project root:

```bash
npm run install:all
```

Or install package dependencies individually:

```bash
cd client && npm install
cd ../server && npm install
```

## Environment Setup

The server loads environment variables from the root `.env` file. Important values include:

- `DATABASE_URL` for the main application database
- `TEST_DATABASE_URL` for server integration tests
- `SESSION_SECRET` for session signing
- Discord OAuth and bot credentials
- SMTP or Resend settings for transactional mail
- `UPLOADS_DIR` and `LOGOS_DIR` if you want files stored outside the repo
- `PLATFORM_URL` for generated public links and metadata

If you are running tests that touch the database, ensure `TEST_DATABASE_URL` points at a disposable test database.

## Running The Database With Docker

Start PostgreSQL from the repository root:

```bash
docker compose up -d postgres
```

The default Compose service publishes PostgreSQL on port `5432`.

## Development Commands

### Root

- `npm run install:all`
  Installs dependencies for the root, client, and server packages.
- `npm run dev`
  Starts the backend development server from the root package.
- `npm run dev:client`
  Starts the Vite frontend development server.
- `npm run dev:server`
  Starts the Express backend development server.
- `npm run build`
  Builds the client application.
- `npm start`
  Builds the client and starts the backend in production mode.

### Client

Run from [`client/`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/client):

- `npm test`
  Runs the client Vitest suite once.
- `npm run test:watch`
  Runs client tests in watch mode.

### Server

Run from [`server/`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/server):

- `npm test`
  Runs the server Vitest suite once.
- `npm run test:watch`
  Runs server tests in watch mode.
- `npm run coverage`
  Runs server tests with V8 coverage reporting.

## Documentation

- [`ROUTES.md`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/ROUTES.md)
  Root level route catalog covering API endpoints, public pages, static assets, and realtime events.

## Application Areas

### Public Experience

- University public pages
- Public articles, achievements, committee listing, events, and members
- Public society contact methods and linked contact information on university pages
- Public platform changelog surfaced through the site
- Public trial signup pages
- Public team pages

### Member Experience

- Account and profile management
- University verification and open university joining
- Notifications and push subscriptions
- Privacy and communication preferences
- Game-specific profile data

### Committee Experience

- Committee members, roles, permissions, years, and handover flows
- Team and category management
- Event and meeting operations
- Society mail for committee-to-committee communication between universities
- Welfare ticket handling
- Trials setup, signups, rankings, live lobbies, and finishing workflows
- Guided setup and demo walkthroughs for onboarding new committee members
- Page builder, article management, and linked contact info management
- Discord integration controls

### Platform Admin Experience

- University and user administration
- Platform changelog publishing and editing
- Template moderation
- Reports and audit logs
- Backups and server stats
- Scrim dispute resolution
- Reverification workflows

## Testing Notes

- Client tests are mostly unit and component focused.
- Server tests include route-level integration coverage and require a working test database.
- Many server tests assume seeded data from [`database/seed.sql`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/database/seed.sql).
- For local route testing, starting the Compose PostgreSQL service is usually sufficient if your test database URL points to that instance.

## Build And Runtime Notes

- The Express server serves API routes first and then falls back to the built React app for single page application routing.
- Public media is served from `/images` and `/public`.
- Upload and logo directories can be moved outside the repository via environment variables.
- Socket.IO is used for live trial coordination and related realtime workflows.

## Current Documentation Scope

This README is intended to be a current project guide rather than a changelog. The route-by-route inventory now lives in [`ROUTES.md`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/ROUTES.md), which should be updated whenever endpoints are added, renamed, or removed.

## License

The code is released under the [MIT License](LICENSE).

The license covers only the project's own work. Game icons, rank and character images, game fonts, and the logos of universities, societies and leagues belong to their respective owners and are not covered by it. Third-party tools included in this repository, such as those under `.claude/`, keep their own licenses. If you host your own copy, check that you have permission to use these or replace them.
