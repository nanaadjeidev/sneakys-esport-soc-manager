# Route Reference

This file is the root-level route inventory for the application. It documents the server's HTTP surface area and the main realtime namespace. Routes are grouped by domain so that committee features, public pages, admin tooling, and member-facing APIs are easy to scan.

## Conventions

- `Auth` describes the normal access requirement for the route.
- `Committee member`, `President`, `Platform admin`, and permission labels describe additional authorisation checks performed by middleware or the route handler.
- Most write endpoints accept JSON unless the description explicitly says multipart upload or file download.
- Errors generally use `{ error, message }` style JSON responses.

## Core And App-Level Routes

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Lightweight health check used to confirm the backend is alive and responding. |
| `GET` | `/api/games` | Public | Returns the available games with IDs, names, and image URLs for dropdowns and selectors across the application. |
| `GET` | `/api/games/:game_id/characters` | Public | Returns active characters for a game from the database, mainly for forms and pickers. |
| `GET` | `/api/universities` | Public | Returns visible universities with branding, premium status, and aggregate counts such as member and team totals. |
| `GET` | `/api/characters/:game` | Public | Returns static character data from JSON datasets for supported games such as Valorant, Overwatch, Siege, League, and Splatoon. |
| `GET` | `/api/changelog` | Public | Returns published platform changelog entries, newest first, for the site's changelog view. |
| `POST` | `/api/report-match` | Public | Accepts a match result payload and acknowledges it. This acts as a generic report intake endpoint. |
| `GET` | `/api/trials/init?game=:game` | Public | Returns lobby configuration and sample or static player data used by the trials interface bootstrap flow. |

## Authentication And Onboarding Routes

Base path: `/api/auth`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/auth/discord` | Public | Starts Discord OAuth by returning the redirect URL the frontend should send the user to. |
| `GET` | `/api/auth/callback` | Public | Handles the Discord OAuth callback, creates or updates the platform user, and establishes a session. |
| `GET` | `/api/auth/user` | Session | Returns the currently authenticated user record and related auth state used by the frontend session bootstrap. |
| `POST` | `/api/auth/logout` | Session | Destroys the current session and logs the user out. |
| `GET` | `/api/auth/discord-guilds` | Session | Returns Discord guilds available to the authenticated user for setup flows. |
| `POST` | `/api/auth/refresh-discord-profile` | Session | Refreshes Discord-derived profile data stored for the current user. |
| `POST` | `/api/auth/send-verification-code` | Public or session depending on flow | Sends a verification code to a university email address and begins the university verification process. |
| `POST` | `/api/auth/verify-code` | Session | Verifies an email code and links the user to a university when appropriate. |
| `GET` | `/api/auth/open-universities` | Public | Returns universities that allow open enrollment style joining without a managed committee invite flow. |
| `POST` | `/api/auth/join-open-university` | Session | Lets an eligible user join an open-enrollment university. |
| `GET` | `/api/auth/universities-list` | Public | Returns a simplified list of universities for onboarding and selection UIs. |
| `POST` | `/api/auth/alumni-apply` | Session | Submits an alumni membership application for committee review. |

## Platform Admin Routes

Base path: `/api/admin`

All routes below require platform admin access.

### Universities

| Method | Route | What it does |
| --- | --- | --- |
| `POST` | `/api/admin/upload/logo` | Uploads a university logo image and returns its stored path information. |
| `GET` | `/api/admin/universities` | Lists universities with administrative detail for management screens. |
| `POST` | `/api/admin/universities` | Creates a new university and its core metadata. |
| `PUT` | `/api/admin/universities/:uni_id` | Updates university details such as names, branding, domains, or configuration. |
| `DELETE` | `/api/admin/universities/:uni_id` | Deletes or removes a university record according to admin policy. |
| `PUT` | `/api/admin/universities/:uni_id/premium` | Grants or removes premium status for a university. |
| `PUT` | `/api/admin/universities/:uni_id/hide` | Hides or unhides a university from public listings. |
| `PUT` | `/api/admin/universities/:uni_id/disable` | Disables or re-enables a university so committee routes cannot be used. |
| `GET` | `/api/admin/universities/:uni_id/committee` | Returns committee membership and related role data for one university. |
| `GET` | `/api/admin/universities/:uni_id/roles` | Lists committee roles configured for a university. |
| `POST` | `/api/admin/universities/:uni_id/roles` | Creates a new committee role for a university. |
| `POST` | `/api/admin/universities/:uni_id/roles/:role_id/permissions` | Assigns a permission to a specific committee role. |
| `DELETE` | `/api/admin/universities/:uni_id/roles/:role_id/permissions/:permission_id` | Removes a permission from a role. |
| `GET` | `/api/admin/university-users/:uni_id` | Lists users associated with a university for admin tooling. |

### Users And Managers

| Method | Route | What it does |
| --- | --- | --- |
| `GET` | `/api/admin/users` | Returns paginated or filtered user listings for platform administration. |
| `GET` | `/api/admin/users/:user_id` | Returns detailed information for one user. |
| `POST` | `/api/admin/users/:user_id/promote-admin` | Grants platform admin privileges to a user. |
| `POST` | `/api/admin/users/:user_id/demote-admin` | Removes platform admin privileges from a user. |
| `PATCH` | `/api/admin/users/:user_id/toggle-alumni` | Toggles alumni state for a user. |
| `PATCH` | `/api/admin/users/:user_id/unverify` | Revokes a user's email verification status and creates an audit log entry. |
| `PATCH` | `/api/admin/users/:user_id/verify-student` | Sets or updates the verified student email for a user account. |
| `DELETE` | `/api/admin/users/:user_id` | Deletes or deactivates a user account via admin controls. |
| `PATCH` | `/api/admin/users/:user_id/university` | Changes a user's primary university. |
| `POST` | `/api/admin/users/:user_id/assign-manager` | Assigns a user as a university manager. |
| `DELETE` | `/api/admin/users/:user_id/university-manager/:uni_id` | Removes university manager status for that user and university pair. |
| `PUT` | `/api/admin/users/:user_id/premium` | Grants or removes premium status for a user account. |
| `PUT` | `/api/admin/users/:user_id/secondary-university` | Sets or clears a secondary university association. |

### Committee Role Oversight

| Method | Route | What it does |
| --- | --- | --- |
| `POST` | `/api/admin/committee-roles/end` | Ends an active committee assignment. |
| `GET` | `/api/admin/committee-roles/history` | Returns historical role assignment data across universities. |
| `POST` | `/api/admin/committee-roles/assign` | Assigns a committee role to a user at the platform admin level. |

### Team Administration

| Method | Route | What it does |
| --- | --- | --- |
| `GET` | `/api/admin/teams` | Lists teams with admin-level visibility across universities. |
| `POST` | `/api/admin/teams` | Creates a team. |
| `PUT` | `/api/admin/teams/:team_id` | Updates team details. |
| `DELETE` | `/api/admin/teams/:team_id` | Deletes a team. |
| `PATCH` | `/api/admin/teams/:team_id/active` | Activates or deactivates a team without deleting it. |

### Games And Characters

| Method | Route | What it does |
| --- | --- | --- |
| `GET` | `/api/admin/games` | Lists games configured in the platform. |
| `GET` | `/api/admin/games/:game_id` | Returns one game's detail record. |
| `GET` | `/api/admin/games/:game_id/characters` | Lists database-backed characters for a game. |
| `POST` | `/api/admin/games/:game_id/characters` | Creates a new character for a game. |
| `PUT` | `/api/admin/games/:game_id/characters/:character_id` | Updates a game character. |
| `DELETE` | `/api/admin/games/:game_id/characters/:character_id` | Deletes a game character. |

### Auditing, Reports, Templates, And Operations

| Method | Route | What it does |
| --- | --- | --- |
| `GET` | `/api/admin/analytics` | Returns platform-wide statistics for the admin dashboard including university, user, team, and committee counts. |
| `GET` | `/api/admin/audit-logs` | Returns platform audit log records. |
| `GET` | `/api/admin/reports` | Lists moderation and abuse reports. |
| `PUT` | `/api/admin/reports/:report_id` | Updates report state such as review or resolution status. |
| `GET` | `/api/admin/server-logs` | Returns stored server log entries. |
| `DELETE` | `/api/admin/server-logs` | Clears stored server logs according to retention/admin policy. |
| `GET` | `/api/admin/templates` | Lists trial templates for moderation and operational review. |
| `PUT` | `/api/admin/templates/:id/flags` | Updates moderation or visibility flags for a template. |
| `DELETE` | `/api/admin/templates/:id` | Removes a template via admin moderation controls. |
| `GET` | `/api/admin/changelog` | Lists all changelog entries for admin management, including publisher metadata. |
| `POST` | `/api/admin/changelog` | Publishes a new changelog entry and triggers the related platform notifications. |
| `PUT` | `/api/admin/changelog/:changelog_id` | Updates an existing changelog entry. |
| `DELETE` | `/api/admin/changelog/:changelog_id` | Deletes a changelog entry by ID. |
| `GET` | `/api/admin/backups` | Lists available backups. |
| `GET` | `/api/admin/backups/disk-status` | Returns storage and capacity information for backup management. |
| `POST` | `/api/admin/backups/trigger` | Triggers a backup job manually. |
| `GET` | `/api/admin/backups/:id/download` | Downloads a specific backup artifact. |
| `DELETE` | `/api/admin/backups/:id` | Deletes a backup artifact. |
| `GET` | `/api/admin/server-stats` | Returns system or process-level server metrics for admin monitoring. |
| `GET` | `/api/admin/support-server` | Returns support Discord server configuration. |
| `PUT` | `/api/admin/support-server` | Updates support Discord server configuration keys such as guild ID, invite URL, role IDs, and channel IDs. |
| `PUT` | `/api/admin/support-server/university/:uni_id/role` | Sets the support server Discord role ID for a specific university. |
| `POST` | `/api/admin/support-server/university/:uni_id/create-role` | Auto-creates a Discord role in the support server for a university, using the university accent colour if available. |
| `PUT` | `/api/admin/support-server/game/:game_id/role` | Sets the Discord ping role ID for a specific game used in the scrim roles channel. |
| `POST` | `/api/admin/support-server/games/create-all-roles` | Creates Discord roles in the support server for all games that do not yet have one. |
| `POST` | `/api/admin/support-server/sync-all` | Triggers a full sync of platform users to support server roles. |
| `POST` | `/api/admin/support-server/post-scrim-roles` | Posts or refreshes scrim role listings in the configured support server channel. |

### Scrims And Reverification Admin

| Method | Route | What it does |
| --- | --- | --- |
| `GET` | `/api/admin/scrims/matches` | Returns scrim matches for platform-level review. |
| `PUT` | `/api/admin/scrims/matches/:matchId/override` | Lets an admin override scrim match state or result data. |
| `GET` | `/api/admin/scrims/disputes` | Lists scrim disputes awaiting review or resolution. |
| `PUT` | `/api/admin/scrims/disputes/:disputeId/resolve` | Resolves a scrim dispute. |
| `GET` | `/api/admin/universities/:uni_id/reverification` | Returns reverification state for one university. |
| `POST` | `/api/admin/universities/:uni_id/reverification/start` | Starts reverification for one university. |
| `POST` | `/api/admin/universities/:uni_id/reverification/convert` | Converts flagged users during a reverification workflow. |
| `POST` | `/api/admin/universities/:uni_id/reverification/clear` | Clears reverification flags for one university. |
| `GET` | `/api/admin/reverification/all` | Returns aggregate reverification status across universities. |
| `POST` | `/api/admin/reverification/all/start` | Starts reverification platform-wide. |
| `POST` | `/api/admin/reverification/all/convert` | Runs a bulk convert action for platform-wide reverification. |
| `POST` | `/api/admin/reverification/all/clear` | Clears platform-wide reverification flags. |

## Committee Routes

Base path: `/api/committee/:uni_id`

These routes generally require a valid session plus committee membership for the target university. Some routes require president access or a specific permission.

### Committee Members, Years, Permissions, And Membership Portal

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/all-members` | Session, committee member | Lists all university members, including non-committee users, for roster and internal management views. |
| `GET` | `/api/committee/:uni_id/members` | Session, committee member | Lists active committee members with their assigned roles and metadata. |
| `POST` | `/api/committee/:uni_id/members` | Session, President | Assigns a committee role to a user. |
| `GET` | `/api/committee/:uni_id/members/pending` | Session, President | Lists pending committee membership invites awaiting acceptance. |
| `POST` | `/api/committee/:uni_id/members/pending` | Session, President | Creates a pending invite for a user to join the committee. |
| `DELETE` | `/api/committee/:uni_id/members/pending/:invite_id` | Session, President | Cancels and removes a pending committee invite. |
| `PATCH` | `/api/committee/:uni_id/members/pending/:invite_id` | Session, President | Updates the role associated with a pending invite. |
| `DELETE` | `/api/committee/:uni_id/members/:user_id/:role_id` | Session, President | Removes an active committee role assignment from a user. |
| `POST` | `/api/committee/:uni_id/handover` | Session, President | Performs a president handover flow to a target user with confirmation checks. |
| `GET` | `/api/committee/:uni_id/years` | Session, committee member | Lists committee years and current year metadata. |
| `POST` | `/api/committee/:uni_id/years` | Session, President | Creates a committee year, optionally making it current. |
| `PATCH` | `/api/committee/:uni_id/years/:year_id` | Session, President | Renames a committee year. |
| `POST` | `/api/committee/:uni_id/years/year-handover` | Session, President | Creates a new committee year and performs a bulk year handover flow. |
| `PATCH` | `/api/committee/:uni_id/members/:user_id/:role_id/description` | Session, committee member | Updates a role-specific custom description for a committee member. |
| `GET` | `/api/committee/:uni_id/my-permissions` | Session | Returns the current user's effective permissions for the university. |
| `GET` | `/api/committee/:uni_id/my-roles` | Session | Returns the current user's active committee roles for the university. |
| `GET` | `/api/committee/:uni_id/portal-members` | Session, `manage_members` | Returns all members for the dedicated committee members portal. |
| `DELETE` | `/api/committee/:uni_id/portal-members/:user_id` | Session, `manage_members` | Removes a user from the managed membership portal workflow. |
| `PATCH` | `/api/committee/:uni_id/portal-members/:user_id/alumni` | Session, `manage_members` | Marks or unmarks a user as alumni from the portal management interface. |
| `GET` | `/api/committee/:uni_id/alumni-applications` | Session, `manage_members` | Lists pending or historical alumni applications for review. |
| `PATCH` | `/api/committee/:uni_id/alumni-applications/:application_id` | Session, `manage_members` | Approves, rejects, or otherwise updates an alumni application. |

### Committee Roles And Audit

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/roles` | Session, committee member | Lists committee roles for the university. |
| `POST` | `/api/committee/:uni_id/roles` | Session, President | Creates a committee role. |
| `PUT` | `/api/committee/:uni_id/roles/:id` | Session, President | Updates a committee role. |
| `DELETE` | `/api/committee/:uni_id/roles/:id` | Session, President | Deletes a committee role if allowed by business rules. |
| `PATCH` | `/api/committee/:uni_id/roles/:id/order` | Session, committee member | Changes role ordering for display or management purposes. |
| `PATCH` | `/api/committee/:uni_id/roles/discord-mappings` | Session, President | Updates Discord role mapping configuration for committee roles. |
| `POST` | `/api/committee/:uni_id/roles/:id/permissions` | Session, President | Grants a permission to a committee role. |
| `DELETE` | `/api/committee/:uni_id/roles/:id/permissions/:permission_id` | Session, President | Removes a permission from a role. |
| `GET` | `/api/committee/:uni_id/roles/setup-status` | Session, committee member | Returns whether the roles setup wizard has been completed or dismissed for the university. |
| `POST` | `/api/committee/:uni_id/roles/setup-dismiss` | Session, President | Dismisses the roles setup prompt without completing the wizard. |
| `POST` | `/api/committee/:uni_id/roles/bulk-create` | Session, President | Creates multiple committee roles in a single request from a predefined template list. |
| `GET` | `/api/committee/:uni_id/audit-log` | Session, committee member | Returns audit log entries relevant to committee operations. |

### Teams And Team Categories

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/teams` | Session, committee member | Lists teams for the university. |
| `POST` | `/api/committee/:uni_id/teams` | Session, committee member | Creates a new team. |
| `PUT` | `/api/committee/:uni_id/teams/:team_id` | Session, committee member | Updates a team. |
| `GET` | `/api/committee/:uni_id/teams/:team_id/players` | Session, committee member | Lists players assigned to a team. |
| `POST` | `/api/committee/:uni_id/teams/:team_id/players` | Session, committee member | Adds a player to a team. |
| `DELETE` | `/api/committee/:uni_id/teams/:team_id/players/:user_id` | Session, committee member | Removes a player from a team. |
| `PUT` | `/api/committee/:uni_id/teams/:team_id/captain` | Session, committee member | Assigns or changes the team captain. |
| `GET` | `/api/committee/:uni_id/teams/:team_id/discord-role` | Session, committee member | Returns the Discord role mapping for a team. |
| `PUT` | `/api/committee/:uni_id/teams/:team_id/discord-role` | Session, committee member | Updates the Discord role mapping for a team. |
| `PUT` | `/api/committee/:uni_id/teams/:team_id/scrim-channel` | Session, `manage_teams` | Sets or clears the scrim-request Discord channel for a team. The channel should belong to the game's linked Discord server. |
| `PUT` | `/api/committee/:uni_id/teams/:team_id/scrim-notifications` | Session, `manage_teams` | Updates the scrim notification config for a team, controlling which event types (open requests, incoming challenges) are posted to the team's scrim channel. |
| `GET` | `/api/committee/:uni_id/teams/:team_id/pending-invites` | Session, `manage_teams` | Lists pending Discord-username invites for a team for users invited before they had a platform account. |
| `POST` | `/api/committee/:uni_id/teams/:team_id/pending-invites` | Session, `manage_teams` | Creates a pending invite for a Discord username. If the username already has a platform account the user is added to the team directly and `direct_add: true` is returned. |
| `DELETE` | `/api/committee/:uni_id/teams/:team_id/pending-invites/:invite_id` | Session, `manage_teams` | Removes a pending team invite by ID. |
| `GET` | `/api/committee/:uni_id/team-categories` | Session, committee member | Lists team categories used by the university. |
| `POST` | `/api/committee/:uni_id/team-categories` | Session, committee member | Creates a team category. |
| `PUT` | `/api/committee/:uni_id/teams/:team_id/category` | Session, committee member | Assigns or changes the category for a team. |

### Tasks

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/tasks` | Session, committee member | Lists committee tasks. |
| `POST` | `/api/committee/:uni_id/tasks` | Session, `manage_tasks` | Creates a new task. |
| `PUT` | `/api/committee/:uni_id/tasks/:task_id` | Session, committee member | Updates a task. |
| `DELETE` | `/api/committee/:uni_id/tasks/:task_id` | Session, `manage_tasks` | Deletes a task. |
| `GET` | `/api/committee/:uni_id/tasks/:task_id/comments` | Session, committee member | Lists comments for a task. |
| `POST` | `/api/committee/:uni_id/tasks/:task_id/comments` | Session, committee member | Adds a comment to a task. |

### Society Mail

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/mail/inbox` | Session, committee member | Returns the shared non-archived inbox for the university's committee-to-committee society mail. |
| `GET` | `/api/committee/:uni_id/mail/sent` | Session, committee member | Returns non-archived outgoing society mail sent by the university. |
| `GET` | `/api/committee/:uni_id/mail/unread-count` | Session, committee member | Returns the unread inbox count used for committee UI badges and alerts. |
| `GET` | `/api/committee/:uni_id/mail/universities` | Session, committee member | Returns active visible universities that can be targeted when composing society mail. |
| `POST` | `/api/committee/:uni_id/mail` | Session, committee member | Sends society mail to another university, optionally as a reply in an existing thread. |
| `PATCH` | `/api/committee/:uni_id/mail/:mail_id/read` | Session, committee member | Marks an inbox message as read. |
| `PATCH` | `/api/committee/:uni_id/mail/:mail_id/archive` | Session, committee member | Archives a message from the sender or recipient side depending on which university owns the view. |
| `GET` | `/api/committee/:uni_id/mail/blocks` | Session, committee member | Returns the list of universities that this university has blocked from sending society mail. |
| `POST` | `/api/committee/:uni_id/mail/blocks` | Session, committee member | Blocks a university from sending society mail to this university. |
| `DELETE` | `/api/committee/:uni_id/mail/blocks/:blocked_uni_id` | Session, committee member | Removes a society mail block, allowing the target university to send mail again. |

### Page Builder, Achievements, And Articles

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/page/config` | Session, committee member | Returns the editable public page configuration for a university. |
| `PUT` | `/api/committee/:uni_id/page/config` | Session, committee member | Updates the public page configuration. |
| `GET` | `/api/committee/:uni_id/page/sections` | Session, committee member | Lists page sections used for internal or public rendering. |
| `PUT` | `/api/committee/:uni_id/page/sections` | Session, committee member | Replaces or updates page sections. |
| `GET` | `/api/committee/:uni_id/page/achievements` | Session, committee member | Lists achievements shown on the public page. |
| `POST` | `/api/committee/:uni_id/page/achievements` | Session, committee member | Creates a new achievement. |
| `PUT` | `/api/committee/:uni_id/page/achievements/:achievement_id` | Session, committee member | Updates an achievement. |
| `DELETE` | `/api/committee/:uni_id/page/achievements/:achievement_id` | Session, committee member | Deletes an achievement. |
| `POST` | `/api/committee/:uni_id/page/achievements/import-nse` | Session, committee member | Imports achievement records from an NSE data source into the university's achievement list. |
| `POST` | `/api/committee/:uni_id/page/achievements/bulk` | Session, committee member | Creates multiple achievements in a single request. |
| `POST` | `/api/committee/:uni_id/page/achievements/bulk-delete` | Session, committee member | Deletes multiple achievements by ID list in a single request. |
| `GET` | `/api/committee/:uni_id/page/articles` | Session, committee member | Lists articles for the university page editor. |
| `POST` | `/api/committee/:uni_id/page/articles` | Session, committee member | Creates a new article. |
| `GET` | `/api/committee/:uni_id/page/articles/:id` | Session, committee member | Returns one article for editing. |
| `PUT` | `/api/committee/:uni_id/page/articles/:id` | Session, committee member | Updates an article. |
| `PATCH` | `/api/committee/:uni_id/page/articles/:id/publish` | Session, committee member | Publishes or unpublishes an article. |
| `DELETE` | `/api/committee/:uni_id/page/articles/:id` | Session, committee member | Deletes an article. |
| `POST` | `/api/committee/:uni_id/page/upload-image` | Session, committee member | Uploads an image used by the page builder or articles. |
| `GET` | `/api/committee/:uni_id/page/contact` | Session, committee member | Returns the linked contact information configured for the university page, such as email, Discord, website, and other contact methods. |
| `PUT` | `/api/committee/:uni_id/page/contact` | Session, `manage_teams` | Creates or updates the linked contact information shown on the university page. |
| `GET` | `/api/committee/:uni_id/page/walkthrough-status` | Session, `admin` permission | Returns whether the committee setup walkthrough has been completed for the university. |
| `POST` | `/api/committee/:uni_id/page/walkthrough-complete` | Session, `admin` permission | Marks the committee setup walkthrough as completed. |

### Events And Meetings

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/events` | Session, committee member | Lists university events for committee management. |
| `GET` | `/api/committee/:uni_id/page/events` | Session, committee member | Alternate path returning the same event management data for page builder usage. |
| `POST` | `/api/committee/:uni_id/events` | Session, committee member | Creates an event. |
| `PUT` | `/api/committee/:uni_id/events/:id` | Session, committee member | Updates an event. |
| `DELETE` | `/api/committee/:uni_id/events/:id` | Session, committee member | Deletes an event. |
| `GET` | `/api/committee/:uni_id/events/:id/rsvps` | Session, committee member | Lists RSVPs for an event. |
| `POST` | `/api/committee/:uni_id/events/:id/blast` | Session, committee member | Sends or triggers a communication blast for an event. |
| `GET` | `/api/committee/:uni_id/meetings` | Session, committee member | Lists committee meetings and meeting series records. |
| `GET` | `/api/committee/:uni_id/meetings/:id` | Session, committee member | Returns one meeting in detail. |
| `POST` | `/api/committee/:uni_id/meetings` | Session, committee member | Creates a meeting or recurring meeting series. |
| `PUT` | `/api/committee/:uni_id/meetings/:id` | Session, committee member | Updates a meeting. |
| `DELETE` | `/api/committee/:uni_id/meetings/:id` | Session, committee member | Deletes a meeting. |
| `POST` | `/api/committee/:uni_id/meetings/:id/start` | Session, committee member | Marks a meeting as started. |
| `POST` | `/api/committee/:uni_id/meetings/:id/end` | Session, committee member | Marks a meeting as ended. |
| `PUT` | `/api/committee/:uni_id/meetings/:id/invitees/:invitee_id` | Session, committee member | Updates the status or data of an invitee record for the meeting. |
| `POST` | `/api/committee/:uni_id/meetings/:id/reminders` | Session, committee member | Sends reminders for a meeting. |
| `POST` | `/api/committee/:uni_id/meetings/:id/post-notes` | Session, committee member | Stores or sends post-meeting notes. |
| `PUT` | `/api/committee/:uni_id/meeting-series/:id` | Session, committee member | Updates a recurring meeting series. |
| `GET` | `/api/committee/:uni_id/meetings/:id/calendar.ics` | Session, committee member | Downloads an ICS calendar file for a meeting. |

### Welfare

#### Welfare Tickets

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/welfare-tickets` | Session, `manage_welfare` | Lists welfare tickets for the university with optional filtering by status, category, linked profile, and search term. Returns pagination, linked profiles, and university Discord configuration. |
| `POST` | `/api/committee/:uni_id/welfare-tickets` | Session, `manage_welfare` | Creates a new welfare ticket from the committee dashboard. Optionally links or auto-creates a subject profile for a named platform user. |
| `PATCH` | `/api/committee/:uni_id/welfare-tickets/:ticket_id` | Session, `manage_welfare` | Updates a welfare ticket's status, urgency, or assigned committee member. |
| `GET` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/activity` | Session, `manage_welfare` | Returns the chronological activity history for a welfare ticket. |
| `POST` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/notes` | Session, `manage_welfare` | Adds a committee-internal note to a welfare ticket's activity feed. |
| `POST` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/link-profile` | Session, `manage_welfare` | Links a ticket to an existing welfare subject profile using the many-to-many join table. |
| `DELETE` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/link-profile/:profile_id` | Session, `manage_welfare` | Removes the link between a ticket and a subject profile. |
| `POST` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/create-thread` | Session, `manage_welfare` | Creates a Discord forum thread for the ticket in the university's configured welfare forum channel. Requires the Discord bot to be available and a `welfare_forum_channel_id` to be set. Returns the new thread ID. |

#### Welfare Ticket Attachments

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/attachments` | Session, `manage_welfare` | Lists all file attachments for a welfare ticket with uploader names and metadata. |
| `POST` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/attachments` | Session, `manage_welfare`, multipart upload | Uploads a file attachment (image or PDF, max 10 MB) to a welfare ticket. Enforces a maximum of 10 attachments per ticket. |
| `GET` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/attachments/:attachment_id/file` | Session, `manage_welfare` | Streams the stored attachment file with the correct content type. Files are served inline. |
| `DELETE` | `/api/committee/:uni_id/welfare-tickets/:ticket_id/attachments/:attachment_id` | Session, `manage_welfare` | Deletes an attachment record and removes the physical file from disk. |

#### Welfare Subject Profiles

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/welfare-subject-profiles` | Session, `manage_welfare` | Lists all welfare subject profiles for the university with linked user details and ticket counts. |
| `POST` | `/api/committee/:uni_id/welfare-subject-profiles` | Session, `manage_welfare` | Creates a welfare subject profile. If a `linked_username` is provided and the user exists in the university, the profile is immediately linked to their account; otherwise a pending username is stored. |
| `PATCH` | `/api/committee/:uni_id/welfare-subject-profiles/:profile_id` | Session, `manage_welfare` | Updates a welfare subject profile's display name, real name, student ID, aliases, notes, or linked user. Passing a null `linked_username` clears the current link. |
| `DELETE` | `/api/committee/:uni_id/welfare-subject-profiles/:profile_id` | Session, `manage_welfare` | Permanently deletes a welfare subject profile and its join table links. |
| `GET` | `/api/committee/:uni_id/welfare-subject-profiles/:profile_id/tickets` | Session, `manage_welfare` | Returns all welfare tickets linked to a subject profile with assignment and linked-profile metadata. |
| `GET` | `/api/committee/:uni_id/welfare-subject-profiles/:profile_id/evidence` | Session, `manage_welfare` | Returns all file attachments across every ticket linked to a profile, grouped with ticket reference and subject context. Used to show a combined evidence view on the profile modal. |

### Committee Trials Setup And Management

Base path: `/api/committee/:uni_id/trials`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/trials` | Session, committee member | Lists trial sessions for the university. |
| `GET` | `/api/committee/:uni_id/trials/:game_id/active` | Session, committee member | Returns the active trial for one game. |
| `POST` | `/api/committee/:uni_id/trials` | Session, committee member | Creates a trial session with optional template, custom fields, and mappings. |
| `PUT` | `/api/committee/:uni_id/trials/:trial_session_id` | Session, committee member | Updates a trial session. |
| `GET` | `/api/committee/:uni_id/trials/:trial_session_id/detail` | Session, committee member | Returns full detail for a trial session. |
| `DELETE` | `/api/committee/:uni_id/trials/:trial_session_id` | Session, committee member | Deletes a trial session. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/start` | Session, committee member | Starts a trial and initialises operational state. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/close` | Session, committee member | Closes a trial session. |
| `GET` | `/api/committee/:uni_id/trials/:trial_session_id/pre-trial` | Session, committee member | Returns data needed before running the live trial flow. |
| `GET` | `/api/committee/:uni_id/trials/:trial_session_id/rankings` | Session, committee member | Returns ranking and seeding data for the trial. |
| `PUT` | `/api/committee/:uni_id/trials/:trial_session_id/rankings` | Session, committee member | Updates rankings or seeding values for the trial. |

### Committee Trial Signups

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/trials/:trial_session_id/signups` | Session, committee member | Lists signups for a specific trial session. |
| `PATCH` | `/api/committee/:uni_id/trials/:trial_session_id/signups/:signup_id/accept` | Session, committee member | Accepts a signup into the trial process. |
| `PATCH` | `/api/committee/:uni_id/trials/:trial_session_id/signups/:signup_id/reject` | Session, committee member | Rejects a signup. |
| `PATCH` | `/api/committee/:uni_id/trials/:trial_session_id/signups/:signup_id/no-show` | Session, committee member | Marks or updates no-show status for a signup. |
| `GET` | `/api/committee/:uni_id/trials/signups/:signup_id` | Session, committee member | Returns one signup with detailed committee-facing data. |
| `POST` | `/api/committee/:uni_id/trials/signups/:signup_id/comments` | Session, committee member | Adds a committee comment to a signup. |
| `PUT` | `/api/committee/:uni_id/trials/signups/:signup_id` | Session, committee member | Updates a signup's committee-managed fields. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/signups/manual` | Session, committee member (`manage_teams`) | Creates a manual signup entry without the public signup flow. Requires an email or Discord username; returns `409` if the email is already on the trial. |
| `GET` | `/api/committee/:uni_id/trials/:trial_session_id/discord-roles` | Session, committee member (`manage_teams`) | Lists roles in the trial's Discord server for filtering the member picker. |
| `GET` | `/api/committee/:uni_id/trials/:trial_session_id/discord-members` | Session, committee member (`manage_teams`) | Searches the trial's Discord server members. Query: `q`, `role_id`, `limit` (max 100). Flags members already on the trial or with a platform account. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/signups/discord` | Session, committee member (`manage_teams`) | Adds up to 50 Discord server members to a trial without platform accounts. Membership is verified server-side; returns `added` and `skipped` (`already_added`, `not_in_server`). |

### Committee Trial Live Operations

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/trials/session/:trial_session_id/active` | Session, committee member | Returns the live trial state, signups, mappings, and configuration used during active coordination. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/observer-token` | Session, committee member | Creates an observer token or viewer credential for trial spectators or tools. |
| `GET` | `/api/committee/:uni_id/trials/:trial_session_id/lobby-state` | Session, committee member | Returns current lobby state for the trial. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/lobby-state` | Session, committee member | Saves lobby state updates. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/next-round` | Session, committee member | Advances the trial to the next round. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/save-teams` | Session, committee member | Saves generated final teams to the platform team system. |
| `POST` | `/api/committee/:uni_id/trials/:trial_session_id/finish-trial` | Session, committee member | Marks the trial as complete and finalises live workflow state. |

### Committee Discord Controls

Base path: `/api/committee/:uni_id/discord`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/committee/:uni_id/discord/status` | Session, committee member | Returns the current Discord linkage status for the university. |
| `POST` | `/api/committee/:uni_id/discord/link` | Session, committee member, President | Links the university to a Discord guild. |
| `DELETE` | `/api/committee/:uni_id/discord/link` | Session, committee member, President | Removes the main Discord guild linkage. |
| `POST` | `/api/committee/:uni_id/discord/committee-link` | Session, committee member, President or admin | Links committee-specific Discord settings or channels. |
| `DELETE` | `/api/committee/:uni_id/discord/committee-link` | Session, committee member, President or admin | Removes committee-specific Discord linkage. |
| `GET` | `/api/committee/:uni_id/discord/committee-channels` | Session, committee member | Lists configured committee-related Discord channels. |
| `GET` | `/api/committee/:uni_id/discord/channels` | Session, committee member | Lists Discord channels available for mapping or integration choices. |
| `PUT` | `/api/committee/:uni_id/discord/defaults` | Session, committee member, President or admin | Updates default Discord integration settings for the university. |
| `GET` | `/api/committee/:uni_id/discord/bot-invite-url` | Session, committee member | Returns the invite URL for the Discord bot. |
| `GET` | `/api/committee/:uni_id/discord/roles` | Session, committee member | Lists guild roles available for synchronisation. |
| `GET` | `/api/committee/:uni_id/discord/events` | Session, committee member | Lists Discord scheduled events available for import or review. |
| `POST` | `/api/committee/:uni_id/discord/events/:discord_event_id/import` | Session, committee member | Imports a Discord scheduled event into the platform event system. |
| `GET` | `/api/committee/:uni_id/discord/announcement-messages` | Session, committee member | Lists tracked announcement messages. |
| `POST` | `/api/committee/:uni_id/discord/hide-message` | Session, committee member, President or admin | Hides a Discord-linked announcement message from committee tooling. |
| `DELETE` | `/api/committee/:uni_id/discord/hide-message/:message_id` | Session, committee member, President or admin | Unhides or removes a hidden-message record. |
| `POST` | `/api/committee/:uni_id/discord/users/sync-all` | Session, committee member, President or admin | Triggers a full user sync to Discord-related mappings. |
| `POST` | `/api/committee/:uni_id/discord/notify-unsigned` | Session, President | Notifies users who have not completed a required signup or Discord-linked action. |
| `PUT` | `/api/committee/:uni_id/discord/trials/:trial_session_id/set-category` | Session, committee member | Associates an existing Discord category with a trial session. |
| `PUT` | `/api/committee/:uni_id/discord/trials/:trial_session_id/set-staging` | Session, committee member | Associates an existing Discord voice channel as the staging channel for a trial session. |
| `POST` | `/api/committee/:uni_id/discord/trials/:trial_session_id/create-channels` | Session, committee member | Creates all required Discord channels for a trial session. |
| `POST` | `/api/committee/:uni_id/discord/trials/:trial_session_id/create-staging` | Session, committee member | Creates a trial-specific Discord staging voice channel. |
| `POST` | `/api/committee/:uni_id/discord/create-category` | Session, committee member, President or admin | Creates a new Discord category in the university guild for trial use. |
| `POST` | `/api/committee/:uni_id/discord/create-staging-voice` | Session, committee member, President or admin | Creates a new Discord staging voice channel in the university guild. |
| `POST` | `/api/committee/:uni_id/discord/create-announcements` | Session, committee member, President or admin | Creates a Discord announcements channel in the university guild. |
| `GET` | `/api/committee/:uni_id/discord/game-servers` | Session, committee member | Lists all game-specific Discord servers linked to this university, with bot presence status for each. |
| `POST` | `/api/committee/:uni_id/discord/game-servers` | Session, committee member, President or admin | Links a game-specific Discord server to the university. Validates that the bot is present and the calling user has Manage Server permission in the target guild. |
| `DELETE` | `/api/committee/:uni_id/discord/game-servers/:game_id` | Session, committee member, President or admin | Removes a game-specific Discord server link for the university. |
| `GET` | `/api/committee/:uni_id/discord/game-servers/:game_id/channels` | Session, committee member | Returns Discord channels available in the game-specific server for a given game. |
| `GET` | `/api/committee/:uni_id/discord/game-servers/:game_id/roles` | Session, committee member | Returns Discord roles available in the game-specific server for a given game. |

## Public Trials Routes

Base path: `/api/trials`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/trials/games/:game_id/characters` | Public | Returns active game characters for the public trial signup UI. |
| `GET` | `/api/trials/games/:game_id/ranks` | Public | Returns rank data for the selected game. |
| `GET` | `/api/trials/public/:url_slug/:game_name` | Session | Returns the active public trial page data for a university and game, including signup constraints and optional mappings. |
| `POST` | `/api/trials/public/:url_slug/:game_name/signup` | Session | Submits a public trial signup. This route validates duplicate signups, deadline state, character selections, rank input, and full-trial behaviour. |

## Trial Templates Routes

Base path: `/api/templates`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/templates/games` | Public | Returns games that can be used to filter or create templates. |
| `GET` | `/api/templates/official` | Public | Returns official templates, optionally filtered by game. |
| `GET` | `/api/templates` | Public | Lists templates with filtering, search, sorting, and pagination. |
| `POST` | `/api/templates/import` | Session | Imports a template payload into the current user's account or workspace. |
| `GET` | `/api/templates/:id` | Public | Returns one template in detail. |
| `GET` | `/api/templates/:id/export` | Public | Returns an export-friendly payload for a template. |
| `GET` | `/api/templates/games/:game_id/character-roles` | Public | Returns game-level character role mappings used by template tools. |
| `POST` | `/api/templates` | Session | Creates a new template. |
| `PUT` | `/api/templates/:id` | Session, owner or platform admin | Updates a template. |
| `DELETE` | `/api/templates/:id` | Session, owner or platform admin | Deletes a template. |
| `POST` | `/api/templates/:id/favourite` | Session | Toggles template favourite status for the current user. |
| `POST` | `/api/templates/:id/report` | Session | Reports a template for moderation review. |
| `POST` | `/api/templates/from-trial/:trial_id` | Session | Creates a reusable template from an existing trial configuration. |

## Public University Routes

Base path: `/api/university`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/university/twitch-live` | Public, rate limited | Fetches live stream state from the Twitch API for a given channel, used by the public university page live section. |
| `GET` | `/api/university/youtube-live` | Public, rate limited | Fetches live stream state from the YouTube API for a given channel, used by the public university page live section. |
| `GET` | `/api/university/oembed` | Public, rate limited | Returns oEmbed metadata for supported embed URLs used by article editors and external platforms. |
| `GET` | `/api/university/:slug` | Public | Returns the public page configuration and summary content for a university. |
| `GET` | `/api/university/:slug/teams` | Public | Returns public team listings for a university. |
| `GET` | `/api/university/:slug/events` | Public | Returns public events for a university. |
| `GET` | `/api/university/:slug/events/:event_id/rsvp` | Session or public depending on page state | Returns the current user's RSVP state or public RSVP metadata for an event. |
| `POST` | `/api/university/:slug/events/:event_id/rsvp` | Session | Creates or updates the current user's RSVP for a public event. |
| `DELETE` | `/api/university/:slug/events/:event_id/rsvp` | Session | Cancels the current user's RSVP. |
| `GET` | `/api/university/:slug/achievements` | Public | Returns public achievements for a university. |
| `GET` | `/api/university/:slug/articles` | Public | Returns public article listings. |
| `GET` | `/api/university/:slug/articles/:article_slug` | Public | Returns one public article. |
| `GET` | `/api/university/:slug/internal-sections` | Public | Returns enabled internal section definitions used by public layouts. |
| `GET` | `/api/university/:slug/announcements` | Public | Returns announcement content for a university page. |
| `GET` | `/api/university/:slug/committee` | Public | Returns the public committee listing. |
| `GET` | `/api/university/:slug/members` | Public | Returns the public member directory when enabled by page settings. |
| `POST` | `/api/university/:slug/report-player` | Session, rate limited | Submits a welfare ticket about a university member. Supports anonymous submission — when `is_anonymous` is true the reporter's identity is stored only in `anonymous_reporter_id` and never exposed to committee. Auto-creates or links a welfare subject profile for the named subject user. |
| `POST` | `/api/university/:slug/report` | Public, rate limited | Submits a general report related to a university page or its content. |
| `GET` | `/api/university/:slug/games-showcase` | Public | Returns the games showcase section listing for a university's public page. |
| `GET` | `/api/university/:slug/match-results` | Public | Returns recent scrim or match result data for a university's public page. |

## User Routes

Base path: `/api/users`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/users/me` | Session | Returns the current user's profile and related summary data. |
| `GET` | `/api/users/mini/:userId` | Session | Returns a minimal user object used for lightweight lookups such as inline mentions or typeahead suggestions. |
| `GET` | `/api/users/:username` | Public | Returns a public user profile by username. |
| `GET` | `/api/users/me/profile-private` | Session | Returns private profile data used only by the signed-in owner. |
| `PUT` | `/api/users/me/profile` | Session | Updates the user's main profile fields. |
| `PUT` | `/api/users/me/game-profile` | Session | Creates or updates game-specific profile information for the current user. |
| `DELETE` | `/api/users/me/game-profile/:game_id` | Session | Removes a game-specific profile entry. |
| `POST` | `/api/users/me/banner-image` | Session, multipart upload | Uploads a profile banner image. |
| `PUT` | `/api/users/me/banner-focal` | Session | Updates banner focal point metadata. |
| `PUT` | `/api/users/me/profile-bg-focal` | Session | Updates profile background focal point metadata. |
| `POST` | `/api/users/me/profile-bg` | Session, multipart upload | Uploads a profile background image. |
| `PUT` | `/api/users/me/accent-color` | Session | Updates the user's profile accent colour. |
| `DELETE` | `/api/users/me/banner-image` | Session | Deletes the current banner image. |
| `DELETE` | `/api/users/me/profile-bg` | Session | Deletes the current profile background image. |
| `PUT` | `/api/users/me/profile-bg-full-page` | Session | Toggles whether the profile background is shown full page. |
| `PUT` | `/api/users/me/spotlight` | Session | Updates profile spotlight content or settings. |
| `DELETE` | `/api/users/me` | Session | Deletes or deactivates the current user's account. |

## Public Team Routes

Base path: `/api/teams`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/teams/:team_id` | Public | Returns the public-facing detail for one team. |
| `POST` | `/api/teams/:team_id/logo` | Committee or authorised session, multipart upload | Uploads a team logo. |
| `DELETE` | `/api/teams/:team_id/logo` | Committee or authorised session | Deletes the current team logo. |
| `PUT` | `/api/teams/:team_id/description` | Committee or authorised session | Updates the public team description. |
| `POST` | `/api/teams/:team_id/report` | Public, rate limited | Submits a report related to a team. |

## Scrims Routes

Base path: `/api/scrims`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/scrims/board` | Public with query constraints | Returns the scrim board with open requests and filter support. |
| `GET` | `/api/scrims/universities` | Public | Returns universities available for scrim filters or selectors. |
| `GET` | `/api/scrims/teams` | Public | Returns teams available for scrim filters or selectors. |
| `GET` | `/api/scrims/team/:team_id/results` | Public | Returns recent scrim result data for a team. |
| `GET` | `/api/scrims/my-matches` | Session | Returns the signed-in user's scrim matches and related actionable items. |
| `POST` | `/api/scrims/request` | Session | Creates a new scrim request. |
| `DELETE` | `/api/scrims/request/:id` | Session | Deletes a scrim request. |
| `POST` | `/api/scrims/board/:request_id/apply` | Session | Applies to an open scrim request. |
| `PUT` | `/api/scrims/application/:id/respond` | Session | Responds to a scrim application. |
| `POST` | `/api/scrims/invite` | Session | Creates a direct scrim invitation flow outside the public board. |
| `PUT` | `/api/scrims/match/:id/respond` | Session | Accepts or declines a scrim match invitation or pending state. |
| `PUT` | `/api/scrims/match/:id/cancel` | Session | Cancels a scrim match. |
| `POST` | `/api/scrims/match/:id/result` | Session | Submits a scrim result summary. |
| `PUT` | `/api/scrims/match/:id/confirm-result` | Session | Confirms a submitted scrim result. |
| `GET` | `/api/scrims/match/:id` | Session | Returns detailed scrim match data. |
| `POST` | `/api/scrims/match/:id/game` | Session | Adds a per-game result entry to a scrim match. |
| `PUT` | `/api/scrims/match/:id/game/:game_id/confirm` | Session | Confirms a per-game result record. |
| `PUT` | `/api/scrims/match/:id/game/:game_id/dispute` | Session | Opens or updates a dispute for one game result. |
| `PUT` | `/api/scrims/match/:id/dispute-result` | Session | Disputes the overall match result. |
| `POST` | `/api/scrims/match/:id/request-start` | Session | Requests match start confirmation from the opposing side. |
| `POST` | `/api/scrims/match/:id/confirm-start` | Session | Confirms match start. |
| `POST` | `/api/scrims/match/:id/cancel-start` | Session | Cancels a pending match start request. |

## Settings Routes

Base path: `/api/settings`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/settings` | Session | Returns user settings and preference data. |
| `PUT` | `/api/settings/personal-email` | Session | Updates the user's personal email address. |
| `PUT` | `/api/settings/notifications` | Session | Updates notification preference flags. |
| `PUT` | `/api/settings/university-email` | Session | Updates the stored university email. |
| `PUT` | `/api/settings/privacy` | Session | Updates privacy settings for profile and visibility behaviour. |
| `PUT` | `/api/settings/active-university` | Session | Switches the active university context for a user with multiple associations. |
| `PUT` | `/api/settings/push-preferences` | Session | Updates browser push notification preferences. |
| `PUT` | `/api/settings/discord-preferences` | Session | Updates Discord-related communication preferences. |
| `GET` | `/api/settings/data-export` | Session | Returns a JSON file download of all personal data held for the authenticated user. |

## Notifications Routes

Base path: `/api/notifications`

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | Session | Returns notifications for the current user. |
| `GET` | `/api/notifications/count` | Session | Returns unread notification count information. |
| `POST` | `/api/notifications/mark-read` | Session | Marks notifications as read. |
| `GET` | `/api/notifications/push-subscription/key` | Public | Returns the public VAPID key used for browser push subscription setup. |
| `POST` | `/api/notifications/push-subscription` | Session | Stores or updates the user's browser push subscription. |
| `DELETE` | `/api/notifications/push-subscription` | Session | Removes the user's browser push subscription. |

## Dashboard, Stats, And Error Intake

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard` | Session | Returns dashboard data for the signed-in user. |
| `GET` | `/api/stats` | Public | Returns public platform statistics and summary counts. |
| `POST` | `/api/errors/client` | Public, rate limited | Receives client-side error reports for logging and diagnostics. |

## Static Assets, Metadata, And SPA Pages

These routes are served directly by the Express app rather than a modular router file.

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| `GET` | `/images/*` | Public | Serves image assets from the repository image directory. |
| `GET` | `/public/uploads/*` | Public | Serves uploaded files from the configured uploads directory. |
| `GET` | `/public/logos/*` | Public | Serves uploaded or stored logo files. |
| `GET` | `/public/*` | Public | Serves static public assets. |
| `GET` | `/humans.txt` | Public | Returns project metadata intended for humans. |
| `GET` | `/robots.txt` | Public | Returns crawler rules. |
| `GET` | `/sitemap.xml` | Public | Returns a sitemap of public pages. |
| `GET` | `/university/:slug/articles/:article_slug` | Public | Serves or prerenders the article page route for the frontend. |
| `GET` | `/university/:url_slug/:gamename/trials` | Public | Serves the public trial signup frontend route. |
| `GET` | `/user/:username` | Public | Serves the public profile frontend route. |
| `GET` | `/team/:team_id` | Public | Serves the public team frontend route. |
| `GET` | `/universities` | Public | Serves the frontend universities listing route. |
| `GET` | `*` | Public | Final single page application fallback that serves the built client for unknown frontend paths. |

## Realtime Namespace

Socket.IO namespace: `/trials`

### Client To Server Events

- `join-trial`
  Joins a live trial room after permission checks.
- `lobby-update`
  Pushes a full lobby state update.
- `match-status-change`
  Updates an individual match status or winner.
- `round-update`
  Broadcasts or submits a round-level state change.
- `request-lock`
  Requests a lock on a lobby or editable unit so multiple coordinators do not overwrite each other.
- `release-lock`
  Releases a previously acquired live editing lock.

### Server To Client Events

- `presence-update`
  Sends the current list of connected users for a trial session.
- `lock-state`
  Sends the current lock ownership map.
- `lobby-updated`
  Broadcasts a lobby state change.
- `match-status-changed`
  Broadcasts a match result or status change.
- `round-updated`
  Broadcasts the latest round state.

## Keeping This File Updated

When a route is added, removed, renamed, or significantly repurposed, update this file in the same change set. The goal is that a developer can read this document from the repository root and understand the full surface area of the backend and the major frontend-served paths without having to inspect every route module first.
