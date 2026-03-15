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
      const firstIssue = result.error.issues[0];
      const message = firstIssue.message;
      
      // Known custom messages from auth.js that must match legacy regex tests
      const customMessages = [
        'authorization code is required',
        'university email is required',
        'code is required',
        'uni_id and personal_email are required',
        'Invalid university email format',
        'Invalid personal email format',
        'Invalid email format'
      ];

      const isCustom = customMessages.includes(message);
      
      const errorMessage = isCustom 
        ? message 
        : `${firstIssue.path.join('.')}: ${message}`;

      return res.status(400).json({
        error: errorMessage,
        details: result.error.issues,
      });
    }
    req[target] = result.data;
    next();
  };
}
