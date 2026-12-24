See AGENTS.MD

# AI Agent Instructions — Sneaky's Esport Soc Manager

## Core Development Principles

### Security First

All features must be implemented with security as a primary concern, not an afterthought.

* Never trust client-side input. Validate and sanitise all data on the server.
* Use schema validation (e.g. Zod, Joi, or equivalent) for all API payloads.
* Enforce strict role-based access control (RBAC).
* Protect against:

  * SQL injection
  * XSS
  * CSRF
  * Rate abuse
  * Broken authentication
* Never expose secrets to the frontend.
* Environment variables must be used for:

  * API keys
  * Database credentials
  * OAuth secrets
* Use HTTP-only, secure cookies for session storage.
* Use proper CORS configuration (no wildcard origins in production).
* All passwords must be hashed with bcrypt or Argon2.
* Always assume attackers exist.

---

## Frontend Standards (React)

### UI & Visual Assets

* Do not use emoji characters in UI.
* Use SVG icons instead.
* All icons must be:

  * Scalable
  * Accessible
  * Imported as components or inline SVG
* Ensure all interactive elements are keyboard accessible.
* Use semantic HTML.
* Have appropriate ARIA tags for screen readers.

### State & Architecture

* Avoid prop drilling where possible.
* Prefer controlled state patterns.
* Centralise API calls into a service layer.
* Never embed business logic directly inside UI components.

### Security

* Never trust client state for permissions.
* Never store sensitive data in localStorage.
* Sanitize any user-generated content before rendering.

---

## Backend Standards (Node.js / Express)

### API Design

* All routes must:

  * Validate input
  * Authenticate user
  * Authorise user
* Use middleware for:

  * Authentication
  * Logging
  * Error handling
* Centralise error handling.
* Return consistent JSON response structures.

### Authentication

* Use secure session management.
* Tokens must:

  * Expire
  * Be validated server-side
* Implement refresh logic securely.
* Never expose raw database errors.

### Logging

* Log:

  * Authentication attempts
  * Role changes
  * Critical state modifications
* Do not log sensitive information.

---

## Git & Workflow Rules

* Commit after each logical feature set.
* A logical feature set means:

  * Backend route + validation + tests
  * Frontend component + API integration
  * Schema migration + service update
* Never commit partial broken states.
* Always commit and push after completing a logical feature set — do not wait for explicit instruction.
* Commit messages must follow:

  ```
  feat: add match result submission endpoint
  fix: prevent unauthorised role escalation
  refactor: extract auth middleware
  ```

### Branch Naming Conventions

All branches must use one of the following prefixes:

| Prefix | Purpose | Example |
|---|---|---|
| `feature/` | New functionality or enhancements | `feature/trial-live-scoring` |
| `fix/` | Bug fixes that are not urgent | `fix/signup-deadline-validation` |
| `refactor/` | Code restructuring with no behaviour change | `refactor/extract-auth-middleware` |
| `hotfix/` | Urgent fixes that need to go out immediately | `hotfix/session-token-leak` |
| `release/` | Release preparation and version bumps | `release/v1.4.0` |

* Branch names must be lowercase and hyphen-separated.
* Never commit directly to `main`.
* `hotfix/` branches are branched from `main` and merged back to both `main` and the current development branch.
* `release/` branches are branched from `main` and used only for final stabilisation — no new features.

---

## Code Quality

* All new features must include:

  * Basic unit tests
  * Input validation
  * Error handling
* Avoid duplication.
* Refactor before complexity spreads.
* No dead code.
* No commented-out legacy blocks.

### Route File Size Limit

No single route file (`server/routes/**/*.js`) may exceed **1,000 lines**.

When a route file approaches this limit, split it into domain sub-routers following the committee or admin split patterns:
- Sub-routers use `express.Router()` (add `{ mergeParams: true }` only if the parent mounts with a param)
- A thin `index.js` imports and mounts all sub-routers via `router.use('/', subRouter)`
- Each sub-router defines only the Zod schemas it uses (no shared schema files)
- Import paths inside sub-routers use `../../` prefix (one level deeper than the original monolith)

### Error Response Convention

All API error responses MUST use the `{ error: string }` shape:

```javascript
// Correct — use sendError helper from server/utils/errorResponse.js
import { sendError } from '../../utils/errorResponse.js';
sendError(res, 500, 'Failed to fetch universities');

// Wrong — do not use { message } for errors
res.status(500).json({ message: 'Failed to fetch universities' }); // wrong
```

`{ message: string }` is reserved for SUCCESS confirmations only (e.g. `{ message: 'Done' }`).

---

## Database Migrations

Whenever a feature requires schema changes:

* Create a new migration file in `database/migrations/` numbered sequentially (e.g. `057_my_feature.sql`)
* Use `IF NOT EXISTS` / `IF EXISTS` guards so migrations are safe to re-run
* After writing the migration file, **always run it immediately** against the local database:

  ```js
  node --input-type=module <<'EOF'
  import pg from './server/node_modules/pg/lib/index.js';
  import fs from 'fs';
  const { Client } = pg;
  const client = new Client({ connectionString: 'postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager' });
  await client.connect();
  await client.query(fs.readFileSync('database/migrations/0XX_name.sql', 'utf8'));
  console.log('Migration applied');
  await client.end();
  EOF
  ```

* Never leave a migration file unrun — the server will fail with column/table errors until it is applied
* Commit the migration file alongside the code that depends on it

---

## Mobile Friendliness

All UI must work on mobile devices. Before marking any frontend feature complete:

* Test layouts at narrow viewports (320px–768px)
* Use Tailwind responsive prefixes (`sm:`, `md:`, `lg:`) — mobile-first
* Modals and panels must be scrollable and not overflow the viewport
* Touch targets (buttons, links) must be at least 44px tall
* Inputs must have `font-size: 16px` minimum to prevent iOS auto-zoom
* Flex/grid layouts must wrap or stack gracefully on small screens
* Sidebars must collapse to a slide-in drawer on mobile (md breakpoint)
* Never use fixed pixel widths that would cause horizontal scroll

---

## Production Readiness Checklist

Before marking a feature complete:

* Input validated
* Authorisation enforced
* Errors handled
* No secrets exposed
* Tested locally
* No console logs left behind
* No emoji in UI
* No silent fails / errors, all errors must me be explained to the user
* SVG used where icons are required
* Database migration written, run locally, and committed
* UI tested at mobile viewport widths

---

## PR Checklist

Before opening or updating a pull request, always update all of the following:

1. **VERSION** — increment the version (use `-beta` suffix for unreleased work, e.g. `1.3.0-beta`).
2. **ROUTES.md** — add or update any new or changed API endpoints.
3. **PATCHNOTES.md** — add a new version entry at the top. Include only client-facing features and bug fixes visible to committee members and end users. Do not include admin-only routes, internal refactors, or infrastructure changes. Admin-only or internal items may appear under an "Internal Changes" section if relevant.
4. **STORYBOARD.MD** — add a row to the High-Level Timeline and any relevant rows to the Major Feature Introduction Timeline.
5. **README.md** — update "What The Platform Does" if any new capability has been introduced at the platform level.

