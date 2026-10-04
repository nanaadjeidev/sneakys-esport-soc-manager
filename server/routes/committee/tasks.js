/**
 * Committee Tasks Routes
 *
 * Task CRUD, assignment, status updates, task comments
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requirePermission, hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, taskAuditEmbed } from '../../utils/auditLog.js';
import { sendPushToUser } from '../../utils/push.js';
import { sendDiscordDMToUser } from '../../utils/discordDm.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniTaskParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  task_id: z.coerce.number().int().positive(),
});

const TaskBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
  assigned_to_role: z.coerce.number().int().positive().optional().nullable(),
  due_date: z.string().optional().nullable(),
  meeting_id: z.coerce.number().int().positive().optional().nullable(),
});

const TaskUpdateBody = TaskBody.partial().extend({
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).optional(),
});

const CommentBody = z.object({
  comment: z.string().min(1),
});

/**
 * GET /api/committee/:uni_id/tasks
 */
router.get('/tasks', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { status, assigned_to, meeting_id } = req.query;

  try {
    const isMember = await req.db.query(`SELECT EXISTS (SELECT 1 FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE) as is_member`, [req.session.userId, uni_id]);
    if (!isMember.rows[0].is_member) return res.status(403).json({ error: 'Not a committee member' });

    let query = `SELECT t.*, assigned_user.display_name as assigned_to_name, assigned_user.username as assigned_to_username, assigned_role.role_name as assigned_to_role_name FROM committeetask t LEFT JOIN "User" assigned_user ON t.assigned_to = assigned_user.user_id LEFT JOIN committeerole assigned_role ON t.assigned_to_role = assigned_role.role_id WHERE t.uni_id = $1`;
    const params = [uni_id];
    let p = 2;
    if (status) { query += ` AND t.status = $${p++}`; params.push(status); }
    if (assigned_to) { query += ` AND t.assigned_to = $${p++}`; params.push(assigned_to); }
    if (meeting_id) { query += ` AND t.meeting_id = $${p++}`; params.push(meeting_id); }
    query += ' ORDER BY t.created_at DESC';

    // EXPLAIN ANALYZE:
    //   Index scan on committeetask via idx_committeetask_uni_id (uni_id = $1)
    //   Nested loop joins with "User" (assigned_user) and committeerole (assigned_role)
    const result = await req.db.query(query, params);
    res.json({ tasks: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/tasks
 */
router.post('/tasks', requirePermission('manage_tasks'), validate(TaskBody), async (req, res) => {
  const { uni_id } = req.params;
  const { title, description, priority, assigned_to, assigned_to_role, due_date, meeting_id } = req.body;
  try {
    const result = await req.db.query(`INSERT INTO committeetask (uni_id, title, description, priority, assigned_to, assigned_to_role, assigned_by, due_date, meeting_id, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending') RETURNING task_id`, [uni_id, title.trim(), description || null, priority || 'medium', assigned_to || null, assigned_to_role || null, req.session.userId, due_date || null, meeting_id || null]);
    res.status(201).json({ success: true, task_id: result.rows[0].task_id });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/tasks/:task_id
 */
router.put('/tasks/:task_id', validate(UniTaskParams, 'params'), validate(TaskUpdateBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, task_id } = req.params;
  const { title, description, priority, status, assigned_to, assigned_to_role, due_date } = req.body;
  try {
    const isMember = await req.db.query(
      `SELECT EXISTS (SELECT 1 FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE) as is_member`,
      [req.session.userId, uni_id]
    );
    if (!isMember.rows[0].is_member) return res.status(403).json({ error: 'Not a committee member' });

    // Fetch task before update for audit diff
    const before = await req.db.query('SELECT * FROM committeetask WHERE task_id = $1 AND uni_id = $2', [task_id, uni_id]);
    if (before.rows.length === 0) return res.status(404).json({ error: 'Task not found' });

    const updates = [];
    const values = [];
    let p = 1;
    if (title !== undefined) { updates.push(`title = $${p++}`); values.push(title.trim()); }
    if (description !== undefined) { updates.push(`description = $${p++}`); values.push(description || null); }
    if (priority !== undefined) { updates.push(`priority = $${p++}`); values.push(priority); }
    if (assigned_to !== undefined) { updates.push(`assigned_to = $${p++}`); values.push(assigned_to || null); }
    if (assigned_to_role !== undefined) { updates.push(`assigned_to_role = $${p++}`); values.push(assigned_to_role || null); }
    if (due_date !== undefined) { updates.push(`due_date = $${p++}`); values.push(due_date || null); }
    if (status !== undefined) {
      updates.push(`status = $${p++}`);
      values.push(status);
      if (status === 'completed') {
        updates.push(`completed_at = NOW()`);
      } else {
        updates.push(`completed_at = NULL`);
      }
    }
    if (updates.length === 0) return res.status(400).json({ error: 'No fields' });
    values.push(task_id);
    await req.db.query(`UPDATE committeetask SET ${updates.join(', ')} WHERE task_id = $${p}`, values);

    // Audit log
    const prev = before.rows[0];
    const changes = {};
    if (title !== undefined && title.trim() !== prev.title) changes.title = { from: prev.title, to: title.trim() };
    if (description !== undefined && (description || null) !== prev.description) changes.description = { from: prev.description, to: description || null };
    if (priority !== undefined && priority !== prev.priority) changes.priority = { from: prev.priority, to: priority };
    if (status !== undefined && status !== prev.status) changes.status = { from: prev.status, to: status };
    if (assigned_to !== undefined && (assigned_to || null) !== prev.assigned_to) changes.assigned_to = { from: prev.assigned_to, to: assigned_to || null };
    if (assigned_to_role !== undefined && (assigned_to_role || null) !== prev.assigned_to_role) changes.assigned_to_role = { from: prev.assigned_to_role, to: assigned_to_role || null };
    if (due_date !== undefined && (due_date || null) !== prev.due_date) changes.due_date = { from: prev.due_date, to: due_date || null };

    if (Object.keys(changes).length > 0) {
      await logCommitteeAction(req.db, uni_id, req.session.userId, ACTION_TYPES.UPDATE_TASK, TARGET_TYPES.TASK, parseInt(task_id), {
        task_title: prev.title,
        updated_fields: Object.keys(changes),
        new_status: changes.status?.to,
        changes,
      });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * DELETE /api/committee/:uni_id/tasks/:task_id
 */
router.delete('/tasks/:task_id', requirePermission('manage_tasks'), validate(UniTaskParams, 'params'), async (req, res) => {
  const { uni_id, task_id } = req.params;
  try {
    await req.db.query('DELETE FROM committeetask WHERE task_id = $1 AND uni_id = $2', [task_id, uni_id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/committee/:uni_id/tasks/:task_id/comments
 */
router.get('/tasks/:task_id/comments', validate(UniTaskParams, 'params'), async (req, res) => {
  const { task_id } = req.params;
  try {
    const result = await req.db.query(`SELECT tc.*, u.display_name FROM taskcomment tc JOIN "User" u ON tc.user_id = u.user_id WHERE tc.task_id = $1 ORDER BY tc.created_at ASC`, [task_id]);
    res.json({ comments: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/tasks/:task_id/comments
 */
router.post('/tasks/:task_id/comments', validate(UniTaskParams, 'params'), validate(CommentBody), async (req, res) => {
  const { task_id } = req.params;
  const { comment } = req.body;
  try {
    await req.db.query(`INSERT INTO taskcomment (task_id, user_id, comment) VALUES ($1, $2, $3)`, [task_id, req.session.userId, comment.trim()]);
    res.status(201).json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

export default router;
