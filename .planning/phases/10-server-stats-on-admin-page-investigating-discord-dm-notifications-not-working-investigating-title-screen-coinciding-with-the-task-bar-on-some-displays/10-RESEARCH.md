# Phase 10: Server Stats, Discord DM Fix, Title Screen Fix - Research

**Researched:** 2026-03-16
**Domain:** Node.js process/OS metrics, Express route optimization, CSS viewport units
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Server Stats — Location & Structure**
- New dedicated admin sidebar tab: `/admin/server-stats` route, new `ServerStats.tsx` component
- Follows existing pattern: add route to `AdminDashboard.tsx`, add nav item to `AdminSidebar.tsx` (same as `/server-logs` → `ServerLogs.tsx` and `/backups` → `BackupsManager.tsx`)
- Does NOT go in `AdminOverview` — separate concern from platform stats (user/uni counts)

**Server Stats — What to Show**
- Process uptime — formatted as human-readable duration (e.g. "3d 4h 22m") from `process.uptime()`
- Memory usage — heap used / heap total from `process.memoryUsage()` (e.g. "142MB / 256MB")
- CPU load average — 1/5/15 min from `os.loadavg()`
- Node.js version + platform — `process.version`, `os.platform()`, `os.arch()`
- Disk storage — both overall disk space AND backup folder size separately (statfs on server dir + readdir/stat on `server/backups/`)
- Docker stats — show if available, hide if not. Try to detect Docker (check `/.dockerenv` or `docker stats` CLI); gracefully omit section if Docker is unavailable — no errors shown

**Server Stats — Refresh Behavior**
- Auto-refresh every 30 seconds
- Manual refresh button also available

**Server Stats — API Endpoint**
- New `GET /api/admin/server-stats` endpoint in `server/routes/admin.js`
- Returns all process/OS metrics in one response
- Protected by `requirePlatformAdmin` (consistent with all admin routes)

**Discord DM Fix — SITE_URL bug**
- Replace `process.env.SITE_URL` with `process.env.PLATFORM_URL` in `server/routes/discord-integration.js` `notify-unsigned` endpoint
- Audit for any other `SITE_URL` references in the codebase — fix any found

**Discord DM Fix — N+1 query**
- Replace per-member `SELECT 1 FROM "User" WHERE discord_id = $1` loop with a bulk query:
  Collect all guild member Discord IDs, then fetch all registered platform accounts in one query using `WHERE discord_id = ANY($1)`, check membership in memory
- Consistent with PERF-04 approach (bulk UPDATE pattern used elsewhere in this milestone)

**Discord DM Fix — Message copy**
- Improve the DM message to be more welcoming and clear about what the platform offers
- Include platform name ("Sneaky's Esports Uni Hub"), mention what they can do once registered
- Use `PLATFORM_URL` for the sign-up link

**Title Screen Fix**
- Problem: homepage hero section on desktop uses `md:py-0` (no vertical padding) and relies on flex `items-center` for vertical centering. The Navbar is `fixed` (not in document flow), so on shorter displays or when browser window is not fullscreen, the centered title can overlap with the Navbar.
- Fix: add `md:pt-20` or `md:pt-24` to the hero section's desktop padding to account for fixed Navbar height, ensuring the title always starts below the Navbar
- Use `100svh` instead of `min-h-screen` (which maps to `100vh`) to also handle browser chrome on mobile

### Claude's Discretion
- Exact Docker detection approach (check `/.dockerenv` file vs. spawn `docker stats` CLI subprocess)
- Whether disk stats and backup folder size are computed on-the-fly or cached briefly (acceptable to cache for 30s)
- Exact DM message wording for the improved copy
- Exact px value for hero top padding fix (`pt-20` vs `pt-24` — depends on measured Navbar height)
- Sidebar position order for new "Server Stats" nav item

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

## Summary

Phase 10 is three independent surgical fixes. All three are low-risk, high-confidence changes against well-understood APIs in the project's current stack.

**Server stats panel:** Node.js exposes all required metrics natively via `process` and `os` modules — no additional dependencies. The `statfs` import already exists in `admin.js` for the backups disk-status endpoint. Backup folder size is computed via `readdir` + `stat` loop (not `du` CLI, which has permission issues in some environments). Docker detection via `/.dockerenv` file check is the safest no-spawn approach. The auto-refresh pattern is identical to `BackupsManager.tsx`.

**Discord DM fix:** A single `SITE_URL` → `PLATFORM_URL` substitution plus an N+1 → bulk-query refactor. The bulk pattern uses `WHERE discord_id = ANY($1)` with a JS Set for O(1) membership checks. The `notify-unsigned` test already exists in `discordRoutes.test.js` and mocks the Discord bot — that test must be updated to assert the new DM message copy.

**Title screen fix:** The Navbar uses `py-4` (1rem top/bottom) at its base, making its rendered height approximately 72px. `pt-24` (6rem = 96px) provides sufficient clearance with buffer. The `min-h-[100svh]` approach for the outer container handles mobile browser chrome correctly. Tailwind v3 supports arbitrary values so `min-h-[100svh]` works without config changes.

**Primary recommendation:** Implement all three deliverables as separate plan files (one per deliverable) to keep diffs reviewable and tests targeted.

---

## Standard Stack

### Core (all verified against live codebase — HIGH confidence)

| Library/API | Version | Purpose | Notes |
|-------------|---------|---------|-------|
| Node.js `process` module | built-in (v22.13.1) | `uptime()`, `memoryUsage()`, `version` | No import needed |
| Node.js `os` module | built-in | `loadavg()`, `platform()`, `arch()`, `freemem()`, `totalmem()` | No import needed |
| `node:fs/promises` `statfs` | built-in | Disk space (blocks × bsize) | Already imported in admin.js |
| `node:fs/promises` `readdir`, `stat` | built-in | Backup folder size (file-by-file sum) | Safer than `du` CLI in restricted environments |
| Zod | already in admin.js | Schema validation at route entry | GET endpoint with no body needs no schema |
| Vitest + supertest | project test stack | Backend tests | Pattern: `createTestApp({ testSessionUserId })` |

### Supporting

| Library | Purpose | When to Use |
|---------|---------|-------------|
| `node:child_process` `execFile` | Docker stats subprocess | Only if Docker detection via `/.dockerenv` file is insufficient |

**Installation:** No new packages required. All APIs are Node.js built-ins already in use.

---

## Architecture Patterns

### Server Stats — Backend

The endpoint follows the existing `GET /api/admin/backups/disk-status` pattern exactly:

```javascript
// Source: server/routes/admin.js (existing statfs pattern)
router.get('/backups/disk-status', requirePlatformAdmin, async (req, res) => {
  try {
    const stats = await statfs(BACKUPS_DIR);
    const available_bytes = stats.bfree * stats.bsize;
    res.json({ available_bytes, available_mb: Math.floor(available_bytes / (1024 * 1024)), ... });
  } catch (err) {
    logger.error('[admin/backups] disk-status error', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});
```

For `GET /api/admin/server-stats`, the response shape should be:

```javascript
{
  process: {
    uptime_seconds: number,       // process.uptime()
    uptime_human: string,         // formatted "3d 4h 22m"
    node_version: string,         // process.version e.g. "v22.13.1"
    platform: string,             // os.platform() e.g. "linux"
    arch: string,                 // os.arch() e.g. "x64"
  },
  memory: {
    heap_used_bytes: number,      // process.memoryUsage().heapUsed
    heap_total_bytes: number,     // process.memoryUsage().heapTotal
    rss_bytes: number,            // process.memoryUsage().rss
  },
  cpu: {
    load_1: number,               // os.loadavg()[0]
    load_5: number,               // os.loadavg()[1]
    load_15: number,              // os.loadavg()[2]
  },
  disk: {
    total_bytes: number,          // statfs blocks * bsize
    free_bytes: number,           // statfs bfree * bsize
    used_bytes: number,           // total - free
  },
  backups: {
    folder_size_bytes: number,    // sum of file sizes in BACKUPS_DIR
    file_count: number,
  },
  docker: null | {
    available: boolean,
    // raw docker stats if available
  }
}
```

### Uptime Formatting Helper

```javascript
// Pure function — no dependencies
function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const parts = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  parts.push(`${m}m`);
  return parts.join(' ');
}
```

### Backup Folder Size (Node.js readdir/stat — no CLI subprocess)

```javascript
// Source: verified working in this environment
async function getBackupFolderSize(dir) {
  try {
    const { readdir, stat } = await import('node:fs/promises');
    const entries = await readdir(dir);
    let total = 0;
    let count = 0;
    for (const f of entries) {
      const s = await stat(path.join(dir, f));
      if (s.isFile()) { total += s.size; count++; }
    }
    return { size_bytes: total, file_count: count };
  } catch {
    return { size_bytes: 0, file_count: 0 };
  }
}
```

**Why not `du`:** `du` CLI fails with permission errors in some Linux environments (verified on this machine). The readdir+stat approach is pure Node.js and handles the `server/backups/` directory (flat structure, no subdirectories) correctly.

### Docker Detection — /.dockerenv File Check (Recommended)

```javascript
import { access } from 'node:fs/promises';

async function detectDocker() {
  try {
    await access('/.dockerenv');
    return { available: true, detection_method: 'dockerenv_file' };
  } catch {
    return null;  // not in Docker, omit section entirely
  }
}
```

**Why this approach:** No subprocess spawning, no async timeout management, no stdout parsing. On this dev machine, `/.dockerenv` does not exist — the section will be omitted gracefully. In production Docker containers it will be present.

### Discord DM Fix — N+1 → Bulk Query

```javascript
// BEFORE (N+1 — one DB query per guild member with a matching role):
for (const [memberId, member] of members) {
  // ...
  const userRes = await req.db.query(`SELECT 1 FROM "User" WHERE discord_id = $1`, [memberId]);
  if (userRes.rows.length > 0) { already_registered++; continue; }
  // ...send DM
}

// AFTER (bulk — one query for all IDs):
const targetMembers = [];
for (const [memberId, member] of members) {
  if (member.user.bot) continue;
  const matchedRoleId = [...member.roles.cache.keys()].find(id => mappedRoleIds.has(id));
  if (matchedRoleId) targetMembers.push({ memberId, member, matchedRoleId });
}

const discordIds = targetMembers.map(m => m.memberId);
const registeredRes = await req.db.query(
  `SELECT discord_id FROM "User" WHERE discord_id = ANY($1)`,
  [discordIds]
);
const registeredSet = new Set(registeredRes.rows.map(r => r.discord_id));

for (const { memberId, member, matchedRoleId } of targetMembers) {
  if (registeredSet.has(memberId)) { already_registered++; continue; }
  // ...send DM
}
```

### Discord DM Fix — PLATFORM_URL Substitution

```javascript
// BEFORE (line 782 in discord-integration.js):
const siteUrl = process.env.SITE_URL || 'https://esports-hub.com';

// AFTER:
const siteUrl = process.env.PLATFORM_URL || 'https://sneakyunihub.com';
```

**SITE_URL audit result:** Only one occurrence in the entire codebase — line 782 of `server/routes/discord-integration.js`. All other URL references already use `PLATFORM_URL`.

### Discord DM Message Copy

```javascript
// Improved message — welcoming, platform-branded, action-oriented
await member.send(
  `Hi! You have a **${roleName}** role at **${uniName}** on Discord.\n\n` +
  `Your society uses **Sneaky's Esports Uni Hub** to manage committee members, teams, player trials, and more.\n\n` +
  `Sign up with your Discord account at ${siteUrl} to access the committee portal and get started.`
);
```

### Title Screen Fix — Hero Section

**Current state (line 48 of Homepage.jsx):**
```jsx
<section className="relative z-10 min-h-screen flex items-start md:items-center justify-center px-4 sm:px-6 pt-24 pb-12 md:py-0">
```

**Problem analysis:**
- On mobile: `pt-24` (96px) + `items-start` — heading starts 96px from top, below Navbar (correct)
- On desktop: `md:py-0` overrides to no padding, `md:items-center` centers in the full viewport height — but the Navbar is `fixed` and not in document flow, so the visible window for centering is `100vh` starting from 0, with Navbar overlapping the top ~72px. On shorter displays (e.g. 900px tall with browser chrome), the centered title can overlap the Navbar.

**Measured Navbar height:**
- Main nav row uses `py-4` (16px top + 16px bottom = 32px) around content
- Logo/text/buttons have `h-10` (40px) height
- Rendered Navbar height ≈ 72px
- `pt-24` = 96px provides ~24px buffer above that → correct choice over `pt-20`

**Fix:**
```jsx
// BEFORE:
<section className="relative z-10 min-h-screen flex items-start md:items-center justify-center px-4 sm:px-6 pt-24 pb-12 md:py-0">

// AFTER:
<section className="relative z-10 min-h-[100svh] flex items-start md:items-center justify-center px-4 sm:px-6 pt-24 pb-12 md:pt-24">
```

Changes:
1. `min-h-screen` → `min-h-[100svh]`: handles mobile browser chrome correctly; `100svh` = small viewport height (excludes mobile address bar). Tailwind v3 supports arbitrary values — no config change needed.
2. `md:py-0` → `md:pt-24`: ensures the hero content always starts at least 96px from the top on desktop, pushing content below the fixed Navbar on all display sizes.
3. The outer wrapper `<div className="relative min-h-screen ...">` should also be updated to `min-h-[100svh]` for consistency.

**Why not `md:pt-20` (80px):** Navbar height is ~72px. `pt-20` gives only 8px buffer. `pt-24` (96px) gives 24px buffer — more robust against unverified banner elements or slight size differences.

### ServerStats.tsx — Frontend Component Pattern

Follows `BackupsManager.tsx` pattern:

```typescript
// Pattern from BackupsManager.tsx — auto-refresh with useEffect + setInterval
const ServerStats = () => {
  const [stats, setStats] = useState<ServerStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.getServerStats();
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 30_000);
    return () => clearInterval(interval);
  }, [fetchStats]);
  // ...
};
```

### AdminSidebar.tsx — Adding New Nav Item

New icon (server/monitor SVG) + entry in `menuItems` array. Position: after `BackupsIcon` (last item), or between `ServerLogs` and `Backups` (infrastructure group). Claude's discretion per CONTEXT.md.

```typescript
// New SVG icon for server stats
const ServerStatsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
  </svg>
);
// Then in menuItems array:
{ path: '/admin/server-stats', label: 'Server Stats', icon: <ServerStatsIcon /> },
```

### adminService.ts — New Function

```typescript
// Add to client/src/services/adminService.ts following existing service pattern:
export interface ServerStatsData {
  process: {
    uptime_seconds: number;
    uptime_human: string;
    node_version: string;
    platform: string;
    arch: string;
  };
  memory: {
    heap_used_bytes: number;
    heap_total_bytes: number;
    rss_bytes: number;
  };
  cpu: {
    load_1: number;
    load_5: number;
    load_15: number;
  };
  disk: {
    total_bytes: number;
    free_bytes: number;
    used_bytes: number;
  };
  backups: {
    folder_size_bytes: number;
    file_count: number;
  };
  docker: { available: boolean } | null;
}

export async function getServerStats(): Promise<ServerStatsData> {
  const res = await fetch('/api/admin/server-stats', { credentials: 'include' });
  return parseResponse<ServerStatsData>(res);
}
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Disk free space | Manual `/proc/diskstats` parsing | `statfs` from `node:fs/promises` | Already in admin.js, handles all platforms |
| Backup folder size | `du` CLI subprocess | `readdir` + `stat` loop | `du` fails with permission errors in some Linux environments (verified) |
| Memory formatting | Custom formatter | Simple division, `toFixed(1)` + "MB" label | Trivial, no library needed |

---

## Common Pitfalls

### Pitfall 1: `md:py-0` Overrides Both Top AND Bottom Padding
**What goes wrong:** Changing `md:py-0` to `md:pt-24` is correct. However, the `pb-12` mobile padding is also desirable on desktop — verify whether dropping `md:py-0` without replacing `md:pb-*` causes unwanted visual shifts.
**How to avoid:** Use `md:pt-24` without any `md:pb-*` change (the `pb-12` from mobile applies on all breakpoints unless overridden — this is fine).
**Warning signs:** Too much bottom padding on desktop after fix.

### Pitfall 2: `min-h-[100svh]` Browser Support
**What goes wrong:** `svh` (small viewport height) was introduced in browsers in 2022-2023. Very old browsers fall back to 0 (invalid value) — `min-height` would compute to 0.
**How to avoid:** Use both `min-h-screen` and `min-h-[100svh]` — latter overrides if supported. But for this project (university esports students, modern browsers expected) this is acceptable risk.
**Actual recommendation:** Single `min-h-[100svh]` is fine; the `md:pt-24` fix is the primary safety mechanism and works regardless of viewport unit support.

### Pitfall 3: N+1 Fix Edge Case — Empty Member List
**What goes wrong:** If `targetMembers` is empty (no guild members hold mapped roles), calling `WHERE discord_id = ANY($1)` with an empty array throws a PostgreSQL error on some drivers.
**How to avoid:** Guard with `if (targetMembers.length === 0) return res.json({ notified: 0, already_registered: 0, dm_failed: 0 });` before the bulk query.

### Pitfall 4: statfs on `__dirname` vs. `/`
**What goes wrong:** `statfs(__dirname)` measures the partition where the server code lives, which may differ from the OS root partition. For a "overall disk space" stat, use the server directory since that is what matters for the deployment.
**How to avoid:** Use `statfs(path.resolve(__dirname, '..'))` (server root) — same partition as `BACKUPS_DIR`.

### Pitfall 5: Docker Detection Returning `null` Unexpectedly
**What goes wrong:** If the `/.dockerenv` check throws for a reason other than ENOENT (e.g. permission denied), it returns `null` — silently omits the Docker section, which is the correct graceful degradation behavior.
**How to avoid:** Catch all errors and return `null` — no error propagation to the response.

### Pitfall 6: AdminDashboard.tsx Route Must Use Relative Path
**What goes wrong:** Admin routes in `AdminDashboard.tsx` use relative paths (`/server-stats`, not `/admin/server-stats`) because `AdminDashboard` is mounted under `/admin/*`.
**How to avoid:** Follow the existing pattern — `<Route path="/server-stats" element={<ServerStats />} />` (matches `BackupsManager` route as `/backups`).

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest (server tests only for this phase) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/adminRoutes.test.js` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements → Test Map

| Deliverable | Behavior | Test Type | File | Status |
|-------------|----------|-----------|------|--------|
| Server stats API | GET /api/admin/server-stats returns 200 with metrics | integration | `adminRoutes.test.js` | Wave 0 needed |
| Server stats API | Rejects non-admin with 401/403 | integration | `adminRoutes.test.js` | Wave 0 needed |
| Discord DM fix | PLATFORM_URL used in notify-unsigned DM | integration | `discordRoutes.test.js` | Update existing test |
| Discord DM fix | Bulk query — single DB call, not N+1 | integration | `discordRoutes.test.js` | Update existing test |
| Title fix | CSS class change — no automated test | manual | n/a | Manual verify |

### Sampling Rate
- **Per task commit:** `TEST_DATABASE_URL=... npx vitest run server/tests/app/adminRoutes.test.js server/tests/app/discordRoutes.test.js`
- **Per wave merge:** Full suite `TEST_DATABASE_URL=... npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] Add `GET /api/admin/server-stats` test cases to `server/tests/app/adminRoutes.test.js` (401 reject + 200 shape check)
- [ ] Update notify-unsigned test in `server/tests/app/discordRoutes.test.js` to assert `PLATFORM_URL` in DM message

*(Existing test infrastructure covers all other requirements — no new files needed)*

---

## Code Examples

### Verified: `statfs` for Disk Space (from admin.js line 2793)
```javascript
// Source: server/routes/admin.js existing disk-status endpoint
const stats = await statfs(BACKUPS_DIR);
const available_bytes = stats.bfree * stats.bsize;
const total_bytes = stats.blocks * stats.bsize;
const used_bytes = total_bytes - available_bytes;
```

### Verified: `process.memoryUsage()` shape (Node.js v22.13.1)
```javascript
// { rss: 43130880, heapTotal: 5255168, heapUsed: 3692088, external: 1203881, arrayBuffers: 10515 }
const { heapUsed, heapTotal, rss } = process.memoryUsage();
```

### Verified: `os.loadavg()` shape
```javascript
// Returns [1min, 5min, 15min] e.g. [0.57, 0.29, 0.22]
const [load_1, load_5, load_15] = os.loadavg();
```

### Verified: AdminDashboard.tsx Route Addition Pattern
```typescript
// Source: client/src/components/admin/AdminDashboard.tsx (existing pattern)
import ServerStats from './ServerStats';
// Inside <Routes>:
<Route path="/server-stats" element={<ServerStats />} />
```

### Verified: notify-unsigned Existing Test Pattern
```javascript
// Source: server/tests/app/discordRoutes.test.js line 215
it('notifies unsigned members', async () => {
  const mockMember = {
    user: { bot: false },
    roles: { cache: new Map([['role-123', { id: 'role-123' }]]) },
    send: vi.fn().mockResolvedValue(true)
  };
  authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
    members: { fetch: vi.fn().mockResolvedValue(new Map([['user-missing', mockMember]])) }
  });
  const res = await request(authedApp.app).post(`/api/committee/${uniId}/discord/notify-unsigned`);
  expect(res.body.notified).toBe(1);
  expect(mockMember.send).toHaveBeenCalled();
  // Add assertion: expect(mockMember.send).toHaveBeenCalledWith(expect.stringContaining('PLATFORM_URL_value'))
});
```

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| `100vh` for full-screen hero | `100svh` (small viewport height) | Excludes mobile browser chrome — no content hidden behind address bar |
| `SITE_URL` env var | `PLATFORM_URL` env var | Consistent with all other URL references in codebase |
| N+1 queries per Discord member | Bulk `ANY($1)` query | O(N) DB calls → O(1); critical at scale |

---

## Open Questions

1. **Docker section on non-Docker deployments**
   - What we know: `/.dockerenv` does not exist on the current dev machine (WSL2). The section will be `null`.
   - What's unclear: Whether the production deployment is Docker-based.
   - Recommendation: Return `docker: null` and omit the Docker section from the UI when null — fully correct behavior regardless.

2. **`svh` Tailwind v3 arbitrary value behavior**
   - What we know: Tailwind v3 passes arbitrary CSS values through; `min-h-[100svh]` will emit `min-height: 100svh` which is valid CSS in modern browsers.
   - What's unclear: No Tailwind docs were explicitly verified for `svh` arbitrary values.
   - Recommendation: HIGH confidence this works given Tailwind's arbitrary value passthrough design. `md:pt-24` is the primary fix regardless.

---

## Sources

### Primary (HIGH confidence)
- Node.js built-in `os` module — verified via `node -e` on project machine (v22.13.1)
- Node.js built-in `process` module — verified via `node -e` on project machine
- `node:fs/promises` `statfs` — verified working in codebase (admin.js line 2793) and via direct test
- `node:fs/promises` `readdir`/`stat` — verified working for folder size calculation
- `server/routes/admin.js` — read directly, statfs pattern confirmed, BACKUPS_DIR constant confirmed
- `server/routes/discord-integration.js` — read directly, SITE_URL bug at line 782 confirmed, N+1 pattern confirmed
- `client/src/components/Homepage.jsx` — read directly, hero class string confirmed at line 48
- `client/src/components/admin/AdminSidebar.tsx` — read directly, menuItems array pattern confirmed
- `client/src/components/admin/AdminDashboard.tsx` — read directly, Route pattern confirmed
- `client/src/services/adminService.ts` — read directly, `getServerLogs`/`getDiskStatus` patterns confirmed
- `server/tests/app/discordRoutes.test.js` — read directly, notify-unsigned test at line 209 confirmed
- `server/tests/app/adminRoutes.test.js` — read directly, test patterns confirmed

### Secondary (MEDIUM confidence)
- Tailwind v3 arbitrary values for `svh` — based on known Tailwind arbitrary value passthrough behavior; not explicitly verified against Tailwind docs

---

## Metadata

**Confidence breakdown:**
- Server stats implementation: HIGH — all APIs verified as working Node.js built-ins, pattern directly mirrors existing admin.js endpoints
- Discord DM fix: HIGH — bug location confirmed at line 782, bulk query pattern matches PERF-04 approach used elsewhere
- Title screen fix: HIGH — class string confirmed at line 48, Navbar height measured from source, `pt-24` vs `pt-20` decision reasoned from source
- Test coverage: HIGH — existing test infrastructure confirmed, gaps are additive (new test cases, not new files)

**Research date:** 2026-03-16
**Valid until:** 2026-04-16 (stable APIs, no fast-moving dependencies)
