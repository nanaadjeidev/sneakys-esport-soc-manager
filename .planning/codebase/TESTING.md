# Testing Patterns

**Analysis Date:** 2026-04-15

## Test Framework

**Runner:**
- Frontend: Vitest 4.0.18
- Backend: Vitest 2.1.9 (newer version due to additional features needed for integration tests)
- Config files: `client/package.json` and `server/vitest.config.js`

**Assertion Library:**
- Frontend: @testing-library/react with @testing-library/jest-dom matchers
- Backend: Vitest's built-in expect() with supertest for HTTP assertions

**Run Commands:**
```bash
# Frontend
npm run test                # Run all client tests (from client/)
npm run test:watch         # Watch mode (from client/)
npm run coverage           # Generate coverage report (not in client package.json, use vitest)

# Backend
npm run test               # Run all server tests with TEST_DATABASE_URL
npm run test:watch        # Watch mode
npm run coverage          # Generate coverage with threshold enforcement
```

**Coverage Enforcement:**
- Backend thresholds (vitest.config.js): 50% statements, 40% branches, 50% functions, 50% lines
- Frontend: 97 tests, 100% coverage enforced (thresholds in package.json not explicitly shown but enforced in CI)

## Test File Organization

**Location:**
- Frontend: `client/src/tests/` — co-located by type (services/, components/)
- Backend: `server/tests/` — co-located by feature (middleware/, app/, routes/)

**Naming:**
- Frontend: `[ComponentName].test.tsx` or `[serviceName].test.ts`
- Backend: `[routeName].test.js` or `[middlewareName].test.js`

**Structure:**
```
client/src/tests/
├── components/
│   ├── GameBadge.test.tsx
│   ├── SocietyMail.test.tsx
│   └── ContactInfoSettings.test.tsx
├── services/
│   └── api.test.ts
└── setup.ts

server/tests/
├── middleware/
│   ├── adminAuth.test.js
│   ├── permissions.test.js
│   └── validate.test.js
├── app/
│   └── publicSectionRoutes.test.js
├── setup.js
└── helpers/
    ├── app.js (createTestApp factory)
    └── db.js (initTestDb for schema setup)
```

## Test Structure

**Frontend Suite Organization:**
```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

// Mocks BEFORE component import (critical for code-level mocks)
vi.mock('../../config/homeTheme', () => ({
  default: { accents: { primary: '#6366f1' }, ... }
}));

import SocietyMail from '../../components/committee/SocietyMail';

describe('SocietyMail: initial render', () => {
  it('renders inbox, sent, and compose buttons', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(...));
    await act(async () => { render(<SocietyMail uniId={42} />); });
    expect(screen.getByText('Inbox')).toBeInTheDocument();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });
});
```

**Backend Suite Organization:**
```javascript
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;

beforeAll(async () => {
  ctx = await createTestApp();
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('GET /api/university/:slug/games-showcase', () => {
  it('returns games array for valid slug', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/games-showcase`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.games)).toBe(true);
  });
});
```

**Nested Describe Pattern:**
- Frontend: Group by feature/view (e.g., "SocietyMail: initial render", "SocietyMail: view switching", "SocietyMail: read view")
- Backend: Group by endpoint and scenario

## Mocking

**Framework:**
- Frontend: Vitest's `vi.mock()` and `vi.fn()` for module and function mocks
- Backend: Same, plus `vi.stubGlobal()` for global fetch in frontend tests

**Patterns:**

### Frontend Mock Pattern:
```typescript
// Mock entire module BEFORE import
vi.mock('../../config/homeTheme', () => ({
  default: {
    accents: { primary: '#6366f1' },
    background: { primary: '#0f0f0f', secondary: '#1a1a1a' },
    text: { primary: '#ffffff', secondary: '#cccccc', muted: '#888888' },
  },
}));

// Mock fetch as global (used in tests)
vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
  ok: true,
  json: () => Promise.resolve({ mail: [] }),
}));

// Mock functions with return values
const onChange = vi.fn();
// ... use in render/fireEvent
expect(onChange).toHaveBeenCalledWith('1');
```

### Backend Mock Pattern:
```javascript
// Mock rate limiters (global in setup.js)
vi.mock('express-rate-limit', () => {
  return {
    default: () => (req, res, next) => next()
  };
});

// Mock middleware/service functions in individual tests
const db = { query: vi.fn().mockResolvedValue({ rows: [...] }) };
const req = { session: { userId: 1 }, db };
```

**What to Mock:**
- External HTTP calls (fetch, axios)
- Database queries (vi.fn().mockResolvedValue())
- Configuration modules (theme, API endpoints)
- Global state providers (render with wrapper)
- Rate limiters (globally in setup)

**What NOT to Mock:**
- Core utility functions (pure functions like `getPlayerComfortForRole()`)
- Express middleware behavior (test actual middleware)
- Request/response objects (create realistic test doubles)
- Component rendering (test actual component code, not implementation details)

## Fixtures and Factories

**Test Data Pattern:**
```typescript
// Define mock data at top of test file
const mockInbox = [
  {
    mail_id: 1,
    from_uni_id: 99,
    from_uni_name: 'Other University',
    from_logo_url: null,
    subject: 'Test Inbox Subject',
    body: 'Test inbox body text',
    is_read: false,
    created_at: new Date().toISOString(),
  },
];

// Reuse in multiple tests
vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
  ok: true,
  json: () => Promise.resolve({ mail: mockInbox }),
}));
```

**Factory Pattern:**
```javascript
// Backend test double factory
function createRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

// Backend app factory
export async function createTestApp(options = {}) {
  return createApp({
    databaseUrl: process.env.TEST_DATABASE_URL,
    enableDiscordBot: false,
    enableCron: false,
    ...options
  });
}

// Database initialization factory
export async function initTestDb() {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const client = await pool.connect();
  
  // Schema setup, migrations, seed data
  
  return async () => {
    await pool.end();
  };
}
```

**Location:**
- Inline in test file when used by single test suite
- Helpers in `server/tests/helpers/` for shared test utilities (createTestApp, initTestDb)

## Coverage

**Requirements:**
- Backend: Enforced minimums (50% statements, 40% branches, 50% functions, 50% lines)
- Frontend: 100% coverage enforced in CI/pre-commit

**View Coverage:**
```bash
# Backend
npm run coverage

# Frontend
cd client && npm run test -- --coverage
```

**Low Coverage Areas** (as of latest analysis):
- committee: 19%
- discord: 24%
- trials: 31%
- admin: 38%

## Test Types

**Unit Tests:**
- Scope: Pure functions, components in isolation
- Approach: Mock dependencies, assert return values or rendered output
- Example: `api.test.ts` tests `parseResponse()` with mock Response objects; `GameBadge.test.tsx` tests props and rendering

**Integration Tests:**
- Scope: Routes + middleware + database
- Approach: Create real app instance via `createTestApp()`, use `supertest` for HTTP assertions
- Example: `publicSectionRoutes.test.js` tests full request/response cycle with real app
- Database: Real test database with schema + seed via `initTestDb()`
- Parallel: Disabled (`fileParallelism: false` in vitest.config.js) to prevent DB contention

**E2E Tests:**
- Framework: Not detected; no e2e test directory
- Approach: Manual testing or external tools (not in codebase)

## Common Patterns

**Async Testing (Frontend):**
```typescript
// Wrap render in act() for state updates
await act(async () => { 
  render(<SocietyMail uniId={42} />); 
});

// Wait for async fetch to complete and DOM to update
await waitFor(() => expect(screen.getByText('Test Subject')).toBeInTheDocument());

// fireEvent for synchronous DOM interactions
fireEvent.click(screen.getByText('Inbox'));

// userEvent for realistic user interactions
const user = userEvent.setup();
await user.click(screen.getByRole('button'));
```

**Async Testing (Backend):**
```javascript
// Direct await of async functions
await requirePlatformAdmin(req, res, next);

// Promises in mock returns
db: { query: vi.fn().mockResolvedValue({ rows: [...] }) }

// Error rejection testing
db: { query: vi.fn().mockRejectedValue(new Error('fail')) }
```

**Error Testing:**

Frontend:
```typescript
it('throws AuthError for 401', async () => {
  const res = mockResponse(401);
  await expect(parseResponse(res)).rejects.toThrow(AuthError);
  await expect(parseResponse(mockResponse(401))).rejects.toThrow('You must be logged in');
});
```

Backend:
```javascript
it('rejects unauthenticated users', async () => {
  const req = { session: null, db: { query: vi.fn() } };
  const res = createRes();
  await requirePlatformAdmin(req, res, next);
  expect(res.statusCode).toBe(401);
});
```

**Component Interaction Testing:**
```typescript
// Test form submission
const onChange = vi.fn();
render(<GameSelect games={games} value="" onChange={onChange} />);
await user.click(screen.getByRole('button')); // open dropdown
await user.click(valorantBtn); // select option
expect(onChange).toHaveBeenCalledWith('1'); // verify callback

// Test visibility based on state
const inboxWithReply = [{ ...mockInbox[0], reply_to_subject: 'Original' }];
vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: inboxWithReply }) }));
await act(async () => { render(<SocietyMail uniId={42} />); });
await waitFor(() => expect(screen.getByText(/In reply to/i)).toBeInTheDocument());
```

## Setup and Teardown

**Global Setup** (`server/tests/setup.js`):
```javascript
import { afterAll, beforeAll, vi } from 'vitest';
import { initTestDb } from './helpers/db.js';

vi.mock('express-rate-limit', () => ({
  default: () => (req, res, next) => next()
}));

let dbCleanup = null;

beforeAll(async () => {
  dbCleanup = await initTestDb(); // Schema + seed
});

afterAll(async () => {
  if (dbCleanup) {
    await dbCleanup(); // Close pool
  }
});
```

**Per-Test Cleanup:**
```javascript
afterEach(() => {
  vi.clearAllMocks();
  // afterEach handles unstubAllGlobals (frontend)
});

// or

afterAll(async () => {
  await ctx.pool.end(); // Integration tests
});
```

---

*Testing analysis: 2026-04-15*
