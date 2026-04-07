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
