# Phase 9: SEO Enhancement - Research

**Researched:** 2026-03-16
**Domain:** SEO infrastructure — sitemap.xml, robots.txt, humans.txt, OpenGraph meta tags
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Sitemap scope:**
- Include: university profiles (`/university/:url_slug`), team pages (`/team/:team_id`), user profiles (`/user/:username`), article pages (`/university/:slug/articles/:article_slug`), and static pages (`/`, `/about`, `/universities`, `/templates`, `/scrims`)
- Exclude: trial sign-up pages (too dynamic/session-scoped)
- Each entry includes `<loc>` + `<lastmod>` using `updated_at` from DB where available; fall back to current date for static pages
- Served as a **dynamic Express route** at `GET /sitemap.xml` — hits DB on request, returns fresh XML
- No static generation or cron; simplicity preferred

**robots.txt policy:**
- Disallow for all crawlers: `/api/`, `/admin/`, `/committee/`, `/settings`, `/dashboard`, `/uploads/`, `/public/logos/`
- Declare sitemap URL in robots.txt: `Sitemap: https://sneakyunihub.com/sitemap.xml` (use `PLATFORM_URL` env var)
- Allow everything else (public university, team, user, article pages are indexable)
- Can be served as a static file or a minimal Express route that injects `PLATFORM_URL` dynamically

**humans.txt content:**
- Include: developer credits (name/handle), tech stack (React, Node.js, PostgreSQL, Socket.IO, Tailwind CSS, TypeScript), standards compliance (HTML5, CSS3, WCAG 2.1 AA), and a last updated date
- Served as a **static file** in `client/public/humans.txt` — no dynamic generation needed

**OG meta coverage gaps to fill:**
- **Article pages** — `/university/:slug/articles/:article_slug` currently fall through to generic SPA HTML for bots. Add a dedicated OG bot route: title from article title, description from article excerpt/content, URL from the article path, university name as site context
- **Canonical URL tags** — Add `<link rel="canonical" href="...">` to all existing bot-served OG HTML responses (university, team, user, trial, article, static pages). The URL is already built in each OG route handler
- **Universities listing page** — Upgrade from static OG description to a dynamic one: query university count from DB and embed it
- **Trial pages** — Enhance OG description to include trial session status: if a session is active and has a date, include "Trials open" or the session date in the OG description

### Claude's Discretion
- Exact DB queries for sitemap (whether to JOIN tables or run parallel queries)
- Cache duration for sitemap if load warrants it
- Whether robots.txt is static or a tiny Express route (choose based on PLATFORM_URL injection need)
- Sitemap XML formatting and indentation

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| SEO-01 | Dynamic `sitemap.xml` generated serving all public university and team pages | Dynamic Express route pattern, DB queries for url_slug/team_id/username/article slug, `<lastmod>` from `updated_at` where available |
| SEO-02 | `robots.txt` and `humans.txt` present and correctly configured | robots.txt as Express route (for PLATFORM_URL injection), humans.txt as static file in client/public/ |
| SEO-03 | Meta tags for OpenGraph and Twitter dynamically set for university and team profiles | Extend existing `buildOgHtml()` with canonical tag; add article OG route; enhance trial + universities OG |
</phase_requirements>

---

## Summary

This phase delivers crawler compliance infrastructure that is entirely server-side and requires no new DB migrations or frontend components. The work is cleanly bounded: three new files/routes (sitemap, robots.txt, humans.txt), four modifications to existing OG routes in `app.js` (add canonical tag, dynamic universities count, article OG route, enhanced trial description), and supporting tests following the established `ogRoutes.test.js` pattern.

The codebase already has 95% of the infrastructure needed. `buildOgHtml()` at `app.js:194-218` is the canonical template for all OG responses. `PLATFORM_URL` at `app.js:703` provides the base URL. `BOT_UA_RE` at `app.js:183` provides bot detection. The only net-new additions are: the sitemap route (which needs parallel DB queries across four entity types), a robots.txt route (tiny, for PLATFORM_URL injection), and `client/public/humans.txt` (static).

**Primary recommendation:** Implement all work as modifications and additions inside `server/app.js` for OG and as an Express route for sitemap/robots — consistent with the established pattern. No new route files are needed unless the planner prefers a `server/routes/sitemap.js` file for cleanliness.

---

## Standard Stack

### Core (what the project already uses — no new installs)
| Library/API | Version | Purpose | Why Standard |
|-------------|---------|---------|--------------|
| Express (built-in `res.set`/`res.send`) | existing | Serve XML and text responses | Already in use |
| PostgreSQL pool (existing `pool`) | existing | DB queries for sitemap data | Consistent with all OG routes |
| `PLATFORM_URL` env var | existing | Absolute URL base for sitemap/canonical | Already wired at app.js:703 |
| `buildOgHtml()` | existing | OG HTML response builder | Extend in-place with canonical |

### No New Dependencies
No npm packages required. Sitemap XML is hand-rolled as a template string (standard practice for single-domain sitemaps of this scale). Libraries like `sitemap` (npm) add overhead without benefit here — the XML format is trivial to produce correctly for this use case.

**Installation:** None required.

---

## Architecture Patterns

### Recommended File Structure (changes only)
```
server/
└── app.js                  # sitemap route + robots.txt route + OG modifications

client/public/
└── humans.txt              # NEW static file (served by Vite/Express static)

server/tests/app/
└── ogRoutes.test.js        # EXTEND with article OG + canonical + sitemap tests
└── sitemapRoutes.test.js   # NEW (or extend ogRoutes.test.js)
```

### Pattern 1: Dynamic Sitemap Route
**What:** Express `GET /sitemap.xml` route that runs parallel DB queries, builds XML, and returns with correct Content-Type.
**When to use:** Any time a sitemap requires live DB data and has no caching requirement (as decided).
**Placement in app.js:** Register BEFORE the static middleware and the SPA catch-all. The existing OG routes are already placed there (lines 706–902). The sitemap route should be added in the same block, ideally before the OG bot routes since it serves all user agents (not just bots).

```javascript
// Source: established Express pattern + Sitemaps protocol (sitemaps.org)
const PLATFORM_URL = process.env.PLATFORM_URL || 'https://sneakyunihub.com';

app.get('/sitemap.xml', async (req, res) => {
  try {
    const now = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    const [uniRes, teamRes, userRes, articleRes] = await Promise.all([
      pool.query(`SELECT url_slug, created_at FROM university ORDER BY uni_id`),
      pool.query(`SELECT team_id, created_at FROM team WHERE is_active = TRUE ORDER BY team_id`),
      pool.query(`SELECT username, created_at FROM "User" WHERE verified = TRUE ORDER BY user_id`),
      pool.query(
        `SELECT u.url_slug, a.slug AS article_slug, a.updated_at
         FROM universityarticle a
         JOIN university u ON u.uni_id = a.uni_id
         WHERE a.is_published = TRUE
         ORDER BY a.updated_at DESC`
      ),
    ]);

    const staticPages = ['/', '/about', '/universities', '/templates', '/scrims'];

    const urls = [
      ...staticPages.map(path => ({ loc: `${PLATFORM_URL}${path}`, lastmod: now })),
      ...uniRes.rows.map(r => ({
        loc: `${PLATFORM_URL}/university/${r.url_slug}`,
        lastmod: (r.created_at || new Date()).toISOString().split('T')[0],
      })),
      ...teamRes.rows.map(r => ({
        loc: `${PLATFORM_URL}/team/${r.team_id}`,
        lastmod: (r.created_at || new Date()).toISOString().split('T')[0],
      })),
      ...userRes.rows.map(r => ({
        loc: `${PLATFORM_URL}/user/${r.username}`,
        lastmod: (r.created_at || new Date()).toISOString().split('T')[0],
      })),
      ...articleRes.rows.map(r => ({
        loc: `${PLATFORM_URL}/university/${r.url_slug}/articles/${r.article_slug}`,
        lastmod: (r.updated_at || new Date()).toISOString().split('T')[0],
      })),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${u.lastmod}</lastmod>
  </url>`).join('\n')}
</urlset>`;

    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  } catch (err) {
    logger.error('[sitemap] Failed to generate sitemap', { error: err.message });
    res.status(500).send('');
  }
});
```

### Pattern 2: robots.txt as a Minimal Express Route
**What:** Express route that injects `PLATFORM_URL` so the `Sitemap:` directive is always correct regardless of environment.
**Why route, not static file:** The locked decision allows either approach, but a static file cannot reference `PLATFORM_URL` — it would hardcode the production URL and be wrong in staging/dev. A minimal Express route solves this cleanly.

```javascript
// Source: robots.txt protocol (robotstxt.org)
app.get('/robots.txt', (req, res) => {
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.send(`User-agent: *
Disallow: /api/
Disallow: /admin/
Disallow: /committee/
Disallow: /settings
Disallow: /dashboard
Disallow: /uploads/
Disallow: /public/logos/

Sitemap: ${PLATFORM_URL}/sitemap.xml
`);
});
```

### Pattern 3: Extending buildOgHtml() with Canonical Tag
**What:** Add `<link rel="canonical">` to the existing `buildOgHtml()` function. All existing call sites already pass `pageUrl`, so this is a single-line change.

```javascript
// Extend buildOgHtml() in app.js — add one line to the <head>
function buildOgHtml({ title, description, imageUrl, pageUrl }) {
  // ... existing escaping ...
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <link rel="canonical" href="${safeUrl}" />   <!-- ADD THIS LINE -->
  <meta property="og:type" content="website" />
  <!-- ... rest unchanged ... -->
</head>
<body></body>
</html>`;
}
```

### Pattern 4: Article OG Route
**What:** New Express route in the OG middleware block for `/university/:slug/articles/:article_slug` bot requests.
**Important:** The existing university route at `app.js:706-747` already includes `/university/:slug/articles/:article_slug` in its route array — but it does NOT fetch article-specific data. The article OG route must be registered BEFORE the generic university route to intercept bot requests correctly, or the generic university route must be narrowed to exclude the articles sub-path.

```javascript
// Register BEFORE the generic /university/:slug route for bots
app.get('/university/:slug/articles/:article_slug', async (req, res, next) => {
  const ua = req.headers['user-agent'] || '';
  if (!BOT_UA_RE.test(ua)) return next();

  const { slug, article_slug } = req.params;
  try {
    const result = await pool.query(
      `SELECT a.title, a.content, a.cover_image_url, a.updated_at,
              u.uni_name, u.society_name, u.url_slug
       FROM universityarticle a
       JOIN university u ON u.uni_id = a.uni_id
       WHERE (u.url_slug = $1 OR u.uni_id::text = $1)
         AND a.slug = $2
         AND a.is_published = TRUE
       LIMIT 1`,
      [slug, article_slug]
    );
    if (result.rows.length === 0) return next();

    const article = result.rows[0];
    const uniName = article.society_name || `${article.uni_name} Esports`;
    const title = `${article.title} | ${uniName}`;
    // Use first 200 chars of content stripped of markdown as description fallback
    const rawDesc = article.content
      ? article.content.replace(/[#*`[\]]/g, '').slice(0, 200).trim()
      : null;
    const description = rawDesc || `Read this article from ${uniName} on Sneaky's Esports Uni Hub.`;
    const imageUrl = article.cover_image_url
      ? (article.cover_image_url.startsWith('http') ? article.cover_image_url : `${PLATFORM_URL}${article.cover_image_url}`)
      : PLATFORM_OG_IMAGE;
    const pageUrl = `${PLATFORM_URL}/university/${article.url_slug}/articles/${article_slug}`;

    return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
  } catch (err) {
    logger.error('[OG] Failed to generate article meta tags', { error: err.message });
    return next();
  }
});
```

### Pattern 5: Dynamic Universities Listing OG
**What:** Replace the static `/universities` entry in `STATIC_OG_PAGES` with a dedicated async route that queries the university count.

```javascript
// Replace STATIC_OG_PAGES '/universities' entry with a dedicated route
app.get('/universities', async (req, res, next) => {
  const ua = req.headers['user-agent'] || '';
  if (!BOT_UA_RE.test(ua)) return next();

  try {
    const countRes = await pool.query(`SELECT COUNT(*) AS cnt FROM university`);
    const count = parseInt(countRes.rows[0].cnt, 10);
    return res.send(buildOgHtml({
      title: "Universities | Sneaky's Esports Uni Hub",
      description: `Browse ${count} university esports societies on Sneaky's Esports Uni Hub.`,
      imageUrl: PLATFORM_OG_IMAGE,
      pageUrl: `${PLATFORM_URL}/universities`,
    }));
  } catch (err) {
    logger.error('[OG] Failed to generate universities listing meta tags', { error: err.message });
    return next();
  }
});
```

### Pattern 6: Enhanced Trial OG with Status
**What:** Modify the existing trial OG route (app.js:749-785) to include trial session status and date in the description.

```javascript
// Extend the existing trial query to include session status and date
const result = await pool.query(
  `SELECT u.uni_name, u.society_name, u.logo_url, u.url_slug,
          g.game_name, ts.status, ts.session_date
   FROM University u
   JOIN TrialSession ts ON ts.uni_id = u.uni_id
   JOIN Game g ON g.game_id = ts.game_id
   WHERE (u.url_slug = $1 OR u.uni_id::text = $1)
     AND LOWER(g.game_name) = LOWER($2)
     AND ts.status != 'closed'
   LIMIT 1`,
  [url_slug, actualGameName]
);

// Build status-aware description
const isOpen = uni && uni.status === 'open';
const sessionDate = uni?.session_date
  ? new Date(uni.session_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  : null;
const statusNote = isOpen && sessionDate
  ? ` Trials open — ${sessionDate}.`
  : isOpen
    ? ' Trials currently open.'
    : '';
const description = `Sign up for ${gameName} trials at ${uniName} via Sneaky's Esports Uni Hub.${statusNote}`;
```

### Anti-Patterns to Avoid
- **Including `/university/:slug/articles/:article_slug` in the generic university route array:** The existing `app.get(['/university/:slug', ..., '/university/:slug/articles/:article_slug'])` block would serve generic university OG for article bots. The article route must be registered first (more specific wins) OR the generic route array must be pruned to exclude the articles sub-path.
- **Hand-rolling XML escaping for sitemap `<loc>` values:** Reuse the existing `escapeHtml()` function already in `app.js:185-192`. URL slugs from the DB should be safe, but defence-in-depth is correct here.
- **Static robots.txt with hardcoded URL:** Would be wrong in non-production environments. Use the Express route approach.
- **Blocking `/public/` broadly in robots.txt:** The decision specifies `/public/logos/` specifically. Blocking `/public/` broadly would prevent game icon access which is intentionally public.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Sitemap XML library | `npm install sitemap` | Hand-rolled template string | Scale is ~hundreds of URLs; library adds no value, adds a dependency |
| HTML entity escaping | Custom escape fn | Existing `escapeHtml()` at app.js:185 | Already correct and tested |
| Bot detection | New UA pattern | Existing `BOT_UA_RE` at app.js:183 | Already covers all major crawlers |

**Key insight:** This phase is almost entirely wiring existing patterns into new endpoints. The most complex piece is ordering the Express routes correctly so the specific article route fires before the generic university route for bots.

---

## Common Pitfalls

### Pitfall 1: Article Route Order Conflict
**What goes wrong:** The existing university OG route at `app.js:706` already registers `/university/:slug/articles/:article_slug` in its route array. Express matches routes in registration order. If the article-specific OG route is registered after the generic university route, the generic route wins and articles get university-level OG instead of article-specific OG.
**Why it happens:** The original university route was written to catch all sub-paths for the same OG description — reasonable at the time, but now superseded.
**How to avoid:** Register the article-specific OG route BEFORE the generic university route. Alternatively, remove `/university/:slug/articles/:article_slug` from the generic university route's path array — then both routes coexist without conflict.
**Warning signs:** Test: send a Discord bot UA to `/university/university-of-portsmouth/articles/some-article` — if you get university OG instead of article OG, the order is wrong.

### Pitfall 2: Missing `updated_at` on Key Tables
**What goes wrong:** `university` and `team` tables have only `created_at` — no `updated_at` column. Using `updated_at` in the sitemap query for these tables will fail or return NULL.
**Why it happens:** Those tables predate the `set_updated_at()` trigger pattern added later. Only `universityarticle`, `universitypageconfig`, and `universityevent` have `updated_at` with auto-update triggers.
**How to avoid:** Use `created_at` as the `<lastmod>` fallback for universities and teams (acceptable per sitemap spec — `lastmod` is advisory). For articles, use `updated_at` which is properly maintained.
**Warning signs:** SQL error `column "updated_at" does not exist` in sitemap route if incorrect column is queried.

### Pitfall 3: robots.txt Served Before API Routes
**What goes wrong:** If `GET /robots.txt` is registered after the API router mounts, but the API router also handles paths without `/api/` prefix (it doesn't here, but worth verifying), there could be conflicts.
**Why it happens:** Express route registration order matters globally.
**How to avoid:** Register `/robots.txt` and `/sitemap.xml` in the same block as the other pre-SPA-catch-all routes (after the API routers, before the catch-all `app.get('*')`). This is exactly where the existing OG routes live.

### Pitfall 4: Content-Type for Sitemap
**What goes wrong:** Google and other crawlers may reject or warn about sitemaps served as `text/html` or without charset.
**Why it happens:** Express defaults `Content-Type` based on response format detection; `res.send(xmlString)` might default to `text/html`.
**How to avoid:** Explicitly set `res.set('Content-Type', 'application/xml; charset=utf-8')` before calling `res.send()`.
**Warning signs:** Google Search Console reports "couldn't fetch" or content type warning for the sitemap.

### Pitfall 5: Unverified User Profiles in Sitemap
**What goes wrong:** Including unverified users (email not confirmed) in the sitemap exposes stub profiles to crawlers, creating low-quality pages that hurt SEO.
**Why it happens:** The `"User"` table has a `verified` column — profiles only make sense for verified users.
**How to avoid:** Filter `WHERE verified = TRUE` in the sitemap user query (already in the code example above).

---

## Code Examples

### Sitemap XML structure (sitemaps.org standard)
```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://sneakyunihub.com/</loc>
    <lastmod>2026-03-16</lastmod>
  </url>
  <url>
    <loc>https://sneakyunihub.com/university/university-of-portsmouth</loc>
    <lastmod>2025-11-04</lastmod>
  </url>
</urlset>
```
Source: https://www.sitemaps.org/protocol.html (HIGH confidence — official spec)

### robots.txt structure (verified format)
```
User-agent: *
Disallow: /api/
Disallow: /admin/
Disallow: /committee/
Disallow: /settings
Disallow: /dashboard
Disallow: /uploads/
Disallow: /public/logos/

Sitemap: https://sneakyunihub.com/sitemap.xml
```
Source: https://developers.google.com/search/docs/crawling-indexing/robots/create-robots-txt (HIGH confidence — official Google docs)

### humans.txt structure (humanstxt.org standard)
```
/* TEAM */
Developer: Sneaky
Handle: @sneaky

/* THANKS */
University esports communities across the UK

/* TECHNOLOGY COLOPHON */
Standards: HTML5, CSS3, WCAG 2.1 AA
Components: React, Node.js, PostgreSQL, Socket.IO, Tailwind CSS, TypeScript
```
Source: https://humanstxt.org/ (MEDIUM confidence — community standard, no RFC)

### Existing test pattern to extend (ogRoutes.test.js)
```javascript
// Source: server/tests/app/ogRoutes.test.js
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

const ctx = await createTestApp();
const app = ctx.app;

afterAll(async () => { await ctx.pool.end(); });

describe('OG preview routes', () => {
  const ua = { 'User-Agent': 'Discordbot/2.0' };
  // ... existing tests ...
  it('returns OG HTML with canonical tag for university page', async () => {
    const res = await request(app).get('/university/university-of-portsmouth').set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('rel="canonical"');
  });
});

describe('Sitemap', () => {
  it('returns valid XML with urlset', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/xml');
    expect(res.text).toContain('<urlset');
    expect(res.text).toContain('<loc>');
  });
});

describe('robots.txt', () => {
  it('returns text/plain with Disallow and Sitemap directives', async () => {
    const res = await request(app).get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Disallow: /api/');
    expect(res.text).toContain('Sitemap:');
  });
});
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Static sitemap.xml file | Dynamic Express route | Standard since server-rendered frameworks became common | Always fresh, no CI/CD step |
| `<priority>` in sitemap | Omit `<priority>` | Google ignores it (confirmed 2023+) | Simplifies generation |
| Separate `twitter:card` meta | Still needed alongside OG | Twitter/X still reads its own tags | Keep both (already in buildOgHtml) |

**Deprecated/outdated:**
- `<priority>` in sitemap: Google officially ignores this field. Do not include it.
- `<changefreq>` in sitemap: Also mostly ignored by Google. Include only if it adds clarity; otherwise omit for simplicity.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (server-side) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/ogRoutes.test.js` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

Note: `app.js` is excluded from coverage thresholds in `vitest.config.js` (`exclude: ['app.js']`). Tests validate behaviour, not coverage metrics, for this phase.

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SEO-01 | `GET /sitemap.xml` returns 200 with `application/xml` and `<urlset>` | integration | Extend `ogRoutes.test.js` or new `sitemapRoutes.test.js` | ❌ Wave 0 |
| SEO-01 | Sitemap contains `/university/` URLs | integration | same file | ❌ Wave 0 |
| SEO-01 | Sitemap contains `/team/` URLs | integration | same file | ❌ Wave 0 |
| SEO-01 | Sitemap contains `/user/` URLs (verified only) | integration | same file | ❌ Wave 0 |
| SEO-01 | Sitemap contains `/university/:slug/articles/:slug` URLs | integration | same file | ❌ Wave 0 |
| SEO-02 | `GET /robots.txt` returns 200 with `text/plain` | integration | same file | ❌ Wave 0 |
| SEO-02 | robots.txt contains `Disallow: /api/` | integration | same file | ❌ Wave 0 |
| SEO-02 | robots.txt contains `Sitemap:` directive | integration | same file | ❌ Wave 0 |
| SEO-02 | `GET /humans.txt` returns 200 (static file) | integration | same file | ❌ Wave 0 |
| SEO-03 | All existing OG routes return `rel="canonical"` | integration | Extend `ogRoutes.test.js` | ✅ file exists |
| SEO-03 | Article OG route returns article-specific title for bots | integration | Extend `ogRoutes.test.js` | ✅ file exists |
| SEO-03 | `/universities` OG description contains a number | integration | Extend `ogRoutes.test.js` | ✅ file exists |

### Sampling Rate
- **Per task commit:** `TEST_DATABASE_URL=... npx vitest run server/tests/app/ogRoutes.test.js`
- **Per wave merge:** `TEST_DATABASE_URL=... npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `server/tests/app/sitemapRoutes.test.js` — covers SEO-01 (sitemap XML structure, URL presence)
- [ ] `server/tests/app/robotsRoutes.test.js` — covers SEO-02 (robots.txt directives)
- [ ] `client/public/humans.txt` — SEO-02 static file (no test needed, verified manually)
- [ ] Extend `server/tests/app/ogRoutes.test.js` — add canonical tag assertions and article OG assertions (SEO-03)

---

## DB Column Availability Summary

Critical for sitemap query planning:

| Entity | Table | Slug/ID column | `updated_at`? | Use for `<lastmod>` |
|--------|-------|----------------|----------------|----------------------|
| Universities | `university` | `url_slug` | NO (only `created_at`) | `created_at` |
| Teams | `team` | `team_id` (integer) | NO (only `created_at`) | `created_at` |
| Users | `"User"` | `username` | NO (only `created_at`) | `created_at` |
| Articles | `universityarticle` | `slug` (+ `university.url_slug` via JOIN) | YES (auto-updated trigger) | `updated_at` |

Teams also need `WHERE is_active = TRUE` to exclude disbanded teams. Users need `WHERE verified = TRUE`.

---

## Open Questions

1. **Whether to consolidate sitemap and robots tests into one file or extend ogRoutes.test.js**
   - What we know: `ogRoutes.test.js` uses `createTestApp()` and supertest — same pattern works for sitemap/robots
   - What's unclear: Whether planner prefers one combined test file or separate files per route type
   - Recommendation: Create `server/tests/app/seoRoutes.test.js` as a single new file covering sitemap + robots; extend `ogRoutes.test.js` for canonical + article OG assertions

2. **Cache header for sitemap**
   - What we know: Context says "no cache or cron" — simplicity preferred
   - What's unclear: Whether a short `Cache-Control: public, max-age=3600` is acceptable for reducing DB load
   - Recommendation: Add `Cache-Control: public, max-age=3600` — this is a response header only, not server-side caching, and reduces unnecessary DB hits from crawlers without introducing complexity

---

## Sources

### Primary (HIGH confidence)
- Sitemaps.org protocol — https://www.sitemaps.org/protocol.html — XML format, `<lastmod>` date format, `<urlset>` namespace
- Google Search Central: Create robots.txt — https://developers.google.com/search/docs/crawling-indexing/robots/create-robots-txt — Disallow rules, Sitemap directive format
- Google: Sitemaps and priority/changefreq — https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap — Confirmation that `<priority>` and `<changefreq>` are ignored
- OpenGraph protocol — https://ogp.me/ — canonical tag usage
- Project codebase: `server/app.js` lines 183–902 — verified directly for all existing patterns

### Secondary (MEDIUM confidence)
- humanstxt.org — https://humanstxt.org/ — humans.txt format convention (community standard, not an RFC)

### Tertiary (LOW confidence)
- None — all findings verified against codebase or official documentation

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies; everything is wiring of existing Express patterns
- Architecture: HIGH — route order issue (Pitfall 1) verified against actual app.js line 706-712 route array
- Pitfalls: HIGH — `updated_at` absence on `university`/`team` tables confirmed by reading schema.sql directly
- DB column mapping: HIGH — read from database/schema.sql, not assumed from memory

**Research date:** 2026-03-16
**Valid until:** 2026-09-16 (stable domain — sitemap protocol and robots.txt format are frozen standards)
