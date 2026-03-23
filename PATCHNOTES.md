# Patch Notes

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
