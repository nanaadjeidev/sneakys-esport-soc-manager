/**
 * Committee Welfare Routes
 *
 * Welfare tickets: create, list, update, notes, activity, Discord import
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, welfareAuditEmbed } from '../../utils/auditLog.js';
import { buildWelfareAssignedEmail, sendEmailIfPreferred } from '../../utils/email.js';
import { sendPushToUser } from '../../utils/push.js';
import { sanitizeText } from '../../utils/sanitize.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniTicketParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  ticket_id: z.coerce.number().int().positive(),
});

const WelfareUpdateBody = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  urgency: z.enum(['low', 'medium', 'high']).optional(),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
});

/**
 * GET /api/committee/:uni_id/welfare-tickets
 */
router.get('/welfare-tickets', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(
      `SELECT wt.*, u.display_name as assigned_display_name
       FROM welfare_ticket wt
       LEFT JOIN "User" u ON wt.assigned_to = u.user_id
       WHERE wt.uni_id = $1 ORDER BY wt.created_at DESC`,
      [uni_id]
    );
    res.json({ tickets: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PATCH /api/committee/:uni_id/welfare-tickets/:ticket_id
 */
router.patch('/welfare-tickets/:ticket_id', validate(UniTicketParams, 'params'), validate(WelfareUpdateBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;
  const { status, urgency, assigned_to } = req.body;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `UPDATE welfare_ticket SET status = COALESCE($1, status), urgency = COALESCE($2, urgency), assigned_to = CASE WHEN $3::integer IS NOT NULL THEN $3::integer ELSE assigned_to END, updated_at = NOW() WHERE ticket_id = $4 AND uni_id = $5 RETURNING *`,
      [status || null, urgency || null, assigned_to || null, ticket_id, uni_id]
    );
    logger.info('welfare.ticket.updated', ctx(req, { category: 'welfare', ticketId: ticket_id, uniId: uni_id, status: status || null, urgency: urgency || null, assignedTo: assigned_to || null }));
    res.json({ ticket: result.rows[0] });
  } catch (error) {
    logger.error('welfare.ticket.update_failed', ctx(req, { category: 'welfare', ticketId: ticket_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/committee/:uni_id/welfare-tickets/:ticket_id/activity
 */
router.get('/welfare-tickets/:ticket_id/activity', validate(UniTicketParams, 'params'), async (req, res) => {
  const { ticket_id } = req.params;
  try {
    const result = await req.db.query(`SELECT a.*, u.display_name FROM welfare_ticket_activity a LEFT JOIN "User" u ON a.user_id = u.user_id WHERE a.ticket_id = $1 ORDER BY a.created_at ASC`, [ticket_id]);
    res.json({ activity: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets/:ticket_id/notes
 */
router.post('/welfare-tickets/:ticket_id/notes', validate(UniTicketParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { ticket_id } = req.params;
  try {
    const result = await req.db.query(`INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content) VALUES ($1, $2, 'note', $3) RETURNING *`, [ticket_id, req.session.userId, sanitizeText(req.body.content)]);
    logger.info('welfare.ticket.note_added', ctx(req, { category: 'welfare', ticketId: ticket_id }));
    res.json({ activity: result.rows[0] });
  } catch (error) {
    logger.error('welfare.ticket.note_failed', ctx(req, { category: 'welfare', ticketId: ticket_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

export default router;
