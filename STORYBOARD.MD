# Project Storyboard

## Scope

This storyboard reconstructs the development history recorded in Git on the current local branch, `feat/marvel-rivals-game`, from the first commit on `2025-11-07` through `HEAD` on `2026-04-12` at commit `732f86c`.

It is based on:

- `628` commits reachable from `HEAD`
- `45` merge commits
- a local working tree that already contained this storyboard draft
- the current repository structure
- commit messages, merge history, README, and patch notes

Important limitation: this is exact with respect to what Git records, not necessarily exact with respect to every hour of work done. Where commit messages are vague (`fix`, `lol`, `wgawgwa`, `oops`), the surrounding commits and resulting codebase were used to infer the likely purpose of that work. Those inferred parts are marked as interpretation, not hard evidence.

## Authorship Notes

The history appears to be overwhelmingly yours, but committed under multiple Git identities that resolve to the same project owner:

- `Sneaky` - `479` commits
- `Nana Adjei` - `101` commits
- `sneaky` - `39` commits
- `Sneakynarnar` - `9` commits

That means the storyboard can reasonably be read as "what you did", while still noting where collaborator-style branching and PR merges were used.

## One-Line Summary

You started with a basic university esports society manager skeleton, then built trials management as the first serious workflow, expanded the project into a full operations platform for societies, stabilised it into releaseable versions, and then shifted into a much more deliberate engineering phase focused on security, validation, architecture, testing, backups, SEO, and onboarding UX.

## High-Level Timeline

| Period | What changed |
| --- | --- |
| `2025-11-07` to `2026-01-07` | Project bootstrap, first UI skeleton, home/university pages, OAuth/backend integration, early admin/committee dashboard |
| `2026-01-28` to `2026-02-19` | Trials became the core product area: signups, templates, ranking, websocket/live work, Discord, TrueSkill, schema expansion |
| `2026-02-20` to `2026-03-04` | Expansion from trials tool into full society platform: profiles, settings, scrims, reports, welfare, notifications, events, public pages, Discord automation, CI, tests, `v1.0.0` |
| `2026-03-05` to `2026-03-07` | Post-release hotfixing: migrations, trial signup, open enrollment, push notifications, richer Discord flows, uploads, profile/page improvements |
| `2026-03-08` to `2026-03-17` | Process reset into phased engineering work: security hardening, Zod validation, performance work, committee route split, service layer, test coverage, backups, SEO, server stats, crash fixes |
| `2026-03-18` to `2026-03-23` | Product expansion resumed: pre-trials, premium university pages, meetings, support server sync, scrim disputes/managers, alumni flows, society mail, changelog system |
| `2026-03-25` to `2026-03-31` | Public page system expansion, NSE achievement import, guided onboarding and demo walkthroughs, mobile fixes, TypeScript cleanup, `v1.2.2-beta` |
| `2026-04-01` to `2026-04-06` | Support server admin expansion, president-role syncing, scrim role announcements, About-page support links, and `v1.2.3-beta` release prep |
| `2026-04-07` | Bidirectional Discord ↔ platform committee role sync completed: roles now auto-assign on login and email verification from guild roles; Zod v4 regression fixes and expanded validation test coverage; `v1.2.4-beta` |
| `2026-04-08` | Multi-domain university email support landed, email-notification links now jump users straight to the relevant settings section, email deliverability was hardened, and several dashboard/navigation UX fixes were shipped ahead of `v1.2.5-beta` |
| `2026-04-11` | Performance and UX polish: particle system now scales by viewport width and hardware tier (CPU cores + RAM), reduced graphics mode added to homepage, template editor redesigned for clarity and mobile compatibility, email settings hash-scroll bug fixed; `v1.2.6-beta` |
| `2026-04-12` | Demo trial mode expanded into a free-play option: users can now skip the guided walkthrough and explore the organiser freely, choose the number of rounds (1–5) from the pre-trial page, and receive a completion screen either way; a "Try demo first" prompt was added to the Pre-Trial Setup entry point for first-time committee users; continued under `v1.2.6-beta` |
| `2026-04-13` to `2026-04-14` | Multi-game Discord server support landed: universities can link separate Discord servers per game, and trial and scrim workflows can draw channels from those servers; pre-trial setup gained a server picker with category-grouped channels; scrim boards gained per-game announcement channel config; society mail gained author-attributed content blocks; team management moved into a dedicated Manage Team modal; President role order is now locked; `v1.3.0-beta` |
| `2026-04-18` | Test coverage phase: committee, admin, Discord and trials test suites fully refactored and expanded; `adminRoutes.test.js` split into focused per-area files; SQL indexes added for all high-traffic join columns (`145_add_missing_indexes.sql`); EXPLAIN ANALYZE query plan comments added to key routes; `v1.3.1-beta` |
| `2026-04-19` to `2026-05-04` | Welfare system overhaul: subject profiles, evidence file uploads, multi-profile ticket linking with dual-enrollment support, Discord thread creation from the platform, `/welfare link` bot command, and a shareable anonymous public request form; welfare categories replaced with cheating and rule_breaking; auth reliability fixes; `v2.0.0` |
| `2026-05-04` | Data protection additions: Privacy Policy page at `/privacy`, personal data export from Settings (covers profile, game profiles, teams, committee roles, trial signups, notifications, and template upvotes as JSON); `v2.1.0-beta` |
| `2026-05-07` to `2026-07-30` | Committee tooling expansion: event visibility controls, meeting action items, attendance, minutes `.docx` export, public Help Centre with admin editor and screenshots, server-side demo trials, admin characters manager, British English pass, DB-probing health check |
| `2026-10-04` | Discord member trial signups: committee can add Discord server members to trials from a searchable, role-filtered picker without platform accounts; trial voice automation falls back to the stored Discord ID; signup email made optional; `v2.1.0` |
| `2026-10-04` | Demo trial fixes: server-side demos routed back to the real organiser so the chosen game, matchmaking and final teams work; demos blocked from all Discord automation; `v2.1.1` |
| `2026-10-04` | Demo walkthrough resilience: steps complete on named user actions so out-of-order exploration jumps the tour forward; exit and skip on every step; modal-close recovery; early-finish and reload desync fixed; `v2.1.2` |

## Major Feature Introduction Timeline

This section is useful if you need to explain not just "what phase happened when", but when the main platform capabilities first became visible in Git.

| Feature area | First clear introduction in Git | Notes |
| --- | --- | --- |
| Trials page skeleton | `2025-12-04` | First UI skeleton for the trials area |
| Home page and university page groundwork | `2026-01-06` | Early public-facing platform pages |
| OAuth/backend auth integration | `2026-01-06` | Merged through PR `#1` from `feature/backend-oauth` |
| Admin / committee dashboard | `2026-01-07` | First explicit dashboard commit |
| Trial signup flow | `2026-01-28` | Trials became a real user workflow |
| Pre-trial configuration | `2026-01-28` | Early setup/config work before live trials |
| Websocket-backed live trial updates | `2026-02-06` | First explicit realtime trials support |
| TrueSkill ratings | `2026-02-08` | Ratings system became formalised |
| Discord-linked trial/rating work | `2026-02-13` | Discord became part of trial operations |
| Public pages as a broader system | `2026-02-20` | Pages moved beyond simple placeholders |
| Discord integration as a platform feature | `2026-02-20` | Not just auth, but broader integration work |
| User profiles | `2026-02-21` | Public/member identity area starts becoming first-class |
| Settings page and admin user management improvements | `2026-02-24` | Account/settings and admin moderation matured |
| Official templates | `2026-02-26` | Templates became a managed product area |
| Platform reports / moderation reports | `2026-02-26` | Reporting entered admin workflows |
| Welfare tickets | `2026-02-26` | Welfare became its own committee system |
| Transactional email notifications | `2026-02-26` | Email moved into operational tooling |
| Team activation/deactivation and richer team admin flows | `2026-02-26` | Team lifecycle management became explicit |
| Custom error pages | `2026-02-27` | Reliability and production UX work |
| About page | `2026-02-27` | Public information/docs-facing platform page |
| Broader Discord feature set | `2026-03-01` | Discord became a major product pillar |
| Team logos and descriptions | `2026-03-03` | Team public identity improved |
| Team categories and category rankings | `2026-03-03` | Teams gained more structured competition grouping |
| Notifications system and bell UI | `2026-03-03` | In-app notifications became user-facing |
| Event management / RSVP / reminders | `2026-03-03` | Events became a first-class committee workflow |
| Functional dashboard covering teams/events/scrims/trials/notifications | `2026-03-03` | Dashboard matured into the operational hub |
| CI/CD and advanced logging | `2026-03-03` to `2026-03-04` | GitHub Actions, container publishing, improved logging |
| Automatic DB migrations at startup | `2026-03-04` | Deployment/runtime reliability improved |
| Web push notifications | `2026-03-06` | Push delivery added beyond email/in-app |
| Discord slash-command expansion | `2026-03-06` | Bot became a richer operations surface |
| Lobby mode for trials | `2026-03-06` | Trial running model expanded beyond team allocation |
| Trial chat | `2026-03-07` | Live trial collaboration improved |
| Automated backup system | `2026-03-15` | Admin/ops tooling became more production-minded |
| Server stats panel | `2026-03-16` | Admin observability feature |
| Branded ErrorBoundary and client error reporting | `2026-03-17` | Frontend resilience improved |
| Pre-trial endpoint and richer trial signup cards | `2026-03-18` | Trials entered a more refined iteration |
| Premium university page title/section styling | `2026-03-19` | Public page theming became a premium feature |
| Meetings system | `2026-03-20` | Committee meetings became a dedicated product area |
| Platform support server integration | `2026-03-20` | Cross-server role sync and invite logic added |
| Scrim disputes, managers, and transparency | `2026-03-22` | Scrims became much more complete operationally |
| Alumni applications and reverification | `2026-03-22` | Membership lifecycle broadened |
| Society mail | `2026-03-22` to `2026-03-23` | Inter-society communication became built in |
| Changelog system | `2026-03-22` to `2026-03-23` | Release comms moved into the platform |
| 12 new public page section types | `2026-03-25` | Page builder became significantly more powerful |
| NSE achievement import | `2026-03-25` | External content import tooling added |
| Guided setup walkthrough | `2026-03-25` | Onboarding became productised |
| Guided demo trial walkthrough | `2026-03-26` | Trial training and learnability improved |
| Bidirectional Discord committee role sync on login | `2026-04-07` | Platform auto-assigns committee roles from Discord guild roles at login and email verification, closing the gap where Discord-role holders had to wait for manual assignment |
| Multi-domain university email support | `2026-04-08` | University verification and joining can now recognise more than one allowed email domain, reducing friction for students on alternate campus addresses |
| Hardware-aware particle scaling and reduced graphics mode | `2026-04-11` | Particle count now adjusts automatically based on viewport width and detected CPU/RAM tier; a user-controlled reduced graphics toggle was added to the homepage with localStorage persistence |
| Free-play demo mode and onboarding prompt | `2026-04-12` | Demo trial can now be run in free-play (no walkthrough overlay), with a persistent walkthrough toggle and configurable round count on the pre-trial page; new users are prompted to try the demo before accessing Pre-Trial Setup on a real trial |
| Multi-game Discord server support | `2026-04-13` | Universities can link separate Discord servers per game; trial channel picker and scrim notification config can draw from game-specific servers rather than only the main university server |
| Pre-trial Discord server picker | `2026-04-13` | Committee sees a server picker with channels grouped by Discord category before starting a trial session, replacing the flat unfiltered channel list |
| Per-game scrim announcement channels | `2026-04-13` | Scrim boards can route Discord announcements to game-specific channels; each game's announcement channel is configurable independently |
| Welfare subject profiles | `2026-04-19` | Committee can view a unified profile per subject consolidating real name, student ID, aliases, all linked tickets, and combined evidence — including for unregistered students |
| Welfare evidence uploads | `2026-04-19` | File attachments can be added to welfare tickets; all evidence for a subject is surfaced together in the profile view |
| Multi-profile ticket linking and dual-enrollment welfare support | `2026-04-19` | A single ticket can be linked to more than one subject profile; students enrolled at multiple universities are handled correctly across both profiles |
| Discord welfare thread creation from platform | `2026-04-19` | Committee can create a private Discord thread for a welfare case directly from the platform; the thread link is saved to the ticket |
| `/welfare link` bot command | `2026-04-19` | Students can attach their Discord account to an open welfare request using the bot command, enabling identification without breaking submission anonymity |
| Shareable anonymous welfare request form | `2026-04-19` | A public submission page is available so committees can share a direct link for welfare reports outside the main platform |
| Meeting action items and minutes export | `2026-05-13` | Meetings track action items and attendance in real time, and minutes export to `.docx` with optional Discord posting |
| Public Help Centre | `2026-06-08` | DB-backed help topics with an admin editor, step screenshots, and light/dark mode |
| Server-side demo trials | `2026-06-15` | Committees can spin up demo trials populated with synthetic players to rehearse running a trial |
| Discord member trial signups | `2026-10-04` | Committee adds Discord server members to trials from a role-filtered picker without platform accounts; voice-channel automation uses the stored Discord ID |

## Detailed Storyboard

### 1. Bootstrap and First Direction

**Dates:** `2025-11-07` to `2026-01-07`

This phase shows the project starting twice in practice: an isolated initial commit in November, then a more active restart in early December that becomes the real base of the current product.

Direct Git evidence:

- `2025-11-07` `89ddae6` - `Initial commit`
- `2025-12-02` `828c8a3` - `Initial commit`
- `2025-12-04` `40b1919` - `Initializes trials page UI skeleton`
- `2025-12-04` `0ee3919` - `Adding some front end functionality`
- `2026-01-06` `b9ad195` - merge of `feature/ui-skeleton-test` into `dev`
- `2026-01-06` `07ae82f` - `updating home page / uni page`
- `2026-01-06` `162a463` - merge PR `#1` from `feature/backend-oauth`
- `2026-01-07` `b1bbdcc` - `admin / committee dashboard`
- `2026-01-07` `f16c48a` - `updating and polishing`
- `2026-01-07` `9a6a9f6` - merge PR `#2` from `feature/dashboard`

Interpretation:

- You were initially proving out the idea with UI-first work, especially around a trials page and public-facing pages.
- By early January the project direction had settled: this was not just a landing page or student directory, but a platform with authentication, a university page, and an admin/committee dashboard.
- `2026-01-06` is the first clear point where backend auth/OAuth becomes part of the product architecture.
- `2026-01-07` is the first clear point where the admin and committee dashboard becomes an explicit feature rather than an implied future goal.
- The use of feature branches and PR merges from the beginning suggests you were already treating the repo as a real software project rather than a throwaway prototype.

Report angle:

- "The project began as a UI skeleton and quickly pivoted into a structured full-stack platform with branch-based development, OAuth integration, and administrative dashboards."

### 2. Trials Became the First Real Product

**Dates:** `2026-01-28` to `2026-02-19`

This is the first strong product wave. Most of the work is about getting trials from a concept into an operating system for signups, configuration, ranking, and live coordination.

Direct Git evidence:

- `2026-01-28` `e9a0044` - `making trials sign up page`
- `2026-01-28` `0531929` - `linking trials to trial page`
- `2026-01-28` `b22df1c` - `Starting to add pretrial configs etc`
- `2026-01-30` `efe431e` - `Using british spellings, fixing organise trials issue`
- `2026-02-04` `8176fda` - `Templates rank updated etc`
- `2026-02-06` `0cd26c5` - mobile friendliness and new weapons
- `2026-02-06` `e33d211` - `adding websockets`
- `2026-02-06` `50f1349` - merge PR `#3` from `feature/linking-trials-to-dashbaord`
- `2026-02-08` `ed0bdf1` - `trial loop`
- `2026-02-08` `5a7e333` - `TrueSkill ratings`
- `2026-02-11` `db1b3b1` - `Trial enhancements`
- `2026-02-13` `d8b61a0` - `discord and ratings`

- `2026-02-19` `aa8afbd` - `A lot of stuff I forgot to commit`
- `2026-02-19` `4a81320` - `docker stuff`
- `2026-02-19` `1f2f48f` - `Schema.sql update`
- `2026-02-19` `3bb5091` - `fixing csv`
- `2026-02-19` `9e2c7c3` - merge PR `#4` from `feature/functional-trial-page`

What this phase appears to include:

- trial signup UI and routing
- pre-trial configuration
- template/rank work
- websocket support for live trial updates
- a trial session loop
- TrueSkill-based rating logic
- Discord-connected trial workflows
- Docker and schema work to support more stable local/dev environments

Interpretation:

- Trials were the first area where the project stopped being a general management app and became operational software.
- You were solving both product and systems problems at once: page flows, rating logic, real-time communication, data shape, and deployment/development ergonomics.
- This is also the phase where the product first gained a distinct internal workflow for organisers: signups, live trial state, ratings, and Discord-assisted operation.

Report angle:

- "The first substantial vertical slice was the trials system, which evolved from a signup page into a live, websocket-enabled, rating-driven workflow integrated with templates and Discord."

### 3. Expansion into a Full Society Platform

**Dates:** `2026-02-20` to `2026-03-04`

This is the biggest functional expansion in the repository. The product moves beyond trials and turns into a broad operations platform covering users, teams, pages, moderation, welfare, notifications, and administration.

#### 3.1 Core platform features and committee/admin tooling

Key evidence from `2026-02-20` to `2026-02-27`:

- `2809fa4` - `pages`
- `3bd1aa5` - `Added discord intergration`
- `42d180a` - `bug fixes`
- `a78afd3` - `added testing capabilities`
- `8873b49` - `User profiles`
- `7d072bc` - `Light mode and profile updates`
- `0519275` - `university tweaks`
- `1fa43a4` - `database update and adding new hereos`
- `abd5081` - `adding scrims`
- `05d674a` - large UI/UX batch across nav, profile, team pages, committee, pronouns, auth errors
- `8aca2dd` - settings page and admin user management improvements
- `a1cfa41` / `4d3d66f` / `59e1751` - committee team creation and data/query fixes

Then `2026-02-26` is a major feature burst:

- `a987c3b` - global and per-route API rate limiting
- `00c3ea5` - rename upvotes to favourites in templates
- `2e649a8` / `7f38d14` - official trial templates and richer seed data
- `2d02126` - split university members tab into public and members-only areas
- `390cd81` - platform report table, endpoints, and admin UI
- `f4cba31` / `96b87c3` / `892931c` - welfare ticket system with notes, history, and improved state handling
- `f6e1ba9` - transactional email notifications and notification preference expansion
- `e31a096` - team activation/deactivation
- `63417e3` - searchable player picker for captain selection

Then `2026-02-27` focuses on reliability and UX:

- error pages for `404/429/500`
- session/rate limiter fixes
- untracking uploads and creating upload dirs on startup
- Discord verified-role timing fixes
- better server-error vs not-found distinctions
- mobile friendliness
- about page and mobile rendering fixes
- team links/logos on committee and public views
- permission fixes for presidents and committee roles

Interpretation:

- This is where the repo becomes a real platform for running a society, not just managing trials.
- You added moderation/reporting, welfare, email, public/private visibility rules, settings, admin tools, and committee permissions in a compressed period.
- Feature-wise, this is the point where several major systems first become clearly visible:
  - `2026-02-21`: user profiles
  - `2026-02-24`: settings page and stronger admin user management
  - `2026-02-26`: official templates, reports, welfare tickets, email notifications, team lifecycle controls
  - `2026-02-27`: custom error pages, about page, mobile-focused reliability improvements

#### 3.2 Discord, events, live operations, and release hardening

Key evidence from `2026-03-01` to `2026-03-04`:

- `9690b29` - `feat: Discord features`
- `73e6b63` / `ae09935` - OG tags, no-show flow, email improvements, and richer sharing metadata
- `4556de5` - captain-controlled team logos and descriptions
- `d5ed617` - team categories with per-category ranking
- `1c1d6de` / `27452c5` / `72fff7c` / `c6b6264` - notifications table, bell UI, event management, RSVP, reminders, Discord scheduled event publishing
- `049d269` - functional dashboard covering teams, events, scrims, trials, notifications
- `f366015` / `e33deb7` / `dd4aacd` / `a310f3a` - role mapping fixes, import from Discord, dual enrollment, dashboard propagation
- `a91094e` / `3212b3c` / `5208db7` - advanced logging, GitHub Actions, Docker build/push workflow
- `0a4801a` - auto-import Discord welfare forum posts
- `a45af86` through `81e2b37` - extensive repair and expansion of server and client test coverage
- `33d3660` - version display on homepage footer (`v1.0.0`)
- `4a0ca91` - merge PR `#7` for `release/v1.0.0`

Interpretation:

- You were preparing the project for a real release by adding operational polish: dashboards, notifications, event tooling, metadata, CI, Docker, and broad test coverage.
- The README and patch notes later describe this release as the initial stable beta baseline, and the commit trail supports that.
- `2026-03-03` is especially important because the dashboard stops being just an admin shell and becomes a functional operational centre for teams, events, scrims, trials, and notifications.
- The same day also marks the first clear arrival of the notifications system and committee event-management workflow as first-class features.

Report angle:

- "The project’s second major phase transformed it into a broad society operations platform with public pages, committee tooling, moderation, notifications, Discord automation, and a release-oriented testing/CI push culminating in v1.0.0."

### 4. Immediate Post-Release Hotfixing and Product Deepening

**Dates:** `2026-03-05` to `2026-03-07`

After `v1.0.0`, the pace stays high, but the nature of the work changes: you are clearly reacting to real defects and edge cases while still expanding the product.

Direct Git evidence:

- `2026-03-05`:
  - `e97e8a1` - fix duplicate database/events behaviour
  - `717b9fb` - migration fixes
  - `c12acbd` / `6400912` - permissions migration and seed SQL corrections
  - `fcdc85b` - merge PR `#8` for `hotfix/1.0.1`

- `2026-03-06`:
  - multiple migration repairs and audit work (`9d7fbd1`, `4be2c70`, `a79fcdd`)
  - unauthenticated/open-enrollment/trial-signup fixes (`02a474c`, `5fe856b`, `469ce46`)
  - trial editing, role descriptions, signup persistence, wording, pronouns, verify-email/auth success fixes (`4634cb5`, `913deed`, `45b46f2`, `3311135`)
  - web push notifications and richer Discord embeds (`9591738`, `f7eb583`, `fe8ad51`)
  - trial-start notifications and lobby mode (`5104c43`, `2a4e884`)
  - per-team rating and report win gate fixes (`f2ba7f3`)
  - merges `#9` and `#10` for `hotfix/1.0.2`

- `2026-03-07`:
  - uploads/logos moved outside repo via env vars and Docker volumes (`adc4ac1`, `2488ed8`, `337e171`)
  - profile, focal-point, template, and dashboard improvements
  - clearer save workflows in page builder
  - no-show marking, rating separation, fair spectator rotation, games-played display
  - trial chat, notification redesign, Discord DM channel work
  - `50b823d` - `docs: map existing codebase`

Interpretation:

- The team was already in post-release support mode.
- At the same time, usage of the product appears to have surfaced new needs: push notifications, safer file persistence, trial operator tools, and more refined profile/page editing.
- `2026-03-07` ends with a documentation turn, which is the clear transition into the next major phase.
- `2026-03-06` also stands out as the point where notifications broadened significantly: web push, richer Discord interactions, trial-start notifications, and expanded bot commands.

Report angle:

- "Immediately after release, development shifted into rapid hotfixing, migration repair, UX cleanup, and infrastructure hardening while continuing to extend trials and notifications."

### 5. Engineering Process Reset: Documented Phases and Hardening Work

**Dates:** `2026-03-08` to `2026-03-17`

This is the most structurally different phase in the entire history. Instead of feature-first commit bursts, you introduced a documented execution framework with phase plans, validation strategies, summary documents, and checkpoint-style implementation.

The Git history shows a clear change in working style:

- mapping the codebase
- defining requirements and a roadmap
- creating phase-specific context docs
- implementing work in numbered plans
- verifying and documenting completion

This looks like a deliberate shift from fast iterative building to controlled engineering and stabilisation.

#### 5.1 Phase 1: Security hardening

Key evidence on `2026-03-08`:

- requirements and roadmap docs (`abc413f`, `8ce6b2b`, `a02f50a`)
- phase 1 context/research/validation docs
- `050c547` - production env validation and removal of hardcoded session fallback
- `2d3e1e9` - winston logging in entry points
- `0e4ee3e` - upload allowlist tightening and rate limiting for trials
- `a3a075a` - president checks moved to `is_president`
- `c622171` - sanitise HTML in user-controlled fields
- follow-up test and CI handling around `SESSION_SECRET`

Meaning:

- You recognised production-readiness risks and treated them as a discrete engineering phase.

#### 5.2 Trial fixes, then a larger roadmap

Also on `2026-03-08` and `2026-03-09`:

- you briefly created and then removed roadmap phases related to CDN work
- you added a dedicated trial fixes phase
- `3ddaf1a` on `2026-03-09` overhauled trial rating UX and fixed template role saving
- a long tail of manual visual and live-trial fixes followed before merge PR `#13` on `2026-03-15`

Meaning:

- You were still balancing planned engineering work with immediate product correctness.

#### 5.3 Phase 2: Validation and migration integrity

Evidence on `2026-03-15`:

- `af285e9` - install Zod and create validation middleware
- `2211c13`, `07e9530`, `50023ad` - Zod validation rolled across auth, scrims, users, settings, admin, and committee routes
- `3c69666`, `500e221`, `70a9a85` - migration prefix cleanup, linting, and migration correctness
- a cluster of test-fix commits to align schemas and route behaviour with the new validation layer
- merged as PR `#14`

Meaning:

- You standardised input validation and started treating migration consistency as an explicit quality target.

#### 5.4 Phase 3: Performance

Evidence on `2026-03-15`:

- `761f21e` - eliminate N+1 patterns and optimise hot-path queries
- `71515f4` - follow-up fix for imports and cron reminder seeding tests
- merged as PR `#15`

Meaning:

- Once validation was in place, you turned to backend query efficiency.

#### 5.5 Phase 4: Architecture split

Evidence on `2026-03-15`:

- `bdf6c5a` - split committee monolith into `13` domain-specific route files
- `cd08e65` - rename `discord.js` route module to `discord-integration.js`
- `19fea80` - complete deletion of old monolithic route surface
- merged as PR `#16`

Meaning:

- This was a real maintainability refactor, not cosmetic cleanup.
- The repository structure today still reflects this change in [`server/routes/committee/`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/server/routes/committee).

#### 5.6 Phase 5: Frontend service layer

Evidence on `2026-03-15` to `2026-03-16`:

- `53eda8d` - create shared `services/api.ts`
- `d62bfe4` - create all `13` domain service stubs
- component-by-component migration of committee, page, admin, public, user, settings, scrims, auth, teams, templates, and trials UI
- `1b83d13` - zero raw `fetch` calls outside `services/`
- phase completion docs on `2026-03-16`

Meaning:

- You replaced ad hoc client networking with a proper service layer.
- This is one of the clearest architectural maturation points in the repo.

#### 5.7 Phase 7: Test coverage

Evidence on `2026-03-16`:

- database factory helpers
- migration of committee tests into domain-specific files
- broader discord route tests
- extended trials and admin route coverage
- removal of legacy committee test file after migration
- completion/verification docs for the phase

Meaning:

- You invested in test structure, not just test count.
- The current [`server/tests/app/committee/`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/server/tests/app/committee) layout is a direct result.

#### 5.8 Phase 9: Backups and SEO

Evidence:

- `ed7838b` / `d37e24d` / `d7fb816` / `3344a6f` / `f63f971` / `3b0996b` on `2026-03-15` - automated DB backups with `pg_dump`, cron, admin API/UI, tests, Docker support
- `426eb7b`, `aa7813a`, `bf128b0` on `2026-03-16` - `robots.txt`, `sitemap.xml`, `humans.txt`, canonical tags, dynamic OG routes

Meaning:

- You broadened "quality" beyond correctness into operability and discoverability.

#### 5.9 Phase 10 and crash-fix follow-up

Evidence on `2026-03-16` to `2026-03-18`:

- `ca0f1fa` / `5a945bb` - server stats endpoint and admin panel
- `d2cf147` - Discord DM / `PLATFORM_URL` fix
- `82d2903` - hero section and viewport fix
- merge PR `#18`
- `7875c1e` / `7b3be23` / `5429ee3` - admin crash + version file + Docker/CI follow-up
- `14987a1` / `307875f` / `2c46743` / `aec5a3c` / `b4187c5` / `fde0ce0` / `7fc6644` - ErrorBoundary, error reporting, more permission guards, source-map control
- merges `#19`, `#20`, `#21`, `#22`, `#23`, `#24`

Interpretation:

- Even inside the process-heavy phase, real production issues still drove hotfixes.
- You used the new structure to deliver both long-term improvements and urgent crash fixes.

Report angle:

- "Mid-project, development shifted from feature bursts to a phase-driven engineering process emphasising security, validation, architecture, testability, operability, and controlled implementation."

### 6. Product Expansion Resumed: Trials, Premium Pages, Meetings, Scrims

**Dates:** `2026-03-18` to `2026-03-23`

After the engineering hardening phase, the history swings back toward feature work, but on a more mature technical base.

#### 6.1 Trials deepening

Evidence on `2026-03-18`:

- richer signup cards with rank icons and resolved character details
- pre-trial endpoint and numeric rating input
- seeding isolation and metric/template fixes
- multiple migrations and query-shape changes
- save teams / finish trial workflow work

Even where commit messages are poor, the cluster clearly points to a large block of trial workflow iteration.

#### 6.2 Premium university pages and committee UX

Evidence on `2026-03-19`:

- soft-deleted users removed from surfaces
- premium university page title themes
- committee public tab
- self-edit phrases for committee members
- handover pre-assignment
- inactive team pill
- premium section heading styles
- subtitle/backend whitelist fixes
- page preview and universities listing fixes

Meaning:

- The public university page system was becoming a product in its own right, not just a support page.

#### 6.3 Meetings and support server integration

Evidence on `2026-03-20`:

- meeting management schema (`migration 111`)
- meetings backend routes and cron reminders
- Discord voice attendance auto-detection
- meetings UI
- invite/manual attendee UX
- platform support server integration with role sync and banners
- reactive sync on committee/admin/university changes

Meaning:

- Society operations broadened from teams/events/trials into committee governance and support-community management.
- `2026-03-20` is the clearest "major feature day" in this area because meetings and support-server sync both arrive as recognisable systems rather than scattered helper functionality.

#### 6.4 Scrims, alumni, reverification, and release `1.1.0`

Evidence on `2026-03-22`:

- route/migration/Zod fixes
- restore Scrims admin nav
- substantial scrim feature burst: managers, disputes, team picking, result transparency, request flow changes
- alumni applications, members portal, student reverification
- trial-test updates
- merge PR `#27`
- `f98a581` - version uprev
- `8cf7cdd` - merge PR `#28` for `release/1.1.0`

Meaning:

- This release consolidates scrims and membership lifecycle features into the core platform.
- `2026-03-22` is the first point where scrims look feature-complete enough to describe as a full workflow: managers, disputes, result transparency, request-flow fixes, and admin routing all appear together.

#### 6.5 Society mail and changelog

Evidence on `2026-03-22` and `2026-03-23`:

- `adc02a1` / `2d5a326` - society mail and changelog work
- `330ab13` - add [`PATCHNOTES.md`](/home/sneaky/GitRepos/sneakys-esport-soc-manager/PATCHNOTES.md)
- README updated for changelog features
- version bumped to `1.1.2-beta`
- test fixes and edit-flow tests for changelog manager
- merge PR `#30`

Meaning:

- You started documenting releases inside the product and repo, which is another sign the project had moved into a maintained platform state.
- It is also the first clear introduction of society mail and public/admin changelog management as named platform capabilities.

Report angle:

- "Once the engineering base was hardened, feature work resumed with deeper trials functionality, premium public-page styling, committee meetings, support server sync, scrim dispute workflows, alumni/reverification flows, and internal communication tooling."

### 7. Public Page Builder Expansion and Guided Onboarding

**Dates:** `2026-03-25` to `2026-03-31`

This is the final major wave in the current branch, and it is split between two themes: expanding the public content system and making the platform easier for new committee users to learn.

#### 7.1 Expanded page section system and achievement import

Evidence on `2026-03-25`:

- `eca5540` - `12` new page section types with backend endpoints and full test coverage
- `701eabc` - heading alignment and trophy cabinet achievement selection
- `2c46adc` / `4f4a0c2` / `4e1d229` / `d232e6f` - NSE achievement import API, service layer support, modal UI, AchievementsManager integration
- `b9c6e8c` - scraper selector fix
- `588a89e` / `98ae68f` / `7b497b7` - imported achievements hidden by default, duplicates skipped, visibility toggle, alias mapping, mass delete, remapping
- `2856add` - replace native alerts/confirms with dialog system
- `432f46b` - `Release: v1.2.0-beta`
- `1966843` - merge PR `#31`

Meaning:

- The university page builder became much more expressive and editorial.
- You also tightened moderation/review controls around imported content.
- `2026-03-25` is therefore the first date where the public page system can reasonably be described as a configurable content-management feature rather than just a profile page builder.

#### 7.2 Guided setup and demo trial walkthroughs

Evidence on `2026-03-25` to `2026-03-27`:

- `2f0c1c2` - guided setup walkthrough, onboarding banner, president Discord auto-assign
- `3a750f8` - guided demo trial walkthrough with spotlight overlay
- `622b9d3` - pre-invite committee members by Discord username
- long sequence of walkthrough fixes for tooltips, overlays, step progression, modal positioning, highlights, right-click actions, drag interactions, and demo flow correctness
- `8e41acd` / `a92beca` / `1df24b8` - student email verification tooling and committee member assignment adjustments
- `055cd0b` - update `1.2.1 beta` release notes

Meaning:

- You had reached the point where onboarding and learnability mattered enough to justify a guided product experience.
- That usually happens only once a product is functionally broad enough to overwhelm first-time users.
- `2026-03-25` marks the first guided setup experience, while `2026-03-26` marks the first guided demo-trial experience specifically for teaching trial operations.

#### 7.3 Mobile and TypeScript cleanup

Evidence on `2026-03-27` to `2026-03-31`:

- test fixture user additions to seed data
- mobile walkthrough support improvements
- resolve all client TypeScript errors
- mobile tooltip, action-menu, attendance-step, and persistence fixes on `2026-03-30`
- `22a62d3` - TypeScript cleanup and minor bugs
- `76fbee1` - add `v1.2.2-beta` patch notes
- `3ed49f5` - AdminOverview crash fix
- `c20bc5c` - `saveTeams` typing fix and hide `president_discord_id` in edit modal
- `7c4cdf4` - clarify long-term maintenance on about page

Meaning:

- The branch ends in polish mode: fewer net-new systems, more compatibility, mobile usability, typing correctness, and documentation clarity.

Report angle:

- "The final branch phase focused on making the platform more expressive for societies and more teachable for committee users, then finished with mobile polish, typing cleanup, and release-note/documentation maintenance."

#### 7.4 Support server admin maturity and release follow-up

Evidence on `2026-03-31` to `2026-04-06`:

- `a816606` - support server upgrade work covering president role handling, sync-all, scrim roles channel support, and scrim announcements
- `9e6ea74` - auto-assign president role and sync support-server membership on sign-in
- `43b1e9a` / `70d761d` - make support-server upgrades safer against older database states
- `9c80415` - show university logos in the support-server manager
- `451ff64` - add support Discord invite on the About page and surface Twitch configuration errors more clearly
- `b9dbb5d` - pass Twitch and YouTube API keys into Docker so live content works when configured

Meaning:

- After the walkthrough/mobile push, attention shifted back to operational Discord tooling.
- The support server moved from a basic role-sync concept into a more fully managed system with president-role handling, game ping-role administration, manual resync controls, and scrim announcement support.
- The final commits in the range are mostly release-quality follow-up: clearer support/discoverability on the About page, safer compatibility when migrations lag behind, and configuration fixes so streaming features work in Docker deployments.

Report angle:

- "The branch closed by deepening the support-server integration into a practical admin tool, while also tightening deployment configuration and user-facing support/discovery around public live-content features."

### 8. Performance Polish and UX Refinement

**Dates:** `2026-04-09` to `2026-04-11`

This short phase focuses on runtime performance and usability detail rather than new features.

Direct Git evidence:

- `2026-04-11` - responsive particle scaling by viewport width
- `2026-04-11` - hardware-aware particle count using `navigator.hardwareConcurrency` and `navigator.deviceMemory`
- `2026-04-11` - reduced graphics toggle with `localStorage` persistence, floating homepage button
- `2026-04-11` - `CreateTemplateModal` redesign: CSS variable styling, mobile flex-wrap roles, metrics section with explicit score-range and weight labels, role applicability checkboxes
- `2026-04-11` - hash-scroll bug fix in settings page (`#email-notifications` effect now depends on `isLoading`)
- `2026-04-11` - `v1.2.6-beta`

Meaning:

- The particle system went from a fixed configuration to a tiered responsive system that degrades gracefully across device classes without requiring user action.
- The reduced graphics toggle gives users on older hardware an explicit escape hatch, with the preference surviving navigation and revisits.
- The template editor was the first committee-facing form to be meaningfully redesigned post-release: the metrics fields were opaque and the mobile layout was broken, so this was a correctness fix as much as a polish pass.
- The email settings scroll bug is a good example of an SPA-specific timing hazard: the effect ran before the loading state had resolved, so the target DOM element did not yet exist.

Report angle:

- "Development continued with a performance and usability polish pass: the homepage particle animation now adapts to the user's hardware and screen, committee template editing was made clearer and mobile-safe, and a timing bug in the settings deep-link flow was resolved."

### 9. Demo Mode Expanded: Free-Play and Onboarding Prompt

**Dates:** `2026-04-12`

This short phase extends the guided demo trial into a configurable free-play mode and adds a first-time user prompt at the Pre-Trial Setup entry point.

Direct Git evidence:

- `4f270b0` - `feat: free-play demo mode + try-demo-first modal`
- `0343b97` - `fix: demo free-play round progression and match completion gate`
- `732f86c` - `fix: demo walkthrough visibility, stale stage on reload, free-play completion`

What this phase includes:

- `DemoTrialContext` gains `skipWalkthrough`, `demoMaxRounds`, `demoComplete`, `markDemoCompleted`, and `resetDemoStageForNewRun` — all new context values with localStorage persistence
- A walkthrough on/off toggle and a rounds stepper (1–5) appear on the demo pre-trial page; the toggle is disabled while the walkthrough is active to prevent conflicting state
- `DemoWalkthrough` is always mounted so the completion screen can display in both guided and free-play modes; the step overlay is gated inside the component rather than at the layout level
- `TrialSignupsList` checks for a completed demo before allowing access to Pre-Trial Setup; first-time users see a modal offering to try the demo or continue anyway
- The "Save as Official Teams" button reads "Save teams / End demo" in demo mode and triggers the completion screen regardless of walkthrough state
- The desktop-recommendation hint in step 1 is now suppressed on desktop viewports
- A stale `demoStage` bug from a previous completed session no longer loads into the final-teams view; `resetDemoStageForNewRun()` clears it on each fresh run

Meaning:

- The demo system has matured from a single-path walkthrough into a two-mode experience: guided for first-time learners, free-play for users who want to explore the organiser on their own terms.
- The "Try demo first" modal is the first explicit onboarding gate in the committee flow — it signals that the product is confident enough to present structured learning as the recommended path before real operations.

Report angle:

- "The demo trial was extended into a self-directed mode where users control pacing, round count, and overlay visibility, and new committee users are now nudged toward the demo before running their first real trial. These changes shipped as part of v1.2.6-beta."

## Trials Recommendation Engine

### Round Recommendations

Team recommendations proceed through four phases. First, an information score is calculated for each player-role pairing using the formula sigma raised to explorationWeight, multiplied by (0.3 plus 0.7 times comfort divided by 10), where sigma represents uncertainty in a player's role proficiency. The explorationWeight parameter decreases from 1.0 to 0.3 as the trial advances, with a minimum of 0.3 to ensure continuous information gathering. Second, players with a below-average match count receive a fairness rotation boost scaled by SIGMA_DEFAULT multiplied by 0.15, prioritising those who previously spectated. Third, a greedy assignment fills role slots by selecting the highest-scoring available player-role pair. Fourth, a serpentine draft allocates players to teams based on average mu, followed by up to 20 swap iterations to minimise the difference between team averages. Only role-relevant metrics are rateable; for example, a Tank player cannot be assessed on healing output.

The tapering of exploration weight reflects the core design philosophy: early rounds prioritise information gathering over balance, while later rounds emphasise impartiality and competitive balance, as individual ability is more accurately assessed in balanced matches.

The Manual Adjust modal operates on local state and propagates changes only on save, allowing multiple operators to edit simultaneously without conflict. Players can be moved between role slots or into the unassigned pool, with character selections adding to future role comfort scores. A client-side Auto Assign feature handles remaining unassigned players by sorting on role comfort with trial rating as a tiebreaker, without applying exploration weight or swap balancing. Players can also be right-clicked from the unassigned pool to be placed directly into a position or marked as not present, excluding them from future rounds.

The real-time layer uses Socket.IO on a dedicated /trials namespace, with authentication verified during the HTTP upgrade. Per-session server memory maintains presence, lobby locks with a five-minute TTL, team and lobby claims, metric modal state, and a rolling 100-message chat buffer. Lobby writes use jsonb_set to target specific paths, supporting concurrent edits without full state overwrites. Socket state is memory-only, meaning a server restart clears all state and multi-instance deployment is not currently supported; a Redis-backed solution is planned. Discord voice presence is integrated into the socket loop, displaying a live indicator of participants in the staging channel before match commitment, with teams subsequently moved into bot-created voice channels. Metric scores are classified as draft or final, with score adjustments broadcast in real time to all operators; only final submissions are written to the database.

### Final Team Recommendations

Once all trial rounds are complete, `generateFinalTeams` produces the recommended competitive roster splits (A Team, B Team, and so on). The algorithm differs substantially from round recommendations because the goal shifts from information maximisation to accurate skill ranking.

**Blended player score.** Each player's base score is their `trialRating` (0–100, derived from the precision-weighted average of per-role TrueSkill mu values across the trial). Two optional biases can adjust this:

- `rankBias` (0–100%): blends in the player's pre-trial rank order, normalised to a 0–100 scale using the highest observed rank as the denominator. A bias of 30 means the final score is 70% trial rating and 30% normalised rank, allowing pre-existing competitive rank to influence placement when the trial alone provides insufficient signal.
- `metricWeight` (0–100%): blends in the average of all operator-submitted final metric scores for that player. This reflects qualitative assessments (game sense, communication, consistency) that TrueSkill win/loss alone cannot capture.

**Per-slot role strictness.** Each role slot in the template carries a `strictness` value (0–100). At zero strictness the slot score equals the overall blended score. At full strictness the slot score becomes the player's role-specific TrueSkill mu (scaled linearly to 0–100 as mu × 2, with comfort used as a fallback if no role data exists). Intermediate values interpolate between the two. This lets templates specify, for instance, that the Main Tank slot should weight role history heavily while a Flex slot should draw purely on overall rating.

**Ranked sequential team filling.** Unlike round recommendations, which aim for balanced lobbies, final team generation uses a strict top-down assignment. Team A is filled completely before any player is considered for Team B, and Team B before Team C, and so on. Within each team, slots are filled by iterating role slots in template order and greedily selecting the available player with the highest slot score for that position. This guarantees that A Team always represents the strongest evaluated players and that the lettered tier ordering is meaningful. There is no serpentine draft, no swap balancing, and no fairness rotation — those mechanisms are exclusive to in-trial round generation where balance serves the goal of gathering accurate data.

**Output.** Each team is returned with its name (A Team, B Team, …), its player list with role assignments, and an `avgRating` computed from the unweighted average of each player's overall blended score, rounded to one decimal place. This is what the operator sees in the Save Teams panel and what is written to the database when the trial is finalised.

## Release and Merge Milestones

### Version milestones visible in this branch

- `2026-03-04` - `v1.0.0`
- `2026-03-05` - `v1.0.1`
- `2026-03-06` - `v1.0.2`
- `2026-03-22` - `v1.1.0`
- `2026-03-23` - `v1.1.2-beta`
- `2026-03-25` - `v1.2.0-beta`
- `2026-03-27` - `v1.2.1-beta`
- `2026-03-31` - `v1.2.2-beta`
- `2026-04-06` - `v1.2.3-beta`
- `2026-04-07` - `v1.2.4-beta`
- `2026-04-08` - `v1.2.5-beta`
- `2026-04-11` to `2026-04-12` - `v1.2.6-beta`

### Major merged branches

- `feature/backend-oauth`
- `feature/dashboard`
- `feature/linking-trials-to-dashbaord`
- `feature/functional-trial-page`
- `feature/uni-page-and-dashboard`
- `hotfix/1.0.1`
- `hotfix/1.0.2`
- `feature/notifs`
- `feature/fix-trials`
- `feature/phase-02-validation`
- `feature/phase-03-performance`
- `feature/phase-04-monolith-split`
- `feature/phase-09-database-backup`
- `feature/phase-10-server-stats...`
- `hotfix/version-file-and-admin-crash`
- `hotfix/v1.0.1-error-boundary-and-crash-fixes`
- `feature/scrims-enhancement-an-alumni`
- `release/1.1.0`
- `hotfix/updating-about-university-mail`
- `hotfix/new-page-sections`

## Development Pattern Analysis

If you need to write a report about process rather than just features, the branch history suggests these patterns:

- **Early phase:** exploratory but structured. You used feature branches and PR merges even when the product was still forming.
- **Middle phase:** trials-first product development. Trials were the anchor workflow that forced decisions about schema, ratings, realtime, templates, and Discord.
- **Expansion phase:** rapid vertical growth. You repeatedly turned adjacent needs into first-class systems: welfare, reports, notifications, settings, public pages, scrims, meetings, society mail.
- **Stabilisation phase:** you responded to release pain with migrations work, validation, tests, CI, Docker, backup, logging, and error handling.
- **Mature phase:** you shifted toward architecture and onboarding, then back into operational refinement: route modularisation, service layers, TypeScript cleanup, guided walkthroughs, support-server administration, documentation, patch notes, and product discoverability.

## What This Says About The Project’s Real Development Process

In practical terms, the project appears to have developed in this order:

1. Prove the concept with UI pages and dashboards.
2. Make trials operational, because they are the most complex society workflow.
3. Fill in adjacent society operations around users, teams, profiles, templates, Discord, and pages.
4. Release a stable baseline.
5. Discover operational pain and harden the system with migrations, tests, validation, CI, and architecture work.
6. Resume feature growth on a stronger technical base.
7. Invest in onboarding, content tooling, and long-term maintainability.

That sequence is consistent with a real-world student or founder-led product: start by getting the core workflow working, then widen the product around it, then clean up the architecture once the pain becomes obvious, then return to higher-level product quality.

## Suggested Report Framing

If you want to turn this into a development-process report, a defensible structure would be:

1. **Initial conception and prototype**
   Show the move from basic commits and UI skeletons to dashboards and OAuth.
2. **Trials as the primary system**
   Explain how trials drove database, realtime, rating, and Discord integration work.
3. **Platform expansion**
   Cover user profiles, admin tools, welfare, notifications, public pages, events, and scrims.
4. **Release and stabilisation**
   Use `v1.0.0` through `v1.0.2` to discuss bug fixing, migration repair, and operational hardening.
5. **Engineering maturity**
   Describe the introduction of phased planning, Zod validation, route modularisation, service layers, test restructuring, backups, and SEO.
6. **Usability and adoption**
   Finish with page-builder expansion, guided walkthroughs, mobile polish, support-server operations, and release documentation.

## Final State on This Branch

By `2026-04-12`, the branch includes:

- public university pages with rich section types
- committee/admin dashboards
- trials from signup to live execution to final teams
- scrims management and disputes
- meetings, welfare, reports, notifications, and society mail
- Discord integration across onboarding and operations
- test suites, CI, Docker support, backups, SEO, and a service-layered frontend
- guided onboarding and demo trial walkthroughs with free-play mode and configurable rounds
- first-time committee user onboarding prompt before Pre-Trial Setup
- support-server sync, president-role, and scrim announcement tooling
- hardware-aware and viewport-responsive particle animation with a user-controlled reduced graphics mode
- redesigned template editor with clear metrics labelling and working mobile layout

That is the recorded end of the project timeline on this local branch.
