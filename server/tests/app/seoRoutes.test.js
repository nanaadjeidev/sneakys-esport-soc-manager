import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

const ctx = await createTestApp();
const app = ctx.app;

afterAll(async () => {
  await ctx.pool.end();
});

describe('GET /sitemap.xml', () => {
  it('returns 200 with application/xml content-type', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/xml');
  });

  it('returns valid sitemap XML with urlset root element', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.text).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(res.text).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(res.text).toContain('</urlset>');
  });

  it('contains at least one university URL', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.text).toContain('/university/');
  });

  it('contains at least one team URL', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.text).toContain('/team/');
  });

  it('contains static page URLs', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.text).toContain('/about');
    expect(res.text).toContain('/universities');
  });

  it('contains lastmod dates in YYYY-MM-DD format', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.text).toContain('<lastmod>');
    // YYYY-MM-DD format
    expect(res.text).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  });
});

describe('GET /robots.txt', () => {
  it('returns 200 with text/plain content-type', async () => {
    const res = await request(app).get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
  });

  it('contains User-agent wildcard and required Disallow directives', async () => {
    const res = await request(app).get('/robots.txt');
    expect(res.text).toContain('User-agent: *');
    expect(res.text).toContain('Disallow: /api/');
    expect(res.text).toContain('Disallow: /admin/');
    expect(res.text).toContain('Disallow: /committee/');
    expect(res.text).toContain('Disallow: /settings');
    expect(res.text).toContain('Disallow: /dashboard');
    expect(res.text).toContain('Disallow: /uploads/');
    expect(res.text).toContain('Disallow: /public/logos/');
  });

  it('declares Sitemap directive', async () => {
    const res = await request(app).get('/robots.txt');
    expect(res.text).toContain('Sitemap:');
    expect(res.text).toContain('/sitemap.xml');
  });
});

describe('GET /humans.txt', () => {
  it('returns 200', async () => {
    const res = await request(app).get('/humans.txt');
    expect(res.status).toBe(200);
  });
});
