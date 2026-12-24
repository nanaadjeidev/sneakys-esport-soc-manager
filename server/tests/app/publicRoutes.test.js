import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

// Prevent real email sending in fire-and-forget paths
vi.mock('../../utils/email.js', () => ({
  sendEmailIfPreferred: vi.fn(),
  buildEventRsvpEmail: vi.fn(() => ({ subject: 'test', html: '<p>test</p>' })),
}));

// Bypass rate limiters so all test requests pass through
vi.mock('express-rate-limit', () => ({
  default: () => (req, res, next) => next(),
  rateLimit: () => (req, res, next) => next(),
}));

let ctx, userId, uniId, eventId;

const slug = 'university-of-portsmouth';

beforeAll(async () => {
  ctx = await createTestApp();

  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']
  );
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  // Create a test event for RSVP tests
  const ev = await ctx.pool.query(
    `INSERT INTO universityevent (uni_id, title, event_date, is_visible)
     VALUES ($1, 'Test RSVP Event', NOW() + INTERVAL '7 days', TRUE)
     RETURNING event_id`,
    [uniId]
  );
  eventId = ev.rows[0].event_id;
});

afterAll(async () => {
  await ctx.pool.query("DELETE FROM event_rsvp WHERE event_id = $1", [eventId]);
  await ctx.pool.query("DELETE FROM universityevent WHERE title = 'Test RSVP Event'");
  await ctx.pool.end();
});

describe('GET /api/university/:slug', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni');
    expect(res.status).toBe(404);
  });

  it('returns university profile', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}`);
    expect(res.status).toBe(200);
    expect(res.body.uni_id).toBeDefined();
  });
});

describe('GET /api/university/:slug/teams', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/teams');
    expect(res.status).toBe(404);
  });

  it('returns university teams', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/teams`);
    expect(res.status).toBe(200);
    expect(res.body.teams).toBeDefined();
  });
});

describe('GET /api/university/:slug/events', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/events');
    expect(res.status).toBe(404);
  });

  it('returns events list', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/events`);
    expect(res.status).toBe(200);
    expect(res.body.events).toBeDefined();
  });
});

describe('GET /api/university/:slug/events/:event_id/rsvp', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/events/${eventId}/rsvp`);
    expect(res.status).toBe(401);
  });

  it('returns null status when authenticated with no RSVP', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/university/${slug}/events/${eventId}/rsvp`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBeNull();
    await authed.pool.end();
  });
});

describe('POST /api/university/:slug/events/:event_id/rsvp', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/university/${slug}/events/${eventId}/rsvp`)
      .send({ status: 'going' });
    expect(res.status).toBe(401);
  });

  it('returns 400 for invalid status', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/events/${eventId}/rsvp`)
      .send({ status: 'maybe' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 404 for event not belonging to this university', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/events/99999/rsvp`)
      .send({ status: 'going' });
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('saves RSVP successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/events/${eventId}/rsvp`)
      .send({ status: 'going' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('going');
    await authed.pool.end();
  });

  it('updates RSVP on re-submit (tentative)', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/events/${eventId}/rsvp`)
      .send({ status: 'tentative' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('tentative');
    await authed.pool.end();
  });
});

describe('DELETE /api/university/:slug/events/:event_id/rsvp', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).delete(`/api/university/${slug}/events/${eventId}/rsvp`);
    expect(res.status).toBe(401);
  });

  it('removes RSVP successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).delete(`/api/university/${slug}/events/${eventId}/rsvp`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('GET /api/university/:slug/achievements', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/achievements');
    expect(res.status).toBe(404);
  });

  it('returns achievements list', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/achievements`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.achievements)).toBe(true);
  });
});

describe('GET /api/university/:slug/articles', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/articles');
    expect(res.status).toBe(404);
  });

  it('returns articles list', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/articles`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.articles)).toBe(true);
  });
});

describe('GET /api/university/:slug/articles/:article_slug', () => {
  it('returns 404 for a non-existent article', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/articles/no-such-article`);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/university/:slug/committee', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/committee');
    expect(res.status).toBe(404);
  });

  it('returns committee list', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/committee`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.committee)).toBe(true);
  });
});

describe('GET /api/university/:slug/members', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/members');
    expect(res.status).toBe(404);
  });

  it('returns members list', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/members`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.members)).toBe(true);
  });
});

describe('GET /api/university/:slug/internal-sections', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/internal-sections`);
    expect(res.status).toBe(401);
  });

  it('returns 403 when user is not a member of this university', async () => {
    // player3 has no uni_id set (unverified)
    const player3 = await ctx.pool.query(
      'SELECT user_id FROM "User" WHERE username = $1', ['player3']
    );
    const p3Id = player3.rows[0]?.user_id;
    await ctx.pool.query('UPDATE "User" SET uni_id = NULL WHERE user_id = $1', [p3Id]);

    const authed = await createTestApp({ testSessionUserId: p3Id });
    const res = await request(authed.app).get(`/api/university/${slug}/internal-sections`);
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('returns sections for a verified uni member', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/university/${slug}/internal-sections`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.sections)).toBe(true);
    await authed.pool.end();
  });
});

describe('GET /api/university/:slug/announcements', () => {
  it('returns empty channels when no Discord bot', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/announcements`);
    expect(res.status).toBe(200);
    expect(res.body.channels).toBeDefined();
  });
});

describe('POST /api/university/:slug/report', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/university/${slug}/report`)
      .send({ reason: 'spam' });
    expect(res.status).toBe(401);
  });

  it('returns 400 for an invalid reason', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/report`)
      .send({ reason: 'not-valid' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('submits report successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/report`)
      .send({ reason: 'spam', description: 'Test report' });
    // 200 success or 409 if already reported from a previous test run
    expect([200, 409]).toContain(res.status);
    await authed.pool.end();
  });
});

describe('POST /api/university/:slug/report-player', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/university/${slug}/report-player`)
      .send({ subject: 'Test', description: 'Test description' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when subject is missing', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/report-player`)
      .send({ description: 'Test description' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 400 for invalid category', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/report-player`)
      .send({ subject: 'Test', description: 'Test description', category: 'invalid_cat' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('submits welfare report successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/university/${slug}/report-player`)
      .send({
        subject: 'Test welfare concern',
        description: 'This is a test welfare report with sufficient detail.',
        category: 'mental_health',
        urgency: 'low',
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.ticket_ref).toMatch(/^WLF-/);
    await authed.pool.end();
  });
});
