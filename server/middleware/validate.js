import { z } from 'zod';

/**
 * Middleware factory: validates a specific part of the request against a Zod schema.
 * Replaces req[target] with the parsed (coerced) data on success.
 *
 * @param {z.ZodTypeAny} schema
 * @param {'body'|'params'|'query'} [target='body']
 */
export function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: result.error.issues,
      });
    }
    req[target] = result.data;
    next();
  };
}
