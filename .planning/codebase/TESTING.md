# Testing Patterns

**Analysis Date:** 2026-03-08

## Test Framework

**Runner (server):**
- Vitest `^2.1.9`
- Config: `server/vitest.config.js`
- Environment: `node`
- `fileParallelism: false` — prevents schema-drop race conditions between test files

**Runner (client):**
- Vitest `^4.0.18` (different major version from server)
- Config: `client/vite.config.js` (`test:` key inside Vite config)
- Environment: `jsdom`
- `globals: true` — test globals available without import

**Assertion libraries:**
- Server: Vitest built-in (`expect`)
- Client: Vitest built-in (`expect`) + `@testing-library/jest-dom` (DOM matchers via `client/src/tests/setup.ts`)

**HTTP testing (server):**
- `supertest ^7.0.0` — makes real HTTP calls against the Express app

**Component testing (client):**
- `@testing-library/react ^16.3.2`
- `@testing-library/user-event ^14.6.1` — for realistic user interactions

**Run Commands:**
```bash
# Server tests
cd server
TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run

# Server coverage
TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --coverage

# Client tests
cd client
npm test           # vitest run (single pass)
npm run test:watch # vitest (watch mode)
```

## Test File Organization

**Server:**
```
server/tests/
├── setup.js                    # Global beforeAll/afterAll — init + teardown test DB
├── helpers/
│   ├── app.js                  # createTestApp() factory
│   └── db.js                   # initTestDb() — drops/recreates schema, seeds, applies migrations
├── app/                        # Integration tests — one file per route module
│   ├── authRoutes.test.js
│   ├── committeeRoutes.test.js
│   ├── scrimsRoutes.test.js
│   ├── trialsRoutes.test.js
│   ├── publicRoutes.test.js
│   └── ... (16 route test files total)
├── middleware/
│   ├── adminAuth.test.js
│   └── permissions.test.js
└── utils/
    ├── email.test.js
    ├── trialHelpers.test.js
    ├── trialRating.test.js
    ├── trueskill.test.js
    ├── discord.test.js
    ├── auditLog.test.js
    ├── contentFilter.test.js
    ├── dbLogTransport.test.js
    └── logContext.test.js
```

**Client:**
```
client/src/tests/
├── setup.ts                    # Imports @testing-library/jest-dom
├── components/
│   ├── GameBadge.test.tsx
│   ├── MultiSelectCharacters.test.tsx
│   ├── PremiumBadge.test.tsx
│   └── ShareButton.test.tsx
└── utils/
    ├── matchUtils.test.ts
    └── gameAssets.test.ts
```

**Naming:** Test files mirror their source path exactly:
- `server/utils/email.js` → `server/tests/utils/email.test.js`
- `client/src/components/shared/GameBadge.tsx` → `client/src/tests/components/GameBadge.test.tsx`

## Test Structure

**Server route tests — standard shape:**
```js
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

// Mock external side-effects at the top of the file
vi.mock('../../utils/email.js', () => ({
  sendEmailIfPreferred: vi.fn(),
  buildScrimResultEmail: vi.fn(() => ({ subject: 'test', html: '<p>test</p>' })),
}));

let ctx, userId, uniId, gameId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId  = user.rows[0]?.uni_id;
  // Insert any test-specific fixtures directly via ctx.pool
});

afterAll(async () => {
  // Clean up test-specific rows
  await ctx.pool.query('DELETE FROM team WHERE team_name LIKE $1', ['Test%']);
  await ctx.pool.end(); // always end the pool
});

describe('GET /api/scrims/board', () => {
  it('returns open board requests', async () => {
    const res = await request(ctx.app).get('/api/scrims/board');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.requests)).toBe(true);
  });

  it('rejects unauthenticated on protected route', async () => {
    const res = await request(ctx.app).get('/api/scrims/my-matches');
    expect(res.status).toBe(401);
  });
});
```

**Server utility tests — no HTTP, direct function calls:**
```js
import { describe, it, expect } from 'vitest';
import { buildGameConfig } from '../../utils/trialHelpers.js';

describe('trialHelpers buildGameConfig', () => {
  it('builds role slots from custom config', () => {
    const trial = { game_name: 'Test', team_size: 5, supports_characters: true,
      custom_role_config: { Top: { count: 1 }, Jungle: { count: 1 }, Mid: { count: 1 } } };
    const cfg = buildGameConfig(trial);
    expect(cfg.roleSlots.length).toBe(3);
    expect(cfg.teamSize).toBe(5);
  });

  it('falls back to flex when no config', () => {
    const trial = { game_name: 'Test', team_size: 4, supports_characters: false };
    const cfg = buildGameConfig(trial);
    expect(cfg.roleSlots[0].role).toBe('Flex');
  });
});
```

**Client component tests:**
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GameBadge, GameSelect } from '../../components/shared/GameBadge';

const games = [
  { game_id: 1, game_name: 'Valorant', image_url: '/icons/valorant.png' },
  { game_id: 2, game_name: 'Overwatch', image_url: null },
];

describe('GameBadge', () => {
  it('renders game name', () => {
    render(<GameBadge game={games[0]} />);
    expect(screen.getByText('Valorant')).toBeInTheDocument();
  });
});

describe('GameSelect', () => {
  it('calls onChange with game id when option selected', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<GameSelect games={games} value="" onChange={onChange} />);
    await user.click(screen.getByRole('button'));
    const valorantBtn = screen.getAllByRole('button').find(b => b.textContent?.includes('Valorant'));
    await user.click(valorantBtn!);
    expect(onChange).toHaveBeenCalledWith('1');
  });
});
```

**Client utility tests — pure functions, no rendering:**
```ts
import { describe, it, expect } from 'vitest';
import { getPlayerComfortForRole } from '../../utils/matchUtils';

// Factory helpers keep tests readable
const makePlayer = (overrides: Partial<Player> = {}): Player => ({
  id: '1', name: 'Test Player', roles: ['Damage'],
  comfort: 3, roleComfort: { Damage: 8, Support: 4 }, rank: 'Gold', characters: [],
  ...overrides,
});

describe('getPlayerComfortForRole', () => {
  it('returns direct comfort value', () => {
    const player = makePlayer({ roleComfort: { Damage: 9 } });
    expect(getPlayerComfortForRole(player, 'Damage')).toBe(9);
  });
});
```

## `createTestApp` Helper

The `server/tests/helpers/app.js` factory is the primary way to get an Express app instance for route tests:

```js
// server/tests/helpers/app.js
import { createApp } from '../../app.js';

export async function createTestApp(options = {}) {
  return createApp({
    databaseUrl: process.env.TEST_DATABASE_URL,
    enableDiscordBot: false,
    enableCron: false,
    ...options
  });
}
```

Returns an object with `{ app, pool }` — `app` is the Express instance for `supertest`, `pool` is the pg Pool for direct DB queries.

**Authenticated requests:** Pass `testSessionUserId` to simulate a logged-in user:
```js
const authed = await createTestApp({ testSessionUserId: userId });
const res = await request(authed.app).get('/api/auth/user');
expect(res.status).toBe(200);
await authed.pool.end(); // always end per-test pools
```

**Pattern:** Tests that need both authenticated and unauthenticated assertions create a second `authed` app instance inline within the `it` block, then call `await authed.pool.end()` at the end.

## Test Database Setup

`server/tests/helpers/db.js` runs once in `beforeAll` via `server/tests/setup.js`:

1. Drops and recreates the `public` schema on `TEST_DATABASE_URL`
2. Applies `database/schema.sql`
3. Applies `database/seed.sql` (inserts games, University of Portsmouth, sample users `sneaky`, `player1`, `player3`, teams)
4. Applies all numbered migration files from `database/migrations/` in sorted order
5. Skips migrations that duplicate objects already in `schema.sql` (error codes `42701`, `42P07`, `42710`)

**Test seed users available in all server tests:**
- `sneaky` — admin user with `uni_id`, used as primary authenticated actor
- `player1` — regular user, used as second captain in scrim tests
- `player3` — unverified user, used in auth tests

**Start the test DB:**
```bash
docker start esports-postgres
```

## Mocking

**Framework:** Vitest `vi.mock()` — hoisted to top of file automatically.

**What to mock in server route tests:**
- `../../utils/email.js` — always mocked to avoid real email sending:
  ```js
  vi.mock('../../utils/email.js', () => ({
    sendEmailIfPreferred: vi.fn(),
    buildTrialSignupConfirmationEmail: vi.fn(() => ({ subject: 'test', html: '<p>test</p>' })),
  }));
  ```
- `express-rate-limit` — mocked in `publicRoutes.test.js` to bypass rate limiting:
  ```js
  vi.mock('express-rate-limit', () => ({
    default: () => (req, res, next) => next(),
    rateLimit: () => (req, res, next) => next(),
  }));
  ```
- `axios` — mocked in `server/tests/utils/discord.test.js`

**What to mock in client component tests:**
- `global.fetch` — mocked with `vi.fn()` for components that call the API on mount:
  ```ts
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ characters: mockCharacters }),
  } as Response);
  ```
- `vi.clearAllMocks()` in `beforeEach` to reset fetch mocks between tests

**What NOT to mock:**
- The database — use the real test DB via `initTestDb()`
- Express middleware — runs as in production
- Business logic utilities — tested directly without mocking

**Middleware mocking for unit tests** (e.g., `permissions.test.js`):
```js
// Create a minimal fake db object with a mock query
const db = { query: vi.fn().mockResolvedValueOnce({ rows: [{ is_elevated: true }] }) };
const res = await hasPermission(db, 1, 1, 'manage_teams');
expect(res).toBe(true);
```

**Fake req/res objects for middleware unit tests:**
```js
function createRes() {
  return {
    statusCode: 200, body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}
const req = { session: {}, db: {} };
const res = createRes();
const next = vi.fn();
await requirePermission('manage_teams')(req, res, next);
expect(res.statusCode).toBe(401);
```

## Fixtures and Factories

**Server — seed data via direct SQL in `beforeAll`:**
```js
// Insert test-specific fixtures in beforeAll
const trial = await ctx.pool.query(
  `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
   VALUES ($1, $2, 'Test Trial Session', 'open', $3)
   RETURNING trial_session_id`,
  [uniId, gameId, userId]
);
trialSessionId = trial.rows[0].trial_session_id;

// Clean up in afterAll
await ctx.pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [trialSessionId]);
```

**Client — factory helper functions:**
```ts
// Defined at top of test file, used across multiple describe blocks
const makePlayer = (overrides: Partial<Player> = {}): Player => ({
  id: '1', name: 'Test Player', roles: ['Damage'],
  comfort: 3, roleComfort: { Damage: 8 }, rank: 'Gold', characters: [],
  ...overrides,
});

const makeSlot = (role: string, player: Player | null = null): PlayerSlot => ({
  id: `slot-${role}`, role, player,
});

const makeTeam = (slots: PlayerSlot[]): Team => ({
  id: 'team-1', name: 'Team A', slots,
});
```

**Location:** Factories are defined inline at the top of the test file that uses them — no shared fixture files.

## Coverage

**Server thresholds** (`server/vitest.config.js`):
```
statements: 50%   branches: 40%   functions: 50%   lines: 50%
```

Coverage excludes: `node_modules/`, `tests/`, `scripts/`, `services/`, `sockets/`, `data/`, `public/`, `logs/`, `app.js`, `index.js`

**Key coverage levels (from project memory):**
- High: `public.js` 87%, `settings.js` 78%, `templates.js` 77%, `teams.js` 85%
- Medium: `auth.js` 59%, `scrims.js` 57%
- Low (complex): `committee.js` 19%, `discord.js` 24%, `trials.js` 31%, `admin.js` 38%

**Client thresholds** (`client/vite.config.js`):
```
statements: 100%   branches: 100%   functions: 100%   lines: 100%
```

Coverage is only measured for `src/utils/**` and `src/components/shared/**`. Pages, contexts, hooks, and config are explicitly excluded.

**Excluded from client coverage with documented justification:**
- `src/components/shared/TeamHoverCard.tsx`, `UserHoverCard.tsx` — require portal + hover timer + viewport logic, brittle to unit test
- `src/pages/**`, `src/contexts/**`, `src/hooks/**`, `src/config/**` — need full app context

**View coverage:**
```bash
# Server
TEST_DATABASE_URL=... npx vitest run --coverage

# Client (coverage report in client/coverage/)
cd client && npx vitest run --coverage
```

## Test Types

**Server integration tests** (`server/tests/app/`):
- Scope: full HTTP request/response cycle through real Express middleware, real PostgreSQL
- One test file per route module
- Pattern: unauthenticated rejection test + happy path test + edge/validation cases

**Server unit tests** (`server/tests/utils/`, `server/tests/middleware/`):
- Scope: single exported function, mocked dependencies
- No HTTP — direct function calls
- Mock `db` object passed as argument

**Client unit tests** (`client/src/tests/`):
- Scope: single component render or single utility function
- React Testing Library for components, plain Vitest for utilities
- No router context, no auth context — test components in isolation

**E2E tests:** Not present — not used in this project.

## Common Patterns

**Async testing (server):**
```js
it('returns result', async () => {
  const res = await request(ctx.app).post('/api/scrims/board').send({ team_id: 1 });
  expect(res.status).toBe(200);
});
```

**Async component testing (client):**
```tsx
import { act } from '@testing-library/react';

it('fetches on mount', async () => {
  await act(async () => {
    render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
  });
  expect(global.fetch).toHaveBeenCalledWith('/api/trials/games/1/characters', expect.any(Object));
});
```

**User interaction testing (client):**
```tsx
it('opens dropdown on click', async () => {
  const user = userEvent.setup();
  render(<GameSelect games={games} value="" onChange={() => {}} />);
  await user.click(screen.getByRole('button'));
  expect(screen.getByText('Overwatch')).toBeInTheDocument();
});
```

**Error path testing (server):**
```js
it('returns 401 when unauthenticated', async () => {
  const res = await request(ctx.app).get('/api/scrims/my-matches');
  expect(res.status).toBe(401);
});

it('returns 404 for unknown resource', async () => {
  const authed = await createTestApp({ testSessionUserId: userId });
  const res = await request(authed.app).get('/api/trials/public/not-a-real-uni/valorant');
  expect(res.status).toBe(404);
  await authed.pool.end();
});
```

**Coverage branch testing (client):**
Test comments explain which specific branch is targeted when tests exist purely for coverage:
```ts
// covers the `|| {}` fallback branch when roleComfort is null/undefined
it('handles null roleComfort via || {} fallback', () => {
  const player = makePlayer({ roleComfort: null as any, comfort: undefined });
  expect(getPlayerComfortForRole(player, 'UnknownRole')).toBe(5);
});
```

---

*Testing analysis: 2026-03-08*
