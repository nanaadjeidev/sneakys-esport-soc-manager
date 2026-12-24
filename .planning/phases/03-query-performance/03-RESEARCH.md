# Phase 3: Query Performance - Research

**Researched:** 2026-03-15
**Domain:** PostgreSQL bulk operations, N+1 query elimination, SELECT * replacement
**Confidence:** HIGH

---

## Summary

Phase 3 targets five specific database performance issues: four N+1 query loops and one SELECT * sprawl on hot paths. All five sites have been located precisely in the codebase. The fixes are mechanical and low-risk — each site replaces a JS loop containing await queries with a single SQL statement. No schema migrations are required; all changes are SQL query rewrites within existing route/cron handlers.

The codebase has no existing UNNEST usage. This phase introduces that pattern for the first time, so the planner must include a code example to keep the implementation consistent. The test coverage for the affected routes is low (committee 19%, auth 59%, scrims 87%, public 87%), meaning regression risk is concentrated in committee.js. The cron function in app.js has no tests at all — the planner must account for that.

**Primary recommendation:** Use `UNNEST($1::int[], $2::text[])` (or appropriate type arrays) for all bulk UPDATE and INSERT replacements. Use explicit JOIN in the cron SELECT to pull RSVP user_ids alongside reminder rows in one pass.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| PERF-01 | N+1 fixed in event reminder cron — single JOIN query replaces sequential per-reminder SELECT | app.js lines 232-263; `event_rsvp` and `notification` table schemas confirmed; JOIN pattern documented below |
| PERF-02 | N+1 fixed in trial round scoring — bulk UPDATE via UNNEST replaces per-player loop | committee.js lines 4190-4195 in `POST /:uni_id/trials/:trial_session_id/next-round`; data shape: `{playerId, newRating, roleRatings}[]` |
| PERF-03 | N+1 fixed in trial start notifications — bulk INSERT via UNNEST replaces per-player loop | committee.js lines 3335-3343 in `PUT /:uni_id/trials/:trial_session_id/start`; data shape: `{user_id}[]`, fixed title/body/link_url |
| PERF-04 | N+1 fixed in Discord role mapping sync — bulk UPDATE replaces per-mapping loop | committee.js lines 999-1005 in `PATCH /:uni_id/roles/discord-mappings`; data shape: `{role_id, discord_role_id}[]` |
| PERF-05 | SELECT * replaced with explicit column lists on hot paths | public.js lines 29, 47, 51, 503; auth.js line 93; scrims.js lines 426, 626, 670, 719 |
</phase_requirements>

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| pg (node-postgres) | Already installed | PostgreSQL client — parameterised queries, UNNEST support | Already used throughout codebase |
| node-cron | Already installed | Cron scheduling in app.js | Already used for reminder cron |

### Supporting
None required. All changes are SQL query rewrites; no new dependencies are needed.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| UNNEST for bulk UPDATE | Temporary table + UPDATE JOIN | UNNEST is simpler, inline, no temp table lifecycle; standard for pg bulk ops |
| UNNEST for bulk INSERT | `pg-format` with literal interpolation | UNNEST with parameterised arrays is injection-safe; pg-format requires additional dependency |
| SELECT * → explicit columns | ORM column mapping | ORM is out of scope; explicit SQL columns are the right fix here |

**Installation:** No new packages required.

---

## Architecture Patterns

### Recommended Project Structure
No structural changes. All edits are in-place query rewrites in:
- `server/app.js` — cron function `setupCron()`
- `server/routes/committee.js` — two route handlers
- `server/routes/public.js` — `resolveUni()` helper and two route handlers
- `server/routes/auth.js` — one query
- `server/routes/scrims.js` — four queries

### Pattern 1: UNNEST Bulk UPDATE
**What:** Replace a JS loop of `await db.query(UPDATE ... WHERE id = $N)` with a single UPDATE using UNNEST to expand parallel arrays into rows.
**When to use:** When updating multiple rows with different values per row, all of the same table.
**Example:**
```sql
-- Replace: for (const { playerId, newRating, roleRatings } of updatedRatings) { await db.query('UPDATE TrialSignup SET rating=$1, role_ratings=$2 WHERE signup_id=$3', [...]) }
-- With:
UPDATE TrialSignup AS ts
SET
  rating      = v.new_rating,
  role_ratings = v.role_ratings
FROM UNNEST(
  $1::int[],
  $2::numeric[],
  $3::jsonb[]
) AS v(signup_id, new_rating, role_ratings)
WHERE ts.signup_id = v.signup_id;
```
JS call:
```js
const ids        = updatedRatings.map(r => r.playerId);
const ratings    = updatedRatings.map(r => r.newRating);
const roleRatings = updatedRatings.map(r => JSON.stringify(r.roleRatings));

await req.db.query(
  `UPDATE TrialSignup AS ts
   SET rating = v.new_rating, role_ratings = v.role_ratings
   FROM UNNEST($1::int[], $2::numeric[], $3::jsonb[]) AS v(signup_id, new_rating, role_ratings)
   WHERE ts.signup_id = v.signup_id`,
  [ids, ratings, roleRatings]
);
```

### Pattern 2: UNNEST Bulk INSERT
**What:** Replace a JS loop of `await db.query(INSERT INTO ... VALUES ($1,$2,...))` with a single INSERT using UNNEST to generate the rows.
**When to use:** When inserting multiple rows with one column varying per row and remaining columns fixed.
**Example (PERF-03 — notification insert):**
```js
const userIds = signupsRes.rows.map(r => r.user_id);
const uniIdVal = parseInt(uni_id);

await req.db.query(
  `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
   SELECT v.user_id, $2, 'trial_updates', $3, $4, $5
   FROM UNNEST($1::int[]) AS v(user_id)`,
  [userIds, uniIdVal, notifTitle, notifBody, trialUrl]
);
```

### Pattern 3: UNNEST Bulk UPDATE (nullable foreign key)
**What:** Discord role mapping — update `discord_role_id` (nullable) per role_id, scoped to uni_id.
**Example (PERF-04):**
```js
const roleIds       = mappings.filter(m => m.role_id).map(m => m.role_id);
const discordRoleIds = mappings.filter(m => m.role_id).map(m => m.discord_role_id || null);

await req.db.query(
  `UPDATE committeerole AS cr
   SET discord_role_id = v.discord_role_id
   FROM UNNEST($1::int[], $2::text[]) AS v(role_id, discord_role_id)
   WHERE cr.role_id = v.role_id AND cr.uni_id = $3`,
  [roleIds, discordRoleIds, uni_id]
);
```

### Pattern 4: JOIN-Based Cron Query (PERF-01)
**What:** Replace the outer loop (one SELECT per reminder to get RSVP user_ids) with a single JOIN that returns one row per (reminder, user) pair. Then group notification inserts into a single bulk INSERT.
**Current behaviour:**
- Query A: `SELECT ... FROM event_reminder` — returns N reminders
- Loop over N reminders:
  - Query B (per reminder): `SELECT user_id FROM event_rsvp WHERE event_id = $1`
  - Loop over M users: `INSERT INTO notification ...` (one per user per reminder)
  - `UPDATE event_reminder SET sent = TRUE WHERE reminder_id = $1`

**Replacement approach:**
```sql
-- Single query — returns one row per (reminder × rsvp user)
SELECT er.reminder_id, er.event_id, er.uni_id, er.offset_label,
       ue.title AS event_title, ue.event_date, ue.location,
       ev.user_id
FROM event_reminder er
JOIN universityevent ue ON ue.event_id = er.event_id
JOIN event_rsvp ev ON ev.event_id = er.event_id
WHERE er.sent = FALSE AND er.remind_at <= NOW()
LIMIT 500
```
Then group rows by reminder_id in JS to dispatch emails/push (which are per-user fire-and-forget), and bulk-INSERT all notifications + bulk-UPDATE reminders in two UNNEST statements.

**Important constraint:** `sendEmailIfPreferred` and `sendPushToUser` are fire-and-forget async helpers — they do not need to be awaited in a loop. Only the `INSERT INTO notification` and `UPDATE event_reminder SET sent=TRUE` are DB writes that need bulk treatment. The email/push calls can be left as a JS `.forEach()` because they are not DB round-trips in the critical path.

### Pattern 5: SELECT * → Explicit Columns
**What:** Replace `SELECT *` with the exact columns the handler actually uses, reducing data transfer and making column dependencies explicit.
**When to use:** Whenever a SELECT * feeds a response or variable that only uses a subset of columns.

**Anti-Patterns to Avoid**
- **Awaiting push/email in the UNNEST replacement loop:** `sendPushToUser` and `sendEmailIfPreferred` are fire-and-forget; do not convert them to UNNEST. Only DB writes need bulk treatment.
- **Using `pg-format` string interpolation for array values:** Always use UNNEST with parameterised arrays, never build SQL strings with user-controlled data.
- **Replacing SELECT * with column lists that miss columns referenced later in the same handler:** Audit every field access after the query before reducing columns.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Bulk row update with different values per row | Custom batch loop with many round-trips | `UPDATE ... FROM UNNEST(...)` | Single DB round-trip; PostgreSQL handles the join internally |
| Bulk row insert | Loop of individual INSERTs | `INSERT ... SELECT ... FROM UNNEST(...)` | Single round-trip; transactionally atomic |
| Grouping reminder rows by reminder_id | External library | JS `Map` after single JOIN query | Trivial with a Map; no dependency needed |

**Key insight:** PostgreSQL's UNNEST can take multiple arrays as arguments and produce a virtual table, enabling single-statement bulk DML. This is the idiomatic pg pattern for bulk writes — no ORM, no temp tables, no external libraries.

---

## Common Pitfalls

### Pitfall 1: Type Mismatch in UNNEST Arrays
**What goes wrong:** PostgreSQL rejects the query with "could not determine data type of parameter $N" or a cast error.
**Why it happens:** `pg` sends JavaScript arrays as untyped parameters by default. UNNEST requires explicit type casts.
**How to avoid:** Always suffix UNNEST array parameters with explicit casts: `$1::int[]`, `$2::numeric[]`, `$3::jsonb[]`, `$4::text[]`.
**Warning signs:** Vitest test fails with `42P18 indeterminate datatype` error.

### Pitfall 2: Empty Array Handling
**What goes wrong:** `UNNEST($1::int[])` with an empty array produces zero rows — the UPDATE or INSERT silently does nothing, which may be correct, but must be guarded if the caller expects at least one row.
**Why it happens:** No rows to iterate.
**How to avoid:** Add an early return guard before the UNNEST query: `if (array.length === 0) return;` (already present for similar patterns in the codebase, e.g. `if (due.rows.length === 0) return;` in the cron).
**Warning signs:** Silent success response with zero DB changes in a test that seeded data.

### Pitfall 3: Missing uni_id Scope in PERF-04 UPDATE
**What goes wrong:** The `committeerole` table has a `uni_id` column that scopes roles to a university. If the UNNEST UPDATE omits the `uni_id = $3` WHERE condition, a malicious request could update roles belonging to a different university.
**Why it happens:** The existing loop has `AND uni_id = $3` but it is easy to forget when rewriting as a bulk UPDATE.
**How to avoid:** Verify the rewritten query includes `AND cr.uni_id = $3` in the WHERE clause.
**Warning signs:** Security review catches missing scope; or a test with two different unis shows cross-contamination.

### Pitfall 4: SELECT * Column Audit Incomplete
**What goes wrong:** Replacing `SELECT *` with an explicit list that omits a column the handler references further down the file causes a runtime `undefined` access.
**Why it happens:** The handler may access `uni.discord_guild_id`, `uni.url_slug`, `uni.discord_announcement_channel_ids` etc. from the resolved `uni` object — all must be in the explicit list.
**How to avoid:** Grep all property accesses on the result variable within the same handler before writing the explicit column list.
**Warning signs:** Tests pass but production returns incorrect data; or property is `undefined` in a downstream branch.

### Pitfall 5: PERF-01 LIMIT Semantics Change
**What goes wrong:** The original cron uses `LIMIT 100` on reminders. After joining with `event_rsvp`, the LIMIT applies to reminder×user pairs, not reminders. A single reminder with 200 RSVPs would fill the entire limit.
**Why it happens:** JOIN multiplies rows before LIMIT is applied.
**How to avoid:** Either limit on a subquery of reminders first, then JOIN, or use a CTE:
```sql
WITH due AS (
  SELECT er.*, ue.title AS event_title, ue.event_date, ue.location
  FROM event_reminder er
  JOIN universityevent ue ON ue.event_id = er.event_id
  WHERE er.sent = FALSE AND er.remind_at <= NOW()
  LIMIT 100
)
SELECT d.*, ev.user_id
FROM due d
JOIN event_rsvp ev ON ev.event_id = d.event_id
```
**Warning signs:** A test with many RSVP users per event causes fewer reminders to be processed per cron tick than expected.

---

## Code Examples

Verified patterns from codebase analysis:

### PERF-01: Event Reminder Cron — Current N+1 (app.js lines 221-268)
```js
// BEFORE: O(N reminders × M users) DB round-trips
for (const r of due.rows) {
  const rsvps = await pool.query(
    `SELECT user_id FROM event_rsvp WHERE event_id = $1`,
    [r.event_id]
  );
  for (const { user_id } of rsvps.rows) {
    await pool.query(`INSERT INTO notification ...`, [...]);
    // sendEmail / sendPush are fire-and-forget, not DB calls
  }
  await pool.query(`UPDATE event_reminder SET sent = TRUE ... WHERE reminder_id = $1`, [r.reminder_id]);
}
```
```js
// AFTER: 1 SELECT + 1 INSERT + 1 UPDATE = 3 round-trips total per cron tick
const joined = await pool.query(
  `WITH due AS (
     SELECT er.reminder_id, er.event_id, er.uni_id, er.offset_label,
            ue.title AS event_title, ue.event_date, ue.location
     FROM event_reminder er
     JOIN universityevent ue ON ue.event_id = er.event_id
     WHERE er.sent = FALSE AND er.remind_at <= NOW()
     LIMIT 100
   )
   SELECT d.*, ev.user_id
   FROM due d
   JOIN event_rsvp ev ON ev.event_id = d.event_id`
);
if (joined.rows.length === 0) return;

// Group by reminder_id
const byReminder = new Map();
for (const row of joined.rows) {
  if (!byReminder.has(row.reminder_id)) byReminder.set(row.reminder_id, { ...row, userIds: [] });
  byReminder.get(row.reminder_id).userIds.push(row.user_id);
}

// Bulk INSERT all notifications
const notifRows = joined.rows;  // one row per (reminder, user)
await pool.query(
  `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
   SELECT v.user_id, v.uni_id, 'event_reminder', v.title, v.body, '/dashboard'
   FROM UNNEST($1::int[], $2::int[], $3::text[], $4::text[])
     AS v(user_id, uni_id, title, body)`,
  [
    notifRows.map(r => r.user_id),
    notifRows.map(r => r.uni_id),
    notifRows.map(r => `Reminder: ${r.event_title}`),
    notifRows.map(r => `${r.offset_label || 'Upcoming'}: ${r.event_title}`),
  ]
);

// Fire-and-forget email/push per user (not DB round-trips — leave as forEach)
for (const [, r] of byReminder) {
  for (const user_id of r.userIds) {
    sendEmailIfPreferred(pool, user_id, 'event_reminder', () => buildEventReminderEmail({...}));
    sendPushToUser(pool, user_id, {...}, 'event_reminder');
  }
}

// Bulk UPDATE reminders as sent
const reminderIds = [...byReminder.keys()];
await pool.query(
  `UPDATE event_reminder SET sent = TRUE, sent_at = NOW()
   WHERE reminder_id = ANY($1::int[])`,
  [reminderIds]
);
```

### PERF-02: Trial Round Scoring — Current N+1 (committee.js lines 4190-4195)
**Route:** `POST /api/committee/:uni_id/trials/:trial_session_id/next-round`
```js
// BEFORE: one UPDATE per player
for (const { playerId, newRating, roleRatings } of updatedRatings) {
  await req.db.query(
    'UPDATE TrialSignup SET rating = $1, role_ratings = $2 WHERE signup_id = $3',
    [newRating, JSON.stringify(roleRatings), playerId]
  );
}
```
```js
// AFTER: single UNNEST UPDATE
if (updatedRatings.length > 0) {
  await req.db.query(
    `UPDATE TrialSignup AS ts
     SET rating = v.new_rating, role_ratings = v.role_ratings
     FROM UNNEST($1::int[], $2::numeric[], $3::jsonb[]) AS v(signup_id, new_rating, role_ratings)
     WHERE ts.signup_id = v.signup_id`,
    [
      updatedRatings.map(r => r.playerId),
      updatedRatings.map(r => r.newRating),
      updatedRatings.map(r => JSON.stringify(r.roleRatings)),
    ]
  );
}
```

### PERF-03: Trial Start Notifications — Current N+1 (committee.js lines 3335-3343)
**Route:** `PUT /api/committee/:uni_id/trials/:trial_session_id/start`
```js
// BEFORE: one INSERT per player
for (const { user_id } of signupsRes.rows) {
  await req.db.query(
    `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
     VALUES ($1, $2, 'trial_updates', $3, $4, $5)`,
    [user_id, parseInt(uni_id), notifTitle, notifBody, trialUrl]
  );
  // sendPushToUser and sendDiscordDMToUser are fire-and-forget — leave as-is
}
```
```js
// AFTER: single UNNEST INSERT
const userIds = signupsRes.rows.map(r => r.user_id);
if (userIds.length > 0) {
  await req.db.query(
    `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
     SELECT v.user_id, $2, 'trial_updates', $3, $4, $5
     FROM UNNEST($1::int[]) AS v(user_id)`,
    [userIds, parseInt(uni_id), notifTitle, notifBody, trialUrl]
  );
}
// sendPushToUser / sendDiscordDMToUser loop stays — they are not DB round-trips
for (const { user_id } of signupsRes.rows) {
  sendPushToUser(req.db, user_id, {...}, 'trial_updates');
  sendDiscordDMToUser(req.db, botClient, user_id, {...}, 'trial_updates');
}
```

### PERF-04: Discord Role Mappings — Current N+1 (committee.js lines 999-1005)
**Route:** `PATCH /api/committee/:uni_id/roles/discord-mappings`
```js
// BEFORE: one UPDATE per mapping
for (const { role_id, discord_role_id } of mappings) {
  if (!role_id) continue;
  await req.db.query(
    `UPDATE committeerole SET discord_role_id = $1 WHERE role_id = $2 AND uni_id = $3`,
    [discord_role_id || null, role_id, uni_id]
  );
}
```
```js
// AFTER: single UNNEST UPDATE
const validMappings = mappings.filter(m => m.role_id);
if (validMappings.length > 0) {
  await req.db.query(
    `UPDATE committeerole AS cr
     SET discord_role_id = v.discord_role_id
     FROM UNNEST($1::int[], $2::text[]) AS v(role_id, discord_role_id)
     WHERE cr.role_id = v.role_id AND cr.uni_id = $3`,
    [
      validMappings.map(m => m.role_id),
      validMappings.map(m => m.discord_role_id || null),
      uni_id,
    ]
  );
}
```

### PERF-05: SELECT * Replacements — Column Audit

**public.js `resolveUni()` (line 29) — `university` table columns used:**
The `uni` object returned by `resolveUni()` is accessed in multiple handlers. Audit of all `.uni.*` property accesses across public.js:
- `uni.uni_id`, `uni.uni_name`, `uni.society_name`, `uni.email_domain`, `uni.logo_url`, `uni.url_slug`, `uni.is_premium`
- `uni.discord_guild_id`, `uni.discord_announcement_channel_ids` (announcements handler)
- `uni.discord_default_category_id`, `uni.discord_staging_voice_id`, `uni.discord_announcements_channel_id`, `uni.discord_verified_role_id` (discord handlers)
- `uni.open_enrollment` (if checked downstream)

`resolveUni()` feeds all public.js route handlers. Safe explicit list:
```sql
SELECT uni_id, uni_name, society_name, email_domain, logo_url, url_slug,
       is_premium, discord_guild_id, discord_announcement_channel_ids,
       discord_default_category_id, discord_staging_voice_id,
       discord_announcements_channel_id, discord_verified_role_id,
       open_enrollment
FROM university
WHERE url_slug = $1 OR uni_id::text = $1
LIMIT 1
```

**public.js `universitypageconfig` (line 47) — all columns returned to client as `config`:**
The entire row is returned as `config: configRes.rows[0]`. All columns must be kept. Explicit list:
```sql
SELECT uni_id, hero_title, hero_subtitle, hero_image_url, about_text,
       accent_color, bg_color, card_color, text_color, discord_widget_url,
       left_sidebar_width, right_sidebar_width, social_links, teams_visibility,
       updated_at
FROM universitypageconfig WHERE uni_id = $1
```

**public.js `universitypagesection` (lines 51 and 503) — all columns returned to client as `sections`:**
All section columns are returned as an array. Explicit list:
```sql
SELECT section_id, uni_id, section_type, position, is_visible, config, created_at
FROM universitypagesection
WHERE uni_id = $1 AND is_visible = TRUE
  AND (config->>'audience' IS NULL OR config->>'audience' = 'external')
ORDER BY position ASC
```

**auth.js line 93 — `"User"` table, only checking existence:**
The result feeds `existingUserResult.rows[0]` to determine if user exists, then immediately the full `RETURNING *` UPDATE is done. The SELECT * here only checks `.length > 0`. Minimal replacement:
```sql
SELECT user_id FROM "User" WHERE discord_id = $1
```
(The subsequent UPDATE already uses `RETURNING *`, which is fine since it is needed to populate the session.)

**scrims.js line 426 — `scrim_request`, columns used:**
After `SELECT *`, the handler accesses: `request.team_id`, `request.game_id`, `request.uni_id` (implicitly via response).
```sql
SELECT request_id, team_id, game_id, uni_id, match_type, message,
       scheduled_at, status, created_by, created_at
FROM scrim_request WHERE request_id = $1 AND status = 'open'
```

**scrims.js lines 626, 670, 719 — `scrim_match`, columns used:**
Line 626 handler accesses: `match.challenged_team_id`.
Line 670 handler accesses: `match.challenger_team_id`, `match.challenged_team_id`.
Line 719 handler accesses: `match.challenger_team_id`, `match.challenged_team_id`.
All three are the same table. Safe explicit list for all three:
```sql
SELECT match_id, challenger_team_id, challenged_team_id, game_id,
       match_type, scheduled_at, status, notes, request_id,
       created_by, created_at
FROM scrim_match WHERE match_id = $1 AND status = '...'
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Loop of individual INSERTs | `INSERT ... SELECT ... FROM UNNEST(...)` | PostgreSQL 8.4+ | Single round-trip, transactionally atomic |
| Loop of individual UPDATEs | `UPDATE ... FROM UNNEST(...)` | PostgreSQL 9.1+ | Single round-trip |
| `SELECT *` | Explicit column lists | Best practice always | Reduces data transfer, documents dependencies |

**Deprecated/outdated:**
- Sequential `await pool.query(...)` inside JS for-loops: causes O(N) database round-trips. Replaced by single bulk SQL statement.

---

## Open Questions

1. **Cron test coverage**
   - What we know: The cron in `app.js` `setupCron()` has zero test coverage — the function is only called when the app starts, and the test suite does not trigger cron ticks.
   - What's unclear: Whether a unit test for the cron logic is in scope for this phase, or whether manual verification is sufficient.
   - Recommendation: Add a focused unit test for the cron query shape (at minimum verify the SQL parses and returns correct rows with seeded test data). This is a low-effort addition that gives regression protection for PERF-01.

2. **`resolveUni()` column list completeness**
   - What we know: `resolveUni()` is called by every handler in public.js and the `uni` object is used in different ways by different handlers.
   - What's unclear: Whether any handler added after the initial audit accesses a university column not listed above.
   - Recommendation: Before committing the PERF-05 change, grep for `uni\.` across all handlers in public.js and compare against the explicit column list.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (already installed) |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose server/tests/app/committeeRoutes.test.js server/tests/app/publicRoutes.test.js server/tests/app/authRoutes.test.js server/tests/app/scrimsRoutes.test.js` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PERF-01 | Cron processes due reminders in bulk | unit | `npx vitest run server/tests/app/committeeRoutes.test.js` (no cron test — see Wave 0) | Wave 0 gap |
| PERF-02 | next-round endpoint correctly updates all player ratings | integration | Covered by `scrimsRoutes.test.js` and committee tests implicitly — no direct next-round test | Wave 0 gap |
| PERF-03 | trial start notifications inserted for all signed-up players | integration | `npx vitest run server/tests/app/committeeRoutes.test.js` — committee tests cover start broadly but not notification count | MEDIUM coverage |
| PERF-04 | discord-mappings PATCH updates all roles in one call | integration | `npx vitest run server/tests/app/committeeRoutes.test.js` — no direct discord-mappings test | Wave 0 gap |
| PERF-05 | all SELECT * routes return correct data with explicit columns | smoke | `npx vitest run server/tests/app/publicRoutes.test.js server/tests/app/authRoutes.test.js server/tests/app/scrimsRoutes.test.js` | EXISTING tests cover response shape |

### Sampling Rate
- **Per task commit:** Run the quick command above (4 test files, approximately 127 tests)
- **Per wave merge:** Full suite: `TEST_DATABASE_URL=... npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `server/tests/app/cronReminders.test.js` — covers PERF-01 (verify bulk query returns correct reminder×user rows with seeded event_rsvp data)
- [ ] PERF-02 and PERF-04 have no existing endpoint tests — their behavior is implicitly validated by the existing full suite remaining green after the rewrite. Consider adding targeted tests in a post-phase pass rather than Wave 0 (they are in committee.js which is 19% covered overall).

*(SELECT * replacements in PERF-05 are fully covered by existing tests — those tests assert response shape, which will catch any column omission.)*

---

## Sources

### Primary (HIGH confidence)
- Direct codebase inspection — `server/app.js` lines 219-268 (cron), `server/routes/committee.js` lines 994-1011, 3305-3390, 4051-4300, `server/routes/public.js` lines 27-73, `server/routes/auth.js` lines 92-95, `server/routes/scrims.js` lines 420-760
- `database/schema.sql` and `database/migrations/` — confirmed all table schemas (university, User, event_rsvp, notification, scrim_request, scrim_match, universitypageconfig, universitypagesection)
- PostgreSQL documentation — UNNEST with multiple array arguments supported since PostgreSQL 8.4; UPDATE...FROM syntax since 7.1

### Secondary (MEDIUM confidence)
- Test file inspection — coverage levels confirmed by reading `server/tests/app/*.test.js` directly; the 19%/59%/87%/87% figures from MEMORY.md are consistent with test count analysis

### Tertiary (LOW confidence)
- None

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies; all changes are SQL rewrites in existing pg query calls
- Architecture: HIGH — N+1 locations verified by direct codebase read; UNNEST pattern is standard PostgreSQL
- Pitfalls: HIGH — type casting and empty-array guards verified against actual data shapes in codebase

**Research date:** 2026-03-15
**Valid until:** 2026-06-15 (stable domain; no fast-moving dependencies)
