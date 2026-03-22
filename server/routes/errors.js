import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import logger from '../utils/logger.js';

const router = Router();

const clientErrorLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10,                  // max 10 error reports per IP per window
  standardHeaders: true,
  legacyHeaders: false,
});

// Stack traces from the real app always reference one of these origins.
// Unauthenticated reports that don't match are treated as fabricated and discarded.
const TRUSTED_ORIGINS = ['esportsunihub.com', 'localhost'];

function looksLikeRealStack(stack) {
  const s = String(stack ?? '');
  return TRUSTED_ORIGINS.some(origin => s.includes(origin));
}

/**
 * POST /api/errors/client
 * Receives client-side React render errors from ErrorBoundary.
 *
 * Authenticated users: always logged.
 * Unauthenticated users: only logged if stack/componentStack references a
 * known origin, filtering out fabricated reports from external scripts.
 */
router.post('/client', clientErrorLimiter, (req, res) => {
  const { message, stack, componentStack } = req.body ?? {};
  const isAuthenticated = Boolean(req.session?.userId);

  // Drop unauthenticated reports whose stack doesn't reference a known origin
  if (!isAuthenticated && !looksLikeRealStack(stack) && !looksLikeRealStack(componentStack)) {
    return res.json({ ok: true });
  }

  // Basic payload validation - message must be a non-empty string
  if (!message || typeof message !== 'string') {
    return res.json({ ok: true });
  }

  logger.error('client.render.error', {
    event: 'client.render.error',
    message: message.slice(0, 500),
    stack: String(stack ?? '').slice(0, 2000),
    componentStack: String(componentStack ?? '').slice(0, 2000),
    userId: req.session?.userId ?? null,
    ip: req.ip,
    userAgent: (req.headers?.['user-agent'] ?? '').slice(0, 200),
  });

  res.json({ ok: true });
});

export default router;
