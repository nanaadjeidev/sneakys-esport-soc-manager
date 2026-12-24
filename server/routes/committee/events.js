/**
 * Committee Events Routes
 *
 * Events: CRUD, banners, RSVPs, blast emails, reminders
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES } from '../../utils/auditLog.js';
import { buildEventBlastEmail, sendEmailIfPreferred } from '../../utils/email.js';
import { sendPushToUser } from '../../utils/push.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '../../public/uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `img-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const imageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase()) &&
        /image/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniAndIdParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  id: z.coerce.number().int().positive(),
});

const EventBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  event_date: z.string(),
  end_date: z.string().optional().nullable(),
  location: z.string().max(200).optional().nullable(),
  game_id: z.number().int().positive().optional().nullable(),
  event_type: z.enum(['event', 'tournament', 'social', 'tryout']).optional(),
  link_url: z.string().max(500).optional().nullable(),
  is_visible: z.boolean().optional(),
  is_members_only: z.boolean().optional(),
  visible_to_outside: z.boolean().optional(),
  create_discord_event: z.boolean().optional(),
  source_discord_event_id: z.string().optional().nullable(),
});

/**
 * GET /api/committee/:uni_id/events
 */
const getEventsHandler = async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const result = await req.db.query(`SELECT * FROM universityevent WHERE uni_id = $1 ORDER BY event_date DESC`, [uni_id]);
    res.json({ events: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
};

router.get('/events', getEventsHandler);
router.get('/page/events', getEventsHandler);

/**
 * POST /api/committee/:uni_id/events
 */
router.post('/events', validate(EventBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const {
    title, description, event_date, end_date, location,
    game_id, event_type, link_url,
    is_visible = true, is_members_only = true, visible_to_outside = true,
  } = req.body;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(
      `INSERT INTO universityevent
         (uni_id, title, description, event_date, end_date, location,
          game_id, event_type, link_url, is_visible, is_members_only, visible_to_outside, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        uni_id, title, description || null,
        event_date, end_date || null, location || null,
        game_id || null, event_type || 'event', link_url || null,
        is_visible, is_members_only, visible_to_outside, req.session.userId,
      ]
    );
    res.status(201).json({ event: result.rows[0] });
  } catch (error) {
    logger.error('committee.events.create_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to create event' });
  }
});

/**
 * PUT /api/committee/:uni_id/events/:id
 */
router.put('/events/:id', validate(UniAndIdParams, 'params'), validate(EventBody.partial()), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const {
    title, description, event_date, end_date, location,
    game_id, event_type, link_url, is_visible, is_members_only, visible_to_outside,
  } = req.body;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(
      `UPDATE universityevent SET
         title             = COALESCE($1, title),
         description       = COALESCE($2, description),
         event_date        = COALESCE($3, event_date),
         end_date          = COALESCE($4, end_date),
         location          = COALESCE($5, location),
         game_id           = COALESCE($6, game_id),
         event_type        = COALESCE($7, event_type),
         link_url          = COALESCE($8, link_url),
         is_visible        = COALESCE($9, is_visible),
         is_members_only   = COALESCE($10, is_members_only),
         visible_to_outside = COALESCE($11, visible_to_outside)
       WHERE event_id = $12 AND uni_id = $13
       RETURNING *`,
      [
        title ?? null, description ?? null, event_date ?? null, end_date ?? null, location ?? null,
        game_id ?? null, event_type ?? null, link_url ?? null,
        is_visible ?? null, is_members_only ?? null, visible_to_outside ?? null,
        id, uni_id,
      ]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Event not found' });
    res.json({ event: result.rows[0] });
  } catch (error) {
    logger.error('committee.events.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update event' });
  }
});

/**
 * DELETE /api/committee/:uni_id/events/:id
 */
router.delete('/events/:id', validate(UniAndIdParams, 'params'), async (req, res) => {
  const { id } = req.params;
  try {
    await req.db.query('DELETE FROM universityevent WHERE event_id = $1', [id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/committee/:uni_id/events/:id/rsvps
 */
router.get('/events/:id/rsvps', validate(UniAndIdParams, 'params'), async (req, res) => {
  const { id } = req.params;
  try {
    const result = await req.db.query(`SELECT er.*, u.display_name FROM event_rsvp er JOIN "User" u ON u.user_id = er.user_id WHERE er.event_id = $1`, [id]);
    res.json({ rsvps: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/events/:id/blast
 */
router.post('/events/:id/blast', validate(UniAndIdParams, 'params'), async (req, res) => {
  const { id, uni_id } = req.params;
  try {
    const rsvps = await req.db.query(`SELECT user_id FROM event_rsvp WHERE event_id = $1`, [id]);
    for (const { user_id } of rsvps.rows) {
      await req.db.query(`INSERT INTO notification (user_id, uni_id, notification_type, title, body) VALUES ($1, $2, 'event_blast', 'Event Update', $3)`, [user_id, uni_id, req.body.message]);
    }
    res.json({ success: true, count: rsvps.rows.length });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

export default router;
