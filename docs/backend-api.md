# Backend API Documentation

This document describes the HTTP and realtime (Socket.IO) API implemented in the server for Sneaky's Esport SoC Manager.

Base URL (local dev): `http://localhost:3000`

## Conventions

- Content-Type: JSON for most requests and responses.
- Auth: Cookie-based sessions via `express-session` stored in PostgreSQL.
- Errors: Most endpoints respond with JSON like `{ error, message }` on failure.
- CORS: Allowed origins are `http://localhost:5173` and `http://localhost:3000`.

## Auth and Permissions

- Session auth is required for most non-public endpoints.
- Platform admin endpoints are protected by `requirePlatformAdmin` and require a valid session with `is_platform_admin = true`.
- Committee endpoints require a valid session and usually require committee membership. Some endpoints require president role or specific permissions.
- Permission checks are done via `permissions.js` with permission types like `manage_tasks` and `manage_teams`.

## Core API

- `GET /api/health`
  - Returns `{ status: 'ok', message: 'Server is running' }`.

- `GET /api/universities`
  - Returns a list of universities with basic stats.

- `GET /api/characters/:game`
  - Returns static character/agent/weapon data for supported games.
  - Supported games include: `splatoon`, `overwatch`, `valorant`, `league`, `siege`.

- `POST /api/report-match`
  - Accepts a match result payload (stored/logged server-side only).
  - Returns `{ success: true, message: 'Match result recorded successfully' }`.

- `GET /api/trials/init?game=:game`
  - Returns initial trials data: game config, lobby count, and available players.
  - Uses JSON files in `data/` or a Splatoon fallback dataset.

## Auth API (`/api/auth`)

- `GET /api/auth/discord`
  - Returns `{ url }` for Discord OAuth authorization.

- `GET /api/auth/callback`
  - Handles Discord OAuth callback.
  - Sets session and redirects to `/auth/verify-email` or `/auth/success` on the frontend.

- `GET /api/auth/user`
  - Returns `{ user }` for the current session.

- `POST /api/auth/logout`
  - Destroys the session.

- `GET /api/auth/discord-guilds`
  - Returns `{ guilds }` for the authenticated user.

- `POST /api/auth/refresh-discord-profile`
  - Refreshes Discord profile fields and returns `{ user }`.

- `POST /api/auth/send-verification-code`
  - Body: `{ universityEmail, personalEmail }`.
  - Sends a verification code to the university email.
  - Rate limited (1 minute cooldown).

- `POST /api/auth/verify-code`
  - Body: `{ code }`.
  - Verifies the email code and associates the user to a university.

## Admin API (`/api/admin`)

All admin endpoints require platform admin access.

- `POST /api/admin/upload/logo`
  - Multipart form-data with `logo` file.
  - Returns `{ success, path, filename }`.

- `GET /api/admin/universities`
- `POST /api/admin/universities`
- `PUT /api/admin/universities/:uni_id`
- `DELETE /api/admin/universities/:uni_id`
  - Manage universities.

- `GET /api/admin/users`
- `GET /api/admin/users/:user_id`
- `POST /api/admin/users/:user_id/promote-admin`
- `POST /api/admin/users/:user_id/demote-admin`
- `PATCH /api/admin/users/:user_id/toggle-alumni`
- `POST /api/admin/users/:user_id/assign-manager`
- `DELETE /api/admin/users/:user_id/university-manager/:uni_id`
  - Manage users and university managers.

- `GET /api/admin/universities/:uni_id/committee`
- `GET /api/admin/universities/:uni_id/roles`
- `POST /api/admin/universities/:uni_id/roles`
- `POST /api/admin/committee-roles/assign`
- `POST /api/admin/committee-roles/end`
- `GET /api/admin/committee-roles/history`
  - Committee role administration and history.

- `GET /api/admin/teams`
- `POST /api/admin/teams`
- `PUT /api/admin/teams/:team_id`
- `DELETE /api/admin/teams/:team_id`
  - Team administration.

- `GET /api/admin/games`
- `GET /api/admin/games/:game_id`
- `GET /api/admin/games/:game_id/characters`
- `POST /api/admin/games/:game_id/characters`
- `PUT /api/admin/games/:game_id/characters/:character_id`
- `DELETE /api/admin/games/:game_id/characters/:character_id`
  - Game and character administration.

- `GET /api/admin/university-users/:uni_id`
  - Lists users for a university.

- `GET /api/admin/stats`
  - Admin stats summary.

- `GET /api/admin/audit-logs`
  - Admin audit log listing.

## Committee API (`/api/committee`)

All committee endpoints require authentication. Many endpoints require committee membership. Some require the president role. Task creation and deletion require the `manage_tasks` permission. Other permission checks are enforced in-handler based on committee role and context.

Committee members and roles:
- `GET /api/committee/:uni_id/members`
- `POST /api/committee/:uni_id/members` (President only)
- `DELETE /api/committee/:uni_id/members/:user_id/:role_id` (President only)

- `GET /api/committee/:uni_id/roles`
- `POST /api/committee/:uni_id/roles` (President only)
- `PUT /api/committee/:uni_id/roles/:role_id` (President only)
- `DELETE /api/committee/:uni_id/roles/:role_id` (President only)

- `POST /api/committee/:uni_id/roles/:role_id/permissions` (President only)
- `DELETE /api/committee/:uni_id/roles/:role_id/permissions/:permission_id` (President only)

- `GET /api/committee/:uni_id/my-permissions`
- `GET /api/committee/:uni_id/my-roles`

Teams:
- `GET /api/committee/:uni_id/teams`
- `PUT /api/committee/:uni_id/teams/:team_id`
- `GET /api/committee/:uni_id/teams/:team_id/players`
- `POST /api/committee/:uni_id/teams/:team_id/players`
- `DELETE /api/committee/:uni_id/teams/:team_id/players/:user_id`
- `PUT /api/committee/:uni_id/teams/:team_id/players/:user_id/role`
- `PUT /api/committee/:uni_id/teams/:team_id/captain`

Tasks:
- `GET /api/committee/:uni_id/tasks`
- `POST /api/committee/:uni_id/tasks` (Requires `manage_tasks`)
- `PUT /api/committee/:uni_id/tasks/:task_id`
- `DELETE /api/committee/:uni_id/tasks/:task_id` (Requires `manage_tasks`)
- `GET /api/committee/:uni_id/tasks/:task_id/comments`
- `POST /api/committee/:uni_id/tasks/:task_id/comments`

Audit log:
- `GET /api/committee/:uni_id/audit-log`

Trials (committee-managed):
- `GET /api/committee/:uni_id/trials`
- `GET /api/committee/:uni_id/trials/:game_id/active`
- `POST /api/committee/:uni_id/trials`
- `PUT /api/committee/:uni_id/trials/:trial_session_id/start`
- `GET /api/committee/:uni_id/trials/:trial_session_id/pre-trial`
- `PUT /api/committee/:uni_id/trials/:trial_session_id/rankings`
- `PUT /api/committee/:uni_id/trials/:trial_session_id/close`
- `GET /api/committee/:uni_id/trials/session/:trial_session_id/active`
- `PUT /api/committee/:uni_id/trials/:trial_session_id/lobby-state`
- `DELETE /api/committee/:uni_id/trials/:trial_session_id`

Trial signups (committee-managed):
- `GET /api/committee/:uni_id/trials/:trial_session_id/signups`
- `GET /api/committee/:uni_id/trials/signups/:signup_id`
- `PUT /api/committee/:uni_id/trials/signups/:signup_id`
- `POST /api/committee/:uni_id/trials/signups/:signup_id/comments`
- `DELETE /api/committee/:uni_id/trials/signups/:signup_id`

## Public Trials API (`/api/trials`)

- `GET /api/trials/games/:game_id/characters`
  - Public endpoint to fetch active characters for a game.

- `GET /api/trials/games/:game_id/ranks`
  - Public endpoint to fetch ranks for a game.

- `GET /api/trials/public/:url_slug/:game_name`
  - Requires authentication.
  - Returns the active trial session for the university and game.

- `POST /api/trials/public/:url_slug/:game_name/signup`
  - Requires authentication.
  - Rate limited to 15 signup attempts per hour per authenticated user.
  - Body: `{ custom_responses, rank_id }`.

## Templates API (`/api/templates`)

- `GET /api/templates/games`
  - Returns the list of games for filtering.

- `GET /api/templates`
  - Query: `game_id`, `search`, `sort` (`popular`, `recent`, `most_used`), `page`, `limit`, `featured_only`.
  - Returns templates plus pagination info.

- `GET /api/templates/:id`
  - Returns a single template.

- `GET /api/templates/games/:game_id/character-roles`
  - Returns global character-role mappings for a game.

- `POST /api/templates`
  - Requires authentication.
  - Body: `{ template_name, template_description, game_id, custom_fields, custom_role_config, character_role_mappings, settings }`.

- `PUT /api/templates/:id`
  - Requires authentication and template ownership (or platform admin).

- `DELETE /api/templates/:id`
  - Requires authentication and template ownership (or platform admin).

- `POST /api/templates/:id/upvote`
  - Requires authentication. Toggles upvote.

- `POST /api/templates/:id/report`
  - Requires authentication.
  - Body: `{ reason, description }` where `reason` is `offensive`, `spam`, `misleading`, or `other`.

- `POST /api/templates/from-trial/:trial_id`
  - Requires authentication and committee permissions to manage teams for that university.

## Realtime API (Socket.IO)

Namespace: `/trials`

Auth and permissions:
- Requires a valid session (cookie-based).
- `join-trial` verifies `manage_teams` permission for the given university and trial game.

Client events:
- `join-trial` `{ trialSessionId, uniId }` -> callback `{ success }` or `{ error }`.
- `lobby-update` `{ trialSessionId, lobbyIndex, lobby }`.
- `match-status-change` `{ trialSessionId, lobbyIndex, matchIndex, status, winner }`.
- `round-update` `{ trialSessionId, currentRound, lobbies }`.
- `request-lock` `{ trialSessionId, lobbyId }` -> callback `{ granted, reason?, heldBy? }`.
- `release-lock` `{ trialSessionId, lobbyId }`.

Server events:
- `presence-update` list of active users in a trial session.
- `lock-state` current lobby lock map for the trial session.
- `lobby-updated` broadcast of a lobby change.
- `match-status-changed` broadcast of a match update.
- `round-updated` broadcast of a full round update.

## Static Assets

- `GET /images/*` serves assets from the project `images/` directory.
- `GET /public/*` serves assets from `server/public/` (logos, uploads).

## Notes

- The SPA is served from `client/dist` after API routes.
- All other routes fall back to `client/dist/index.html` (SPA routing).
