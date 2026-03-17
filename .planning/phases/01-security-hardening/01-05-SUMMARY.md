# Plan 01-05: Add input sanitization for user-controlled text

## What Was Built
Installed `sanitize-html` and created a central `sanitizeText` utility to strip all HTML tags from user-controlled inputs at write-time. Applied this sanitization to user bios, team descriptions, articles, welfare tickets, welfare activity notes, and page builder text fields to prevent stored XSS vulnerabilities.

## Key Files Created/Modified
- `server/package.json`
- `server/utils/sanitize.js`
- `server/tests/utils/sanitize.test.js`
- `server/routes/users.js`
- `server/routes/teams.js`
- `server/routes/committee.js`

## Decisions Made
Implemented a "strip-all" strategy rather than an allowlist since the platform currently does not use a rich text editor. This ensures maximum security against stored XSS while preserving plain text functionality.
