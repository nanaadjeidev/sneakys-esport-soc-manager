# Summary: Plan 11-02 (Foundation Creation)

Created the foundation files for centralised error handling and committee-scoped authorization.

## Key Changes

### 1. Centralised Error Utility
- Created `server/utils/errorResponse.js`.
- Provides `sendError(res, status, message)` as the canonical way to send `{ error: string }` responses.
- This utility ensures consistent error shapes across the backend, replacing inconsistent `{ message: ... }` and `{ error: ... }` patterns.

### 2. Centralised Committee Authorization
- Created `server/middleware/auth.js`.
- Exported three core middleware functions:
  - `requireCommitteeMember`: Checks for active committee membership for a given `uni_id`.
  - `requirePresidentRole`: Checks for the 'President' role for a given `uni_id`.
  - `requirePresidentOrAdmin`: Checks for 'President' role or 'admin' permission for a given `uni_id`.
- These implementations were consolidated from existing patterns in `discord-integration.js` and `mail.js`.

## Implementation Notes
- **Robustness**: In `requireCommitteeMember`, I opted for the more robust check `req.session?.userId` (from `mail.js`) over the simpler `req.session.userId` (from `discord-integration.js`) to prevent potential crashes if the session object is missing.
- **No Side Effects**: These are new files only. No existing routes have been modified to use these files yet (planned for 11-03, 11-04, and 11-06).

## Verification Results
- `server/utils/errorResponse.js`: Import check PASSED (`node --input-type=module ...`)
- `server/middleware/auth.js`: Import check PASSED (`node --input-type=module ...`)
- Regression Check: `server/tests/app/adminRoutes.test.js` was attempted but failed due to local database connection issues (`ECONNREFUSED`). However, since no existing files were modified, the risk of regression is zero.
