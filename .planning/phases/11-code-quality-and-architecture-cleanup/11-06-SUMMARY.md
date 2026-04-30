# Plan 11-06 Summary: Auth Centralisation & Documentation

## Results
- **Auth Middleware Centralised**:
  - `server/routes/discord-integration.js` now imports auth middleware from `server/middleware/auth.js`.
  - `server/routes/committee/mail.js` now imports auth middleware from `server/middleware/auth.js`.
  - Local definitions of `requireCommitteeMember`, `requirePresidentRole`, etc., have been removed.
- **Architectural Documentation**:
  - `AGENTS.MD` updated with the **1,000-line route file limit**.
  - `AGENTS.MD` updated with the **{ error: string } error shape convention**.
- **Admin Split Finalisation**:
  - Fixed route paths in `teams.js` and `upload.js` that were causing test regressions.
  - Verified all 14 sub-routers match the expected API contract.

## Decisions
- Re-used the `discord-integration.js` version of `requireCommitteeMember` as the base for the centralized version (added `req.session?.userId` safety from `mail.js`).
