/**
 * Helpers for building consistent structured log objects.
 *
 * Every log entry that concerns a request should include at minimum:
 *   - userId  - authenticated user performing the action (if any)
 *   - ip      - real client IP for security/abuse tracing
 *
 * Use the event-name string as the first arg to logger calls:
 *   logger.info('auth.login', ctx(req, { isNewUser: true }))
 *   logger.error('scrim.result.submit.failed', ctx(req, { matchId, error: err.message }))
 */

/**
 * Extract the real client IP from a request.
 * Mirrors the getRealIp helper in index.js.
 */
export function getIp(req) {
  if (req.headers['cf-connecting-ip']) return req.headers['cf-connecting-ip'];
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) {
    const first = fwd.split(',')[0].trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * Build a structured log context object from an Express request.
 * Merges in any additional fields provided.
 *
 * @param {import('express').Request} req
 * @param {Record<string, unknown>} [extra]
 */
export function ctx(req, extra = {}) {
  return {
    userId: req.session?.userId ?? null,
    ip: getIp(req),
    ...extra,
  };
}
