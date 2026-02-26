# Claude Code Instructions — Sneaky's Esport Soc Manager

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
* Never push to remote unless explicitly instructed.
* Commit messages must follow:

  ```
  feat: add match result submission endpoint
  fix: prevent unauthorised role escalation
  refactor: extract auth middleware
  ```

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
* SVG used where icons are required

