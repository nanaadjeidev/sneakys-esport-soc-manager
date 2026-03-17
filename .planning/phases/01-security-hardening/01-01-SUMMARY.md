# Plan 01-01: Add production startup guards

## What Was Built
Added `validateProductionEnv` to `server/app.js` to ensure the server refuses to start in production if `SESSION_SECRET` or `CORS_ORIGINS` are missing. Removed the hardcoded fallback for session secret. Added automated tests in `server/tests/app/basicRoutes.test.js`.

## Key Files Created/Modified
- `server/app.js`
- `server/tests/app/basicRoutes.test.js`

## Decisions Made
Exported `validateProductionEnv` to make it easily testable in isolation without dealing with `createApp` DB connection side effects.
