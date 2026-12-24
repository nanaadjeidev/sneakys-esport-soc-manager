# Phase 10: Server Stats, Discord DM Fix, Title Screen Fix - Context

**Gathered:** 2026-03-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Three focused deliverables:
1. **Server stats panel** — new admin sidebar tab showing Node.js process and system health metrics
2. **Discord DM notification fix** — fix the SITE_URL/PLATFORM_URL mismatch in `notify-unsigned`, resolve N+1 query, improve DM message copy
3. **Title screen fix** — fix the homepage hero heading overlapping with the fixed Navbar on some display sizes/resolutions

No new user-facing features beyond the server stats panel. No API contract changes.

</domain>

<decisions>
## Implementation Decisions

### Server Stats — Location & Structure
- New dedicated admin sidebar tab: `/admin/server-stats` route, new `ServerStats.tsx` component
- Follows existing pattern: add route to `AdminDashboard.tsx`, add nav item to `AdminSidebar.tsx` (same as `/server-logs` → `ServerLogs.tsx` and `/backups` → `BackupsManager.tsx`)
- Does NOT go in `AdminOverview` — separate concern from platform stats (user/uni counts)

### Server Stats — What to Show
- **Process uptime** — formatted as human-readable duration (e.g. "3d 4h 22m") from `process.uptime()`
- **Memory usage** — heap used / heap total from `process.memoryUsage()` (e.g. "142MB / 256MB")
- **CPU load average** — 1/5/15 min from `os.loadavg()`
- **Node.js version + platform** — `process.version`, `os.platform()`, `os.arch()`
- **Disk storage** — both overall disk space AND backup folder size separately (statfs on server dir + du on `server/backups/`)
- **Docker stats** — show if available, hide if not. Try to detect Docker (check `/.dockerenv` or `docker stats` CLI); gracefully omit section if Docker is unavailable — no errors shown

### Server Stats — Refresh Behavior
- Auto-refresh every 30 seconds
- Manual refresh button also available

### Server Stats — API Endpoint
- New `GET /api/admin/server-stats` endpoint in `server/routes/admin.js`
- Returns all process/OS metrics in one response
- Protected by `requirePlatformAdmin` (consistent with all admin routes)

### Discord DM Fix — SITE_URL bug
- Replace `process.env.SITE_URL` with `process.env.PLATFORM_URL` in `server/routes/discord-integration.js` `notify-unsigned` endpoint
- Audit for any other `SITE_URL` references in the codebase — fix any found

### Discord DM Fix — N+1 query
- Replace per-member `SELECT 1 FROM "User" WHERE discord_id = $1` loop with a bulk query:
  Collect all guild member Discord IDs, then fetch all registered platform accounts in one query using `WHERE discord_id = ANY($1)`, check membership in memory
- Consistent with PERF-04 approach (bulk UPDATE pattern used elsewhere in this milestone)

### Discord DM Fix — Message copy
- Improve the DM message to be more welcoming and clear about what the platform offers
- Include platform name ("Sneaky's Esports Uni Hub"), mention what they can do once registered
- Use `PLATFORM_URL` for the sign-up link

### Title Screen Fix
- Problem: homepage hero section on desktop uses `md:py-0` (no vertical padding) and relies on flex `items-center` for vertical centering. The Navbar is `fixed` (not in document flow), so on shorter displays or when browser window is not fullscreen, the centered title can overlap with the Navbar.
- Fix: add `md:pt-20` or `md:pt-24` to the hero section's desktop padding to account for fixed Navbar height, ensuring the title always starts below the Navbar
- Use `100svh` instead of `min-h-screen` (which maps to `100vh`) to also handle browser chrome on mobile

### Claude's Discretion
- Exact Docker detection approach (check `/.dockerenv` file vs. spawn `docker stats` CLI subprocess)
- Whether disk stats and backup folder size are computed on-the-fly or cached briefly (acceptable to cache for 30s)
- Exact DM message wording for the improved copy
- Exact px value for hero top padding fix (`pt-20` vs `pt-24` — depends on measured Navbar height)
- Sidebar position order for new "Server Stats" nav item

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/routes/admin.js`: All new server-stats endpoint goes here — `requirePlatformAdmin`, structured logging, and `statfs` patterns already established (statfs used in backups disk-status check)
- `client/src/components/admin/ServerLogs.tsx`: UI pattern to follow — table/card layout, auto-refresh logic, manual refresh button, error states
- `client/src/components/admin/BackupsManager.tsx`: Another admin panel pattern — polling/refresh, disk space display
- `AdminDashboard.tsx`: Add `<Route path="/server-stats" element={<ServerStats />} />` — route-based nav, no tab state needed
- `client/src/components/admin/shared/AdminSidebar.tsx`: Add nav item for "Server Stats"

### Established Patterns
- All admin endpoints: `requirePlatformAdmin` guard + structured Winston logging (`logger.info/error` with `ctx(req, ...)`)
- Zod validation at route entry (Phase 2 pattern) — server-stats GET has no body, so no schema needed
- Process/OS stats: `process.uptime()`, `process.memoryUsage()`, `os.loadavg()`, `os.platform()`, `os.arch()`, `os.freemem()`, `os.totalmem()` — all available without extra deps
- `statfs` already imported in `admin.js` for backups disk check — reuse for server stats disk section
- `adminService.ts`: Add `getServerStats()` function following existing service pattern

### Integration Points
- `server/routes/admin.js`: New `GET /api/admin/server-stats` endpoint
- `client/src/services/adminService.ts`: New `getServerStats()` function
- `client/src/components/admin/AdminDashboard.tsx`: Add new route
- `client/src/components/admin/shared/AdminSidebar.tsx`: Add nav item
- `server/routes/discord-integration.js` line ~805: Replace `SITE_URL` → `PLATFORM_URL`
- `client/src/components/Homepage.jsx` line 48: Fix hero section padding (add `md:pt-20`)

</code_context>

<specifics>
## Specific Ideas

- Server stats panel: modelled on `ServerLogs.tsx` visual style — consistent with admin panel aesthetics
- Discord DM message improvement: make it welcoming with platform context, not just a bare sign-up link
- Homepage fix: investigate if `pt-24` (currently on mobile) is sufficient for all cases, or if a consistent `pt-24` across breakpoints (dropping `md:py-0`) is the better fix

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 10-server-stats-on-admin-page-investigating-discord-dm-notifications-not-working-investigating-title-screen-coinciding-with-the-task-bar-on-some-displays*
*Context gathered: 2026-03-16*
