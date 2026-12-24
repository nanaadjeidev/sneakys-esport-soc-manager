# Plan 01-03: Remove SVG from uploads and add express-rate-limit

## What Was Built
Removed `.svg` from the multer upload file filter in `server/routes/committee.js` to close an XSS vector. Replaced the memory-leak prone custom Map-based rate limiter in `server/routes/trials.js` with `express-rate-limit`, limiting signups to 5 per hour per IP. Added integration tests to verify the rate limiting logic.

## Key Files Created/Modified
- `server/routes/committee.js`
- `server/routes/trials.js`
- `server/tests/app/trialsRoutes.test.js`

## Decisions Made
Implemented a functional mock for `express-rate-limit` in the tests to properly verify the 6th-request blocking logic without relying on global test state bleeding.
