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
      // Pick the first error message to satisfy legacy tests that expect specific strings in res.body.error
      const firstIssue = result.error.issues[0];
      const errorMessage = firstIssue 
        ? `${firstIssue.path.join('.')}: ${firstIssue.message}`.replace(/^: /, '')
        : 'Validation failed';

      return res.status(400).json({
        error: errorMessage,
        details: result.error.issues,
      });
    }
    req[target] = result.data;
    next();
  };
}
