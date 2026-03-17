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

/**
 * POST /api/errors/client
 * Receives client-side React render errors from ErrorBoundary.
 * Accepts both authenticated and unauthenticated requests.
 */
router.post('/client', clientErrorLimiter, (req, res) => {
  const { message, stack, componentStack } = req.body ?? {};

  logger.error('client.render.error', {
    event: 'client.render.error',
    message: String(message ?? 'unknown').slice(0, 500),
    stack: String(stack ?? '').slice(0, 2000),
    componentStack: String(componentStack ?? '').slice(0, 2000),
    userId: req.session?.userId ?? null,
    ip: req.ip,
    userAgent: (req.headers?.['user-agent'] ?? '').slice(0, 200),
  });

  res.json({ ok: true });
});

export default router;
