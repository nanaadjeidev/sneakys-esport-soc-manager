# Phase 9: SEO Enhancement - Context

**Gathered:** 2026-03-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Make the platform discoverable by search engines: deliver a dynamic sitemap.xml covering all public pages, a robots.txt that correctly gates crawlers, a humans.txt static file, and fill gaps in the existing OG meta tag system. No new user-facing features — this is purely SEO and crawler-compliance work.

</domain>

<decisions>
## Implementation Decisions

### Sitemap scope
- Include: university profiles (`/university/:url_slug`), team pages (`/team/:team_id`), user profiles (`/user/:username`), article pages (`/university/:slug/articles/:article_slug`), and static pages (`/`, `/about`, `/universities`, `/templates`, `/scrims`)
- Exclude: trial sign-up pages (too dynamic/session-scoped)
- Each entry includes `<loc>` + `<lastmod>` using `updated_at` from DB where available; fall back to current date for static pages
- Served as a **dynamic Express route** at `GET /sitemap.xml` — hits DB on request, returns fresh XML
- No static generation or cron; simplicity preferred

### robots.txt policy
- Disallow for all crawlers: `/api/`, `/admin/`, `/committee/`, `/settings`, `/dashboard`, `/uploads/`, `/public/logos/`
- Declare sitemap URL in robots.txt: `Sitemap: https://sneakyunihub.com/sitemap.xml` (use `PLATFORM_URL` env var)
- Allow everything else (public university, team, user, article pages are indexable)
- Can be served as a static file or a minimal Express route that injects `PLATFORM_URL` dynamically

### humans.txt content
- Include: developer credits (name/handle), tech stack (React, Node.js, PostgreSQL, Socket.IO, Tailwind CSS, TypeScript), standards compliance (HTML5, CSS3, WCAG 2.1 AA), and a last updated date
- Served as a **static file** in `client/public/humans.txt` — no dynamic generation needed

### OG meta coverage gaps to fill
- **Article pages** — `/university/:slug/articles/:article_slug` currently fall through to generic SPA HTML for bots. Add a dedicated OG bot route: title from article title, description from article excerpt/content, URL from the article path, university name as site context
- **Canonical URL tags** — Add `<link rel="canonical" href="...">` to all existing bot-served OG HTML responses (university, team, user, trial, article, static pages). The URL is already built in each OG route handler
- **Universities listing page** — Upgrade from static OG description to a dynamic one: query university count from DB and embed it (e.g. "Browse 47 university esports societies on Sneaky's Esports Hub")
- **Trial pages** — Enhance OG description to include trial session status: if a session is active and has a date, include "Trials open" or the session date in the OG description

### Claude's Discretion
- Exact DB queries for sitemap (whether to JOIN tables or run parallel queries)
- Cache duration for sitemap if load warrants it
- Whether robots.txt is static or a tiny Express route (choose based on PLATFORM_URL injection need)
- Sitemap XML formatting and indentation

</decisions>

<specifics>
## Specific Ideas

- The `/universities` listing OG should dynamically reflect the live university count — "Browse X university esports societies" — so it stays accurate as the platform grows
- Trial OG enhancement: signal "Trials open" if a session is active, to make the OG preview more actionable for Discord shares

</specifics>

<code_context>
## Existing Code Insights

### Reusable Assets
- `BOT_UA_RE` (`app.js:183`): already covers Googlebot, Bingbot, Yandexbot, Discord, Twitter, Slack, Facebook — all sitemap and OG consumers
- `PLATFORM_URL` env var (`app.js:703`): defaults to `https://sneakyunihub.com` — use for absolute URLs in sitemap and robots.txt
- `PLATFORM_OG_IMAGE` env var (`app.js:704`): default fallback image already wired up
- OG bot HTML builder at `app.js:203–214`: reusable `buildOGHtml()` pattern (or inline template) — extend for articles, add canonical to all
- Existing OG routes: university (`/university/:slug`), trials (`/university/:slug/:gamename`), user (`/user/:username`), team (`/team/:id`), static pages — all in `app.js` OG middleware block
- `server/tests/app/ogRoutes.test.js`: existing OG test infrastructure — new routes should follow this pattern

### Established Patterns
- Bot detection: check `BOT_UA_RE.test(ua)` early, call `next()` for real users — all new OG routes must follow this
- OG routes use direct DB pool queries (not service layer) — consistent with existing approach
- Static files served from `client/public/` via Vite in dev, direct serve in prod — correct location for `humans.txt`
- `server/routes/public.js`: has `/api/university/:slug/articles/:article_slug` route that returns article data — sitemap and OG can reuse the same DB query pattern

### Integration Points
- Sitemap route lives in `server/app.js` or a new `server/routes/sitemap.js` mounted at root
- robots.txt either goes in `client/public/robots.txt` (if static) or as an Express route before the SPA catch-all
- humans.txt goes in `client/public/humans.txt` (static)
- Article OG route needs to be added before the SPA catch-all in `app.js`, following the same pattern as the university/team OG routes

</code_context>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 09-seo-enhancement-including-sitemaps-robots-txt-humans-txt-etc*
*Context gathered: 2026-03-16*
