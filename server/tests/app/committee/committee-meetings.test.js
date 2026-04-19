import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createCommitteeRole, assignCommitteeRole, createTestUser } from '../../helpers/factories.js';

let ctx, userId, uniId, presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']
  );
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;

  // Ensure sneaky has president role (which usually has manage_meetings)
  const presidentRole = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE', [uniId]
  );
  presidentRoleId = presidentRole.rows[0]?.role_id;
  if (presidentRoleId) {
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING', [userId, presidentRoleId]);
  } else {
    presidentRoleId = await createCommitteeRole(ctx.pool, uniId, { is_president: true, name: 'President' });
    await assignCommitteeRole(ctx.pool, userId, presidentRoleId);
  }

  // Ensure we have manage_meetings permission
  await ctx.pool.query(
    'INSERT INTO RolePermission (role_id, permission_type) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [presidentRoleId, 'manage_meetings']
  );
});

afterAll(async () => {
  if (ctx && ctx.pool) {
    await ctx.pool.end();
  }
});

describe('committee-meetings', () => {
  describe('auth boundaries', () => {
    const protectedRoutes = [
      ['get', `/api/committee/UNI_ID/meetings`],
      ['get', `/api/committee/UNI_ID/meetings/1`],
      ['post', `/api/committee/UNI_ID/meetings`, [400, 401]],
      ['put', `/api/committee/UNI_ID/meetings/1`],
      ['delete', `/api/committee/UNI_ID/meetings/1`],
      ['post', `/api/committee/UNI_ID/meetings/1/start`],
      ['post', `/api/committee/UNI_ID/meetings/1/end`],
      ['put', `/api/committee/UNI_ID/meetings/1/invitees/1`, [400, 401]],
      ['post', `/api/committee/UNI_ID/meetings/1/reminders`, [400, 401]],
      ['post', `/api/committee/UNI_ID/meetings/1/post-notes`],
      ['put', `/api/committee/UNI_ID/meeting-series/1`],
      ['get', `/api/committee/UNI_ID/meetings/1/calendar.ics`],
    ];

    it.each(protectedRoutes)('%s %s → 401 unauthenticated', async (method, route, expected = 401) => {
      const res = await request(ctx.app)[method](route.replace('UNI_ID', uniId));
      expect([expected].flat()).toContain(res.status);
    });
  });

  describe('Meeting Lifecycle', () => {
    let meetingId;
    let seriesId;

    it('POST /meetings - creates a meeting', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/meetings`)
        .send({
          title: 'Weekly Strategy',
          scheduled_at: new Date(Date.now() + 86400000).toISOString(),
          recurrence: 'weekly',
          invitee_user_ids: [userId],
          reminders: [{ hours_before: 1, label: '1 hour before' }]
        });
      
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.meetings).toBeDefined();
      meetingId = res.body.meetings[0].meeting_id;
      seriesId = res.body.series_id;
      await authed.pool.end();
    });

    it('GET /meetings - returns list', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/meetings`);
      expect(res.status).toBe(200);
      expect(res.body.meetings).toBeDefined();
      await authed.pool.end();
    });

    it('GET /meetings/:id - returns detail', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/meetings/${meetingId}`);
      expect(res.status).toBe(200);
      expect(res.body.meeting).toBeDefined();
      expect(res.body.invitees).toBeDefined();
      await authed.pool.end();
    });

    it('PUT /meetings/:id - updates meeting', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/meetings/${meetingId}`)
        .send({ title: 'Updated Strategy', notes: 'New notes' });
      expect(res.status).toBe(200);
      expect(res.body.meeting.title).toBe('Updated Strategy');
      await authed.pool.end();
    });

    it('POST /meetings/:id/reminders - adds more reminders', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/meetings/${meetingId}/reminders`)
        .send({ reminders: [{ hours_before: 2, label: '2 hours before' }] });
      expect(res.status).toBe(201);
      await authed.pool.end();
    });

    it('PUT /meetings/:id/invitees/:user_id - sets attendance', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/meetings/${meetingId}/invitees/${userId}`)
        .send({ attendance: 'present' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('POST /meetings/:id/start - starts meeting', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).post(`/api/committee/${uniId}/meetings/${meetingId}/start`);
      expect(res.status).toBe(200);
      expect(res.body.meeting.status).toBe('in_progress');
      await authed.pool.end();
    });

    it('POST /meetings/:id/end - ends meeting', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).post(`/api/committee/${uniId}/meetings/${meetingId}/end`);
      expect(res.status).toBe(200);
      expect(res.body.meeting.status).toBe('completed');
      await authed.pool.end();
    });

    it('POST /meetings/:id/post-notes - tries to post to Discord', async () => {
      // This might fail if no channel or bot, but we test the route exists
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).post(`/api/committee/${uniId}/meetings/${meetingId}/post-notes`);
      // It likely returns 400 or 503 depending on config, but that's fine for coverage
      expect([200, 400, 503]).toContain(res.status);
      await authed.pool.end();
    });

    it('GET /meetings/:id/calendar.ics - downloads ICS', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/meetings/${meetingId}/calendar.ics`);
      expect(res.status).toBe(200);
      expect(res.header['content-type']).toContain('text/calendar');
      await authed.pool.end();
    });

    it('PUT /meeting-series/:id - updates series', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/meeting-series/${seriesId}`)
        .send({ title: 'New Series Title' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('DELETE /meetings/:id - deletes meeting', async () => {
      // Create a fresh meeting to delete (since we can't delete completed ones easily depending on code)
      const authed = await createTestApp({ testSessionUserId: userId });
      const setupRes = await request(authed.app)
        .post(`/api/committee/${uniId}/meetings`)
        .send({ title: 'To Delete', scheduled_at: new Date().toISOString() });
      const toDeleteId = setupRes.body.meetings[0].meeting_id;

      const res = await request(authed.app).delete(`/api/committee/${uniId}/meetings/${toDeleteId}`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
