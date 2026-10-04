## v2.1.2 - 2026-10-04

### Bug Fixes

- The guided demo walkthrough no longer gets stuck when you try things out of order. It now follows what you actually do: if you jump ahead (for example starting a match before opening team management), the walkthrough skips forward to match.
- Every walkthrough step now has **Exit walkthrough**, and interactive steps have **Skip step**, so you can always carry on exploring freely.
- Closing the team management panel without saving now returns the walkthrough to the Adjust step instead of pointing at a panel that is no longer open.
- If a highlighted element is not on screen, the walkthrough now explains what happened instead of leaving a dark overlay with nothing to click.
- Finishing the demo trial early no longer resets the matches to round 2 behind the final teams.
- Refreshing the page during the walkthrough now restarts that page's part of the tour cleanly instead of pointing at steps from the previous state.

---

## v2.1.1 - 2026-10-04

### Bug Fixes

- Demo trials now use the game you chose when creating them. Previously every demo opened as an Overwatch 2 example regardless of the selected game.
- Demo trials now generate new matchups each round and produce real final team recommendations, instead of repeating the same players every round.
- Demo trials can no longer create, move, or delete channels in your Discord server. The Discord setup section is hidden for demo sessions.

---

## v2.1.0 - 2026-10-04

### New Features

- Committee members can now add players to a trial straight from the society's Discord server. The **Add Players** window has a **From Discord** tab with a member list you can search by name and filter by Discord role, so you can add a whole role group in a few clicks. Players added this way do not need a platform account, and the trial bot still moves them between team voice channels during live matches.
- Players can now be added manually with only a Discord username. An email address is no longer required as long as one way of contacting the player is provided.
- A public **Help Centre** is now available, with step-by-step guides and screenshots covering trials, scrims, getting started, and committee tools, plus light and dark mode.
- Committees can now create **demo trials** filled with sample players to practise running a trial before the real thing.
- Meetings gained **action items**, real-time attendance, automatic ending, editable start and end times, and a minutes export as a Word document that can also be posted to Discord.
- Events now have **visibility controls**, so committees can choose who can see each event.

### Improvements

- Meetings are sorted by how soon they happen and show relative time labels such as "in 2 days".
- The trial signups list now shows each player's pre-trial evaluation rather than a rating that changes during the trial.
- Players added without an email now show their Discord username in the signups list.
- Clearer error messages when adding a player who is already on a trial, or when the Discord server or bot cannot be reached.
- Text across the platform now uses British English spelling.

### Bug Fixes

- Fixed the demo session banner not appearing and rating changes missing after advancing a round.
- Fixed the help centre sidebar not collapsing correctly.
- Voice channels now appear in the committee Discord channel picker.
- The **Going** button on events is now readable on light accent colours.
- Accepting, rejecting, and manually adding trial signups are now correctly recorded in the committee audit log.

### Internal Changes

- Admin characters manager with character icon uploads.
- Health check now probes the database, and the server waits for Postgres to be ready before starting.
- Migration 185 makes signup email optional and stores Discord user IDs on trial signups.

---

## v2.0.1 - 2026-05-07

### New Features

- Committee members can now be granted a **Link Game Servers** permission, scoped to specific games or all games. This lets designated members link and unlink Discord game servers without needing to be president or admin.

### Improvements

- Open trials on the dashboard now show the **trial title** as the primary heading, with the game name, icon, and deadline as supporting detail — making it easier to tell trials apart at a glance.
- Added a maintenance page with a snake game to keep you entertained if the platform is temporarily unavailable.

---

## v2.0.0 - 2026-05-04

### New Features

- Welfare tickets now support file attachments. Evidence can be uploaded directly to a ticket and is presented together in the subject profile view so committee members see everything in one place.
- A subject profile view is now available in the welfare tracker. It consolidates a student's real name, student ID, known aliases, all linked tickets, and combined evidence uploads across every case — including for students who are not registered on the platform.
- A single welfare ticket can now be linked to more than one subject profile. Students enrolled at multiple universities are handled correctly, with both profiles receiving the linked ticket.
- Committee members can now create a private Discord thread for a welfare case directly from the platform. The thread link is saved to the ticket and shown in the case view.
- Students can use the `/welfare link` command in Discord to attach their account to an open welfare request, allowing the committee to identify them without breaking their anonymity at submission time.
- A shareable welfare request form is now available as a public page. Committees can share the link directly so that reports can be submitted without navigating through the main platform.
- Welfare categories have been updated. The previous attendance, academic, and other categories have been replaced with cheating and rule_breaking, which better reflect how welfare cases are used in practice.
- A Privacy Policy page is now available at `/privacy` and linked from the homepage footer and Settings page. It explains what data is collected, how it is used, retention periods, and how to exercise your data rights.
- Users can now download a full copy of their personal data from the Privacy section of Settings. The export covers your profile, game profiles, team memberships, committee roles, trial signups, notifications, and template upvotes, and downloads as a JSON file. Welfare tickets are excluded from the export as they are handled separately by your university committee.
- The sign-in page now includes a link to the Privacy Policy alongside the existing community guidelines notice, and informs users that a session cookie will be set on login.
- A cookie information notice now appears at the bottom of the site for first-time visitors. It explains that only a session cookie is used and links to the Privacy Policy. It can be dismissed and does not reappear.

---

### Bug Fixes

- Fixed the email re-verification banner not clearing after verifying your email address. The banner now disappears immediately on the same page rather than requiring a manual reload.
- Fixed horizontal scroll appearing inside team management modal dropdowns on narrow screens.

---

## v1.3.0-beta - 2026-04-14

### New Features

- Universities can now link separate Discord servers per game. Trial and scrim workflows can draw channels from the game-specific server rather than always using the main university server.
- Pre-trial Discord setup now shows a server picker and presents channels grouped by category, making it much easier to identify the right voice or text channel before starting a session.
- Scrim boards now include a notification channel picker so announcements can be sent to game-specific Discord channels, with per-game announcement channel configuration available from the scrim settings.
- Society mail now supports richer content blocks and shows the author attribution for each message, making it clearer who sent what within a thread.
- Team management is now handled through a dedicated Manage Team modal instead of an expanded inline card, giving more space for team settings and actions.
- Presidents can no longer accidentally reorder the President role, preventing accidental demotion or loss of the top committee position.

### Bug Fixes

- Fixed a bug where starting a trial could fail silently — errors now show as an inline banner that the page scrolls to automatically.
- Fixed the pre-trial server picker not listing all available Discord servers when some channels belonged to non-category channel types.
- Fixed role order not saving correctly when reordering committee roles.
- Fixed task editing in the audit log not persisting changes correctly.

## v1.2.6-beta - 2026-04-12

### New Features

- A reduced graphics toggle is now available on the homepage. Enabling it removes the animated grid and drops particle effects to a minimal level, which noticeably improves scrolling performance on older or lower-powered devices. The preference is saved and remembered between visits.
- The demo trial now supports a free-play mode. On the demo pre-trial page, a Walkthrough toggle lets you turn the guided overlay on or off before starting. When the walkthrough is off you can explore the full trial organiser at your own pace without tooltips or step restrictions.
- A round count setting (1–5) is now available on the demo pre-trial page in free-play mode, so you can run a shorter or longer session.
- Committee members who have not yet completed the demo will see a prompt when clicking Pre-Trial Setup on a real trial, offering to try the demo first. This can be skipped at any time.
- The demo now shows a completion screen when you finish in either guided or free-play mode.

### Improvements

- The homepage particle animation now automatically scales to your screen size and device capability. Phones and tablets see significantly fewer particles, and devices with fewer CPU cores or less RAM will also see a reduced count, keeping the page responsive without needing to enable reduced graphics manually.
- The trial template editor has been redesigned to match the rest of the platform's look and feel. The scoring metrics section has been reorganised with clearly labelled fields for score range (minimum and maximum values), weight (how much this metric contributes to the overall score), and role applicability (which roles the metric applies to — leave all unchecked to apply to every role).
- Team role rows in the template editor now wrap properly on narrow screens instead of overflowing outside the panel.
- The demo walkthrough now includes a "Skip walkthrough" link on the first step for users who want to jump straight to free-play.
- The "Save as Official Teams" button in the demo organiser now reads "Save teams / End demo" to make it clear this action concludes the session.
- The desktop-recommendation notice in the demo walkthrough is now only shown on mobile, where it is relevant.
- Demo settings (walkthrough on/off, round count) are remembered between sessions.

### Bug Fixes

- Fixed a bug where clicking "Manage email preferences" in a notification email would open the settings page but not scroll to the notifications section.

## v1.2.5-beta - 2026-04-08

### New Features

- Universities can now support multiple email domains for verification and joining, so members using alternative or legacy campus addresses can still connect to the correct society without manual intervention.
- Notification emails can now link directly into the email-notification settings area and automatically scroll to the relevant controls.

### Improvements

- Platform emails were adjusted to improve deliverability, helping verification and notification messages land more reliably outside spam folders.

### Bug Fixes

- Fixed the unverified-account banner so it no longer covers dashboard content or blocks clicks.
- Fixed the site navbar and mobile menu turning transparent while scrolling.

## v1.2.4-beta - 2026-04-07

### New Features

- Committee roles are now automatically assigned on the web platform when a user signs in or completes email verification, based on Discord roles they already hold in the university guild. Users who were given a Discord committee role before joining the platform — or between logins — no longer need to wait for a manual assignment from a president.

### Internal Changes

- Added `syncCommitteeRolesFromDiscord` to the `memberSync` Discord bot feature, exposed alongside the existing `syncUserRoles` and `syncCommitteeRoleToDiscord` methods.
- Discord committee sync is fired from two points in the auth flow: the OAuth callback (for returning members) and the email verification completion (for new members receiving their `uni_id` for the first time).
- Sync is fire-and-forget, fully idempotent, and degrades silently when the bot is offline or the user is not in the guild.
- Added unit tests covering assignment, idempotency, no-match, guild-not-found, and user-not-in-guild cases.
- Fixed a crash in `z.record()` Zod v4 usage in the manual signup schema (`trials-signups.js`) and added regression tests covering all `UpdateProfileBody` fields.

## v1.2.3-beta - 2026-04-06

### New Features

- Added stronger support server tooling so admins can configure a president role, manage game ping roles, trigger a full member resync, and post or refresh the scrim role picker message from the dashboard.
- Scrim requests can now announce themselves in the support server with game-specific role pings, making it easier for interested players to spot new requests quickly.
- The About page now shows the platform support Discord invite and gives clearer feedback when Twitch live sections are missing configuration.

### Improvements

- Support server management now shows university logos, making role configuration easier to scan when multiple societies are connected.
- Presidents are now assigned and synced into the support server more reliably when users sign in or are pre-assigned before joining the platform.

### Bug Fixes

- Fixed support-server setup paths so they degrade more safely on databases that do not yet have the latest support-server columns.
- Fixed game-role setup for databases where the `game` table does not include an `is_active` column.
- Fixed Docker deployments missing Twitch and YouTube API settings, which could make live content sections appear unconfigured even when values existed in `.env`.

## v1.2.2-beta - 2026-03-31

### Improvements

- Improved the guided setup and demo trial walkthroughs on mobile with better tooltip placement, safer viewport handling, and layouts that avoid clipping around device safe areas.
- Added clearer desktop recommendations in trial management and demo trial flows while making key mobile interactions easier to reach.
- Demo trial progress now survives page refreshes during the walkthrough and resets cleanly after completion so reruns start from the beginning.
- Trial organiser player actions are now easier to access on touch devices with a dedicated actions button and more reliable mobile action-menu positioning.

### Bug Fixes

- Fixed demo walkthrough completion flow issues that could leave reruns in the wrong state after finishing the guide.
- Fixed attendance walkthrough progression so the confirm-absence step advances correctly through the mobile-friendly player action flow.
- Fixed several cramped or overflowing mobile layouts in trials and pre-trial metric configuration screens.

### Internal Changes

- Tightened client TypeScript types and shared service models across trial, public-page, audit-log, welfare, and profile-related code paths.

## v1.2.1-beta - 2026-03-27

### New Features

- Added a guided committee setup walkthrough to help new societies connect Discord, create roles, add members, build their public page, and set up teams and events.
- Added a guided demo trials walkthrough so committee members can learn the trials flow with a safe sample Overwatch 2 session before running a real event.
- Presidents can now pre-invite committee members by Discord username so roles are assigned automatically when those members first sign in.
- Committee members pages now show pending invites and allow presidents to cancel them if plans change.

### Improvements

- Demo trial data now covers pre-trial seeding, lobby setup, rating, match completion, and final team review so the walkthrough feels closer to a real session.
- Trials and setup walkthrough highlights now follow the relevant buttons and modals more reliably, making the guided flow easier to follow.

### Bug Fixes
- Fixed a committee member removal route issue that used the wrong validation and could break member removal.
- Fixed pre-invite assignment edge cases so invited committee members are attached to the correct role when they sign in.
- Fixed trial modal and player detail edge cases that could fail in demo or missing-university contexts.

## v1.2.0-beta - 2026-03-25

### New Features

- University pages now support a much broader set of section types, including countdowns, FAQs, alumni spotlights, galleries, game showcases, match results, video embeds, livestream blocks, custom HTML, and trophy cabinets.
- Committee page builders can now curate trophy cabinet sections with specific achievements instead of only showing the full visible list.
- Committee achievement management now includes an NSE import flow with review controls, safer defaults for imported entries, and inline visibility toggles.
- Achievement imports now support game alias mapping and per-item remapping so mismatched game names can be corrected before publish.
- Achievement lists now support multi-select bulk deletion for faster cleanup after imports or page refreshes.

### Improvements

- Committee member cards on public university pages now centre more cleanly when a row is not full.
- New and existing university page sections now use more consistent heading alignment and content widths across the public page.
- Destructive actions across committee and admin flows now use the platform dialog system instead of browser-native alerts and confirms for a more consistent client experience.

### Bug Fixes

- Re-running bulk achievement imports now skips duplicates instead of creating repeated entries.
- Imported achievements are hidden by default until they are reviewed and made visible.
- Trophy cabinet rendering and related section layout issues were tightened up after the new page-section rollout.

## v1.1.2-beta - 2026-03-23

### Improvements

- Changelog entries can now be edited from the admin changelog manager instead of only being published or deleted.
- About and university-page changelog links now handle version anchors more cleanly, including consistent `v` prefix targeting.
- Mobile layouts were tightened up across the about page, committee sidebar, and public contact actions for better small-screen usability.
- Markdown editor list styling was restored so changelog content renders more cleanly while editing and previewing.

### Bug Fixes

- Fixed sidebar overflow issues on smaller screens.
- Fixed contact action buttons collapsing poorly on mobile university pages.

## v1.1.1-beta - 2026-03-23

### New Features

- Added a public platform changelog tab to the about page, backed by a new public changelog API.
- Added admin changelog management so platform staff can publish release notes and notify users in-app.
- Added committee-to-committee society mail with inbox, sent mail, unread counts, replies, archiving, and Discord notification hooks.
- Added linked university contact information management for committee pages and public university-profile display.
- Expanded the about page and university profile experience to surface the new changelog and contact pathways more clearly.

### Internal Changes

- Added database support for contact information, society mail, reply tracking, mail notification channels, and platform changelog entries.
- Moved static data and utility scripts into clearer `data/` and `scripts/` locations.
- Added automated client and server tests for changelog management, society mail, and committee contact info flows.

## v1.1.0-beta - 2026-03-22

### New Features

- Committee meetings can now be created and managed in the platform, with reminders, invite controls, and attendance support.
- A support server integration was added with role sync and invite prompts across committee, admin, and university flows.
- Alumni applications, a members portal, and student reverification are now supported.
- Scrims gained managers, disputes, result transparency, team picking, and broader dashboard improvements.
- Trials gained pre-trial support, better signup cards, numeric rating input, and improved metric handling.
- Admins now have backup management tools and a live server stats panel.
- University pages gained premium title and section styling options, committee public tabs, handover pre-assignment, and hide/disable controls.

### Bug Fixes

- Fixed admin and committee page crashes caused by missing role or permission data.
- Fixed trial ranking, signup, and template-metric issues.
- Fixed deleted users still appearing in places they should not.
- Fixed university page navigation, layout, and active-team count issues.
- Fixed scrim dashboard regressions, route issues, notifications/UI problems, and several dispute-flow bugs.

## v1.0.2 - 2026-03-06

### New Features

- Trial editing was added.
- Role descriptions were added.
- Signup forms now preserve user input.
- Unverified users can now join open enrollment from settings.

### Bug Fixes

- Fixed trial signup issues for unauthenticated users.
- Fixed null email handling during trial signup.
- Fixed verify-email and auth success flow issues.
- Fixed pronouns not being passed through from the server.
- Fixed several UI wording and information display issues.

## v1.0.1 - 2026-03-05

### New Features

- Committee events can now be duplicated from the manager UI.

### Bug Fixes

- Fixed duplicate database/event issues.
- Fixed migration-related breakages.
- Fixed game character seed data errors.

## v1.0.0 - 2026-03-04

### New Features

- Initial release of the esports society manager platform.
- Added authentication, dashboard flows, trial management, university pages, and committee/admin tooling.
- Added the homepage version display.
