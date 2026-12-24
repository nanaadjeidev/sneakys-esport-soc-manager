import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';

function createRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('validate middleware', () => {
  it('rejects missing required field in body', () => {
    const schema = z.object({
      name: z.string(),
    });
    const req = { body: {} };
    const res = createRes();
    const next = vi.fn();

    validate(schema)(req, res, next);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBeDefined();
    expect(res.body.details).toBeDefined();
    expect(next).not.toHaveBeenCalled();
  });

  it('passes valid body and replaces req.body with parsed data', () => {
    const schema = z.object({
      name: z.string(),
      age: z.number(),
    });
    const req = { body: { name: 'John', age: 30 } };
    const res = createRes();
    const next = vi.fn();

    validate(schema)(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.body).toEqual({ name: 'John', age: 30 });
  });

  it('coerces params from string to number', () => {
    const schema = z.object({
      id: z.coerce.number(),
    });
    const req = { params: { id: '123' } };
    const res = createRes();
    const next = vi.fn();

    validate(schema, 'params')(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.params.id).toBe(123);
  });

  it('passes query with optional field absent', () => {
    const schema = z.object({
      search: z.string().optional(),
    });
    const req = { query: {} };
    const res = createRes();
    const next = vi.fn();

    validate(schema, 'query')(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.query).toEqual({});
  });

  it('strips extra undeclared fields in body', () => {
    const schema = z.object({
      name: z.string(),
    });
    const req = { body: { name: 'John', extra: 'field' } };
    const res = createRes();
    const next = vi.fn();

    validate(schema)(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.body).toEqual({ name: 'John' });
    expect(req.body.extra).toBeUndefined();
  });

  it('rejects invalid param value', () => {
    const schema = z.object({
      id: z.coerce.number().int(),
    });
    const req = { params: { id: 'abc' } };
    const res = createRes();
    const next = vi.fn();

    validate(schema, 'params')(req, res, next);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBeDefined();
    expect(next).not.toHaveBeenCalled();
  });

  // Full UpdateProfileBody schema mirrored here so that any schema-level
  // crash (e.g. wrong Zod v4 API usage) is caught without needing the DB.
  describe('UpdateProfileBody schema — all fields parse without crashing', () => {
    const UpdateProfileBody = z.object({
      display_name: z.string().max(100).optional(),
      bio: z.string().max(750).optional().nullable(),
      social_links: z.record(z.string(), z.string().nullable()).optional(),
      real_name: z.string().max(100).optional().nullable(),
      show_real_name: z.boolean().optional(),
      graduation_year: z.coerce.number().int().min(1990).max(2100).optional().nullable(),
      course: z.string().max(150).optional().nullable(),
      banner_color: z.string().max(50).optional().nullable(),
      preferred_playstyle: z.enum(['competitive', 'casual', 'social', 'for-fun']).optional().nullable(),
      pronouns: z.string().max(50).optional().nullable(),
    });

    function run(body) {
      const req = { body };
      const res = createRes();
      const next = vi.fn();
      expect(() => validate(UpdateProfileBody)(req, res, next)).not.toThrow();
      return { req, res, next };
    }

    it('accepts all fields with valid values', () => {
      const { next } = run({
        display_name: 'Sneaky',
        bio: 'A short bio',
        social_links: { twitter: 'https://twitter.com/test', discord: 'https://discord.gg/test' },
        real_name: 'John Doe',
        show_real_name: true,
        graduation_year: 2025,
        course: 'Computer Science',
        banner_color: '#ff6600',
        preferred_playstyle: 'competitive',
        pronouns: 'he/him',
      });
      expect(next).toHaveBeenCalled();
    });

    it('accepts all nullable fields set to null', () => {
      const { next } = run({
        bio: null,
        social_links: { twitter: null, discord: null },
        real_name: null,
        graduation_year: null,
        course: null,
        banner_color: null,
        preferred_playstyle: null,
        pronouns: null,
      });
      expect(next).toHaveBeenCalled();
    });

    it('accepts empty body (all fields optional)', () => {
      const { next } = run({});
      expect(next).toHaveBeenCalled();
    });

    it('accepts graduation_year as a coerced string', () => {
      const { next, res } = run({ graduation_year: '2024' });
      expect(next).toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
    });

    it('rejects graduation_year below min (1990)', () => {
      const { next, res } = run({ graduation_year: 1980 });
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(400);
    });

    it('rejects graduation_year above max (2100)', () => {
      const { next, res } = run({ graduation_year: 2200 });
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(400);
    });

    it('rejects display_name over 100 chars', () => {
      const { next, res } = run({ display_name: 'a'.repeat(101) });
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(400);
    });

    it('rejects bio over 750 chars', () => {
      const { next, res } = run({ bio: 'x'.repeat(751) });
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(400);
    });

    it('rejects invalid preferred_playstyle enum value', () => {
      const { next, res } = run({ preferred_playstyle: 'tryhard' });
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(400);
    });

    it('accepts show_real_name as false', () => {
      const { next } = run({ show_real_name: false });
      expect(next).toHaveBeenCalled();
    });

    it('accepts each preferred_playstyle enum value', () => {
      for (const value of ['competitive', 'casual', 'social', 'for-fun']) {
        const { next } = run({ preferred_playstyle: value });
        expect(next).toHaveBeenCalled();
      }
    });
  });

  // Regression: Zod v4 changed z.record() to require two arguments.
  // A single argument is treated as the key schema, leaving valueType
  // undefined, which causes the JIT compiler to throw at runtime.
  // These tests ensure the two-argument form is used and works correctly.
  describe('z.record() with nullable values (Zod v4 regression)', () => {
    it('parses a record with string values', () => {
      const schema = z.object({
        links: z.record(z.string(), z.string().nullable()).optional(),
      });
      const req = { body: { links: { twitter: 'https://twitter.com/test', discord: 'https://discord.gg/test' } } };
      const res = createRes();
      const next = vi.fn();

      validate(schema)(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
    });

    it('parses a record with null values without throwing', () => {
      const schema = z.object({
        links: z.record(z.string(), z.string().nullable()).optional(),
      });
      const req = { body: { links: { twitter: null, discord: 'https://discord.gg/test' } } };
      const res = createRes();
      const next = vi.fn();

      expect(() => validate(schema)(req, res, next)).not.toThrow();
      expect(next).toHaveBeenCalled();
    });

    it('parses a record with unknown values without throwing', () => {
      const schema = z.object({
        custom_responses: z.record(z.string(), z.unknown()).optional(),
      });
      const req = { body: { custom_responses: { q1: 'answer', q2: 42, q3: null } } };
      const res = createRes();
      const next = vi.fn();

      expect(() => validate(schema)(req, res, next)).not.toThrow();
      expect(next).toHaveBeenCalled();
    });

    it('parses omitted optional record without throwing', () => {
      const schema = z.object({
        links: z.record(z.string(), z.string().nullable()).optional(),
      });
      const req = { body: {} };
      const res = createRes();
      const next = vi.fn();

      expect(() => validate(schema)(req, res, next)).not.toThrow();
      expect(next).toHaveBeenCalled();
    });
  });
});
