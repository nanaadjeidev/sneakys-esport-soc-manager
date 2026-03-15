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
    expect(res.body.error).toBe('Validation failed');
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
    expect(res.body.error).toBe('Validation failed');
    expect(next).not.toHaveBeenCalled();
  });
});
