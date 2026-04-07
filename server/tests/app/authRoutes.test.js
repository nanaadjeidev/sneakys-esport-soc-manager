import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

// Mock email sending to avoid real outbound emails in tests
vi.mock('../../utils/email.js', () => ({
  generateVerificationCode: vi.fn(() => 'TEST12'),
  sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
}));

let ctx, userId, unverifiedUserId, openUniId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;

  const unverified = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['player3']);
  unverifiedUserId = unverified.rows[0]?.user_id;
  if (unverifiedUserId) {
    await ctx.pool.query(
      'UPDATE "User" SET uni_id = NULL, verified = FALSE, university_email = NULL WHERE user_id = $1',
      [unverifiedUserId]
    );
  }

  const openUni = await ctx.pool.query(`
    INSERT INTO University (uni_name, email_domain, email_domains, url_slug, open_enrollment)
    VALUES ('Open Test Uni', 'opentest.ac.uk', ARRAY['opentest.ac.uk'], 'open-test-uni-auth', TRUE)
    ON CONFLICT (url_slug) DO UPDATE SET open_enrollment = TRUE
    RETURNING uni_id
  `);
  openUniId = openUni.rows[0]?.uni_id;

  await ctx.pool.query(
    `INSERT INTO University (uni_name, email_domain, email_domains, url_slug, open_enrollment)
     VALUES ('Oxford Test Uni', 'ox.ac.uk', ARRAY['ox.ac.uk', 'eng.ox.ac.uk'], 'oxford-test-uni-auth', FALSE)
     ON CONFLICT (url_slug) DO UPDATE
       SET email_domain = EXCLUDED.email_domain,
           email_domains = EXCLUDED.email_domains,
           open_enrollment = EXCLUDED.open_enrollment`
  );
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.query("DELETE FROM University WHERE url_slug = 'open-test-uni-auth'");
  await ctx.pool.query("DELETE FROM University WHERE url_slug = 'oxford-test-uni-auth'");
  await ctx.pool.end();
});

describe('GET /api/auth/discord', () => {
  it('redirects to Discord OAuth URL', async () => {
    const res = await request(ctx.app).get('/api/auth/discord');
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('discord.com');
  });
});

describe('GET /api/auth/callback', () => {
  it('returns 400 when no code is provided', async () => {
    const res = await request(ctx.app).get('/api/auth/callback');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/code/i);
  });
});

describe('GET /api/auth/user', () => {
  it('rejects when unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/auth/user');
    expect(res.status).toBe(401);
  });

  it('returns user info when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/auth/user');
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    await authed.pool.end();
  });
});

describe('POST /api/auth/logout', () => {
  it('succeeds', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('GET /api/auth/discord-guilds', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/auth/discord-guilds');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/refresh-discord-profile', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).post('/api/auth/refresh-discord-profile');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/send-verification-code', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/send-verification-code')
      .send({ universityEmail: 'test@myport.ac.uk' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when universityEmail is missing', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/send-verification-code')
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/universityEmail/i);
    await authed.pool.end();
  });

  it('returns 400 when university email format is invalid', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/send-verification-code')
      .send({ universityEmail: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid/i);
    await authed.pool.end();
  });

  it('returns 400 when personal email format is invalid', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/send-verification-code')
      .send({ universityEmail: 'test@myport.ac.uk', personalEmail: 'bad-email' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid/i);
    await authed.pool.end();
  });

  it('returns 404 when domain does not match any university', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/send-verification-code')
      .send({ universityEmail: 'test@notregistered.edu' });
    expect(res.status).toBe(404);
    expect(res.body.errorType).toBe('UNIVERSITY_NOT_FOUND');
    await authed.pool.end();
  });

  it('sends code and returns 200 for a valid domain', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/send-verification-code')
      .send({ universityEmail: 'newstudent@myport.ac.uk' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.university).toBeDefined();
    await authed.pool.end();
  });

  it('matches a university when the registered domain is only a suffix of the email domain', async () => {
    await ctx.pool.query(
      `UPDATE "User"
       SET email_verification_code = NULL,
           email_verification_code_expires_at = NULL,
           pending_university_email = NULL,
           pending_personal_email = NULL
       WHERE user_id = $1`,
      [unverifiedUserId]
    );
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/send-verification-code')
      .send({ universityEmail: 'newstudent@exeter.ox.ac.uk' });
    expect(res.status).toBe(200);
    expect(res.body.university).toBe('Oxford Test Uni');
    await authed.pool.end();
  });
});

describe('POST /api/auth/verify-code', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/verify-code')
      .send({ code: '123456' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when code is missing', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/verify-code')
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/code/i);
    await authed.pool.end();
  });

  it('returns 400 when no verification is pending', async () => {
    // Clear any pending data
    await ctx.pool.query(
      'UPDATE "User" SET email_verification_code = NULL, pending_university_email = NULL WHERE user_id = $1',
      [unverifiedUserId]
    );
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/verify-code')
      .send({ code: 'NOPEND' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no verification code pending/i);
    await authed.pool.end();
  });

  it('returns 400 for an expired code', async () => {
    await ctx.pool.query(
      `UPDATE "User"
       SET pending_university_email = 'exp@myport.ac.uk',
           email_verification_code = 'EXPIRD',
           email_verification_code_expires_at = NOW() - INTERVAL '1 minute'
       WHERE user_id = $1`,
      [unverifiedUserId]
    );
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/verify-code')
      .send({ code: 'EXPIRD' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expired/i);
    await authed.pool.end();
  });

  it('returns 400 for a wrong code', async () => {
    await ctx.pool.query(
      `UPDATE "User"
       SET pending_university_email = 'valid@myport.ac.uk',
           email_verification_code = 'RIGHTC',
           email_verification_code_expires_at = NOW() + INTERVAL '15 minutes'
       WHERE user_id = $1`,
      [unverifiedUserId]
    );
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/verify-code')
      .send({ code: 'WRONGC' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid verification code/i);
    await authed.pool.end();
  });

  it('succeeds with a valid code and verifies the user', async () => {
    await ctx.pool.query(
      `UPDATE "User"
       SET pending_university_email = 'player3ok@myport.ac.uk',
           email_verification_code = 'GOCODE',
           email_verification_code_expires_at = NOW() + INTERVAL '15 minutes'
       WHERE user_id = $1`,
      [unverifiedUserId]
    );
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/verify-code')
      .send({ code: 'GOCODE' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.verified).toBe(true);
    await authed.pool.end();

    // Reset player3 so subsequent tests see them as unverified with no uni
    await ctx.pool.query(
      'UPDATE "User" SET uni_id = NULL, verified = FALSE, university_email = NULL WHERE user_id = $1',
      [unverifiedUserId]
    );
  });

  it('verifies a user when the pending email only matches a registered domain suffix', async () => {
    await ctx.pool.query(
      `UPDATE "User"
       SET uni_id = NULL,
           verified = FALSE,
           university_email = NULL,
           personal_email = 'player3@example.com',
           pending_personal_email = NULL,
           pending_university_email = 'player3@subdomain.ox.ac.uk',
           email_verification_code = 'OXCODE',
           email_verification_code_expires_at = NOW() + INTERVAL '15 minutes'
       WHERE user_id = $1`,
      [unverifiedUserId]
    );
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/verify-code')
      .send({ code: 'OXCODE' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.uni_id).toBeDefined();
    await authed.pool.end();

    await ctx.pool.query(
      'UPDATE "User" SET uni_id = NULL, verified = FALSE, university_email = NULL WHERE user_id = $1',
      [unverifiedUserId]
    );
  });
});

describe('GET /api/auth/open-universities', () => {
  it('returns open-enrollment universities without authentication', async () => {
    const res = await request(ctx.app).get('/api/auth/open-universities');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.universities)).toBe(true);
    const names = res.body.universities.map(u => u.uni_name);
    expect(names).toContain('Open Test Uni');
  });
});

describe('POST /api/auth/join-open-university', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/join-open-university')
      .send({ uni_id: openUniId, personal_email: 'test@example.com' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when params are missing', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/join-open-university')
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/uni_id|personal_email/i);
    await authed.pool.end();
  });

  it('returns 400 for invalid email format', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/join-open-university')
      .send({ uni_id: openUniId, personal_email: 'bademail' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid email/i);
    await authed.pool.end();
  });

  it('returns 400 when user is already part of a university', async () => {
    // sneaky has a uni_id set
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/auth/join-open-university')
      .send({ uni_id: openUniId, personal_email: 'sneaky@example.com' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already part of a university/i);
    await authed.pool.end();
  });

  it('returns 404 when university does not have open enrollment', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/join-open-university')
      .send({ uni_id: 99999, personal_email: 'test@example.com' });
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 400 when email is already registered to another account', async () => {
    // player1 already has this email set
    const takenEmail = 'alreadyinuse@example.com';
    const p1 = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['player1']);
    const p1Id = p1.rows[0]?.user_id;
    await ctx.pool.query('UPDATE "User" SET personal_email = $1 WHERE user_id = $2', [takenEmail, p1Id]);

    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/join-open-university')
      .send({ uni_id: openUniId, personal_email: takenEmail });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already registered/i);
    await authed.pool.end();

    // Clean up
    await ctx.pool.query('UPDATE "User" SET personal_email = NULL WHERE user_id = $1', [p1Id]);
  });

  it('succeeds for an unverified user with a valid open-enrollment university', async () => {
    const authed = await createTestApp({ testSessionUserId: unverifiedUserId });
    const res = await request(authed.app)
      .post('/api/auth/join-open-university')
      .send({ uni_id: openUniId, personal_email: 'player3fresh@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.university).toBe('Open Test Uni');
    await authed.pool.end();

    // Reset player3 after test
    await ctx.pool.query(
      'UPDATE "User" SET uni_id = NULL, verified = FALSE, personal_email = NULL WHERE user_id = $1',
      [unverifiedUserId]
    );
  });
});
