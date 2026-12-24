/**
 * Committee Welfare Routes
 *
 * Welfare tickets: create, list, update, notes, activity, Discord import
 * Welfare subject profiles: create, list, update, delete
 * Welfare attachments: upload, list, download, delete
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
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, welfareAuditEmbed } from '../../utils/auditLog.js';
import { buildWelfareAssignedEmail, sendEmailIfPreferred } from '../../utils/email.js';
import { sendPushToUser } from '../../utils/push.js';
import { sanitizeText } from '../../utils/sanitize.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router({ mergeParams: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// Multer - welfare attachments
// ============================================================================
const attachmentsDir = path.join(__dirname, '../../uploads/welfare-attachments');
if (!fs.existsSync(attachmentsDir)) fs.mkdirSync(attachmentsDir, { recursive: true });

const attachmentStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, attachmentsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `welfare-${unique}${ext}`);
  },
});

const allowedAttachmentTypes = /^(image\/(jpeg|png|gif|webp)|application\/pdf)$/;

const uploadAttachment = multer({
  storage: attachmentStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    const extAllowed = /^\.(jpe?g|png|gif|webp|pdf)$/.test(path.extname(file.originalname).toLowerCase());
    const mimeAllowed = allowedAttachmentTypes.test(file.mimetype);
    if (extAllowed && mimeAllowed) return cb(null, true);
    cb(new Error('Only images and PDFs are allowed'));
  },
});

// ============================================================================
// Schemas
// ============================================================================
const UniParam = z.object({ uni_id: z.coerce.number().int().positive() });

const UniTicketParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  ticket_id: z.coerce.number().int().positive(),
});

const WelfareUpdateBody = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  urgency: z.enum(['low', 'medium', 'high']).optional(),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
});

const ProfileBody = z.object({
  display_name: z.string().min(1).max(200).transform(s => sanitizeText(s)),
  real_name: z.string().max(200).optional().nullable().transform(s => (s ? sanitizeText(s) : s)),
  student_id: z.string().max(50).optional().nullable().transform(s => (s ? s.trim() : s)),
  linked_username: z.string().max(100).optional().nullable(),
  aliases: z.string().max(2000).optional().nullable().transform(s => (s ? sanitizeText(s) : s)),
  notes: z.string().max(5000).optional().nullable().transform(s => (s ? sanitizeText(s) : s)),
});

const ProfileParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  profile_id: z.coerce.number().int().positive(),
});

const AttachmentParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  ticket_id: z.coerce.number().int().positive(),
  attachment_id: z.coerce.number().int().positive(),
});

const UnlinkProfileParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  ticket_id: z.coerce.number().int().positive(),
  profile_id: z.coerce.number().int().positive(),
});

const NoteBody = z.object({
  content: z.string().min(1).max(5000).transform(s => sanitizeText(s.trim())),
});

// ============================================================================
// Welfare tickets
// ============================================================================

/**
 * GET /api/committee/:uni_id/welfare-tickets
 * Supports: ?status=open|in_progress|resolved|closed  ?category=...  ?page=1  ?limit=25
 */
router.get('/welfare-tickets', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const { status, category, page = '1', limit = '25', unlinked, search, not_linked_to_profile } = req.query;
    const limitNum = Math.min(Math.max(parseInt(limit) || 25, 1), 100);
    const offset = (Math.max(parseInt(page) || 1, 1) - 1) * limitNum;

    const conditions = ['wt.uni_id = $1'];
    const values = [uni_id];
    let p = 2;

    if (status) { conditions.push(`wt.status = $${p++}`); values.push(status); }
    if (category) { conditions.push(`wt.category = $${p++}`); values.push(category); }
    if (unlinked === 'true') {
      conditions.push('NOT EXISTS (SELECT 1 FROM welfare_ticket_profile WHERE ticket_id = wt.ticket_id)');
    }
    if (not_linked_to_profile) {
      const nlpId = parseInt(not_linked_to_profile);
      if (!isNaN(nlpId)) {
        conditions.push(`NOT EXISTS (SELECT 1 FROM welfare_ticket_profile WHERE ticket_id = wt.ticket_id AND profile_id = $${p++})`);
        values.push(nlpId);
      }
    }
    if (search && search.trim()) {
      conditions.push(`(wt.subject ILIKE $${p} OR wt.ticket_ref ILIKE $${p} OR wt.description ILIKE $${p})`);
      values.push(`%${search.trim()}%`);
      p++;
    }

    const where = conditions.join(' AND ');

    const [ticketResult, countResult, uniResult] = await Promise.all([
      req.db.query(
        `SELECT wt.*,
                ua.display_name AS assigned_display_name,
                (SELECT json_agg(json_build_object('profile_id', sp.profile_id, 'display_name', sp.display_name)
                                 ORDER BY sp.display_name)
                 FROM welfare_ticket_profile wtp
                 JOIN welfare_subject_profile sp ON sp.profile_id = wtp.profile_id
                 WHERE wtp.ticket_id = wt.ticket_id) AS linked_profiles
         FROM welfare_ticket wt
         LEFT JOIN "User" ua ON wt.assigned_to = ua.user_id
         WHERE ${where} ORDER BY wt.created_at DESC
         LIMIT $${p} OFFSET $${p + 1}`,
        [...values, limitNum, offset]
      ),
      req.db.query(`SELECT COUNT(*) FROM welfare_ticket wt WHERE ${where}`, values),
      req.db.query(
        `SELECT is_premium, welfare_forum_channel_id, discord_guild_id, committee_guild_id, url_slug FROM university WHERE uni_id = $1`,
        [uni_id]
      ),
    ]);

    const uniRow = uniResult.rows[0] || {};
    res.json({
      tickets: ticketResult.rows,
      total: parseInt(countResult.rows[0].count),
      uni_is_premium: uniRow.is_premium || false,
      welfare_forum_channel_id: uniRow.welfare_forum_channel_id || null,
      discord_guild_id: uniRow.discord_guild_id || null,
      committee_guild_id: uniRow.committee_guild_id || null,
      uni_slug: uniRow.url_slug || null,
    });
  } catch (error) {
    logger.error('welfare.ticket.list_failed', ctx(req, { category: 'welfare', uniId: uni_id, error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch welfare tickets');
  }
});

const WelfareCreateBody = z.object({
  subject: z.string().min(1).max(200).transform(s => sanitizeText(s.trim())),
  description: z.string().min(1).max(3000).transform(s => sanitizeText(s.trim())),
  category: z.enum(['mental_health', 'conflict', 'cheating', 'rule_breaking']).default('mental_health'),
  urgency: z.enum(['low', 'medium', 'high']).default('medium'),
  subject_username: z.string().max(100).optional().nullable(),
});

/**
 * POST /api/committee/:uni_id/welfare-tickets
 * Create a new welfare ticket from the committee dashboard.
 */
router.post('/welfare-tickets', validate(UniParam, 'params'), validate(WelfareCreateBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { subject, description, category, urgency, subject_username } = req.body;

  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    let subjectUserId = null;
    let subjectProfileId = null;
    if (subject_username) {
      const userRow = await req.db.query(
        `SELECT user_id FROM "User" WHERE username = $1 AND uni_id = $2 AND is_deleted = FALSE LIMIT 1`,
        [subject_username.trim(), uni_id]
      );
      if (userRow.rows[0]) {
        subjectUserId = userRow.rows[0].user_id;
        const existing = await req.db.query(
          `SELECT profile_id FROM welfare_subject_profile WHERE linked_user_id = $1 AND uni_id = $2 LIMIT 1`,
          [subjectUserId, uni_id]
        );
        if (existing.rows[0]) {
          subjectProfileId = existing.rows[0].profile_id;
        } else {
          const nameRow = await req.db.query(`SELECT display_name FROM "User" WHERE user_id = $1`, [subjectUserId]);
          const name = nameRow.rows[0]?.display_name || subject_username.trim();
          const prof = await req.db.query(
            `INSERT INTO welfare_subject_profile (uni_id, display_name, linked_user_id) VALUES ($1, $2, $3) RETURNING profile_id`,
            [uni_id, name, subjectUserId]
          );
          subjectProfileId = prof.rows[0].profile_id;
        }
      }
    }

    const year = new Date().getFullYear();
    const seqRes = await req.db.query(`SELECT nextval('welfare_ticket_ref_seq') AS n`);
    const ticketRef = `WLF-${year}-${String(seqRes.rows[0].n).padStart(3, '0')}`;

    const result = await req.db.query(
      `INSERT INTO welfare_ticket
         (ticket_ref, uni_id, subject, description, category, urgency,
          subject_user_id, reporter_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [ticketRef, uni_id, subject, description, category, urgency,
       subjectUserId, req.session.userId]
    );
    const ticket = result.rows[0];
    if (subjectProfileId) {
      await req.db.query(
        `INSERT INTO welfare_ticket_profile (ticket_id, profile_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [ticket.ticket_id, subjectProfileId]
      );
    }
    logger.info('welfare.ticket.created', ctx(req, { category: 'welfare', ticketRef, uniId: uni_id }));
    res.status(201).json({ ticket });
  } catch (error) {
    logger.error('welfare.ticket.create_failed', ctx(req, { category: 'welfare', uniId: uni_id, error: error?.message }));
    sendError(res, 500, 'Failed to create welfare ticket');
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
      `UPDATE welfare_ticket
       SET status      = COALESCE($1, status),
           urgency     = COALESCE($2, urgency),
           assigned_to = CASE WHEN $3::integer IS NOT NULL THEN $3::integer ELSE assigned_to END,
           updated_at  = NOW()
       WHERE ticket_id = $4 AND uni_id = $5 RETURNING *`,
      [status || null, urgency || null, assigned_to || null, ticket_id, uni_id]
    );
    logger.info('welfare.ticket.updated', ctx(req, { category: 'welfare', ticketId: ticket_id, uniId: uni_id }));
    res.json({ ticket: result.rows[0] });
  } catch (error) {
    logger.error('welfare.ticket.update_failed', ctx(req, { category: 'welfare', ticketId: ticket_id, uniId: uni_id, error: error.message }));
    sendError(res, 500, 'Failed to update ticket');
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets/:ticket_id/link-profile
 * Link a ticket to a subject profile (many-to-many).
 */
router.post('/welfare-tickets/:ticket_id/link-profile', validate(UniTicketParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;
  const profileId = parseInt(req.body?.profile_id);
  if (!profileId || isNaN(profileId)) return sendError(res, 400, 'profile_id is required');
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const [ticketRow, profileRow] = await Promise.all([
      req.db.query('SELECT ticket_id FROM welfare_ticket WHERE ticket_id = $1 AND uni_id = $2', [ticket_id, uni_id]),
      req.db.query('SELECT profile_id, display_name FROM welfare_subject_profile WHERE profile_id = $1 AND uni_id = $2', [profileId, uni_id]),
    ]);
    if (!ticketRow.rows[0]) return sendError(res, 404, 'Ticket not found');
    if (!profileRow.rows[0]) return sendError(res, 404, 'Profile not found');

    await req.db.query(
      `INSERT INTO welfare_ticket_profile (ticket_id, profile_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [ticket_id, profileId]
    );
    logger.info('welfare.ticket.profile_linked', ctx(req, { ticketId: ticket_id, profileId, uniId: uni_id }));
    res.json({ message: 'Linked' });
  } catch (error) {
    sendError(res, 500, 'Failed to link profile');
  }
});

/**
 * DELETE /api/committee/:uni_id/welfare-tickets/:ticket_id/link-profile/:profile_id
 * Unlink a ticket from a subject profile.
 */
router.delete('/welfare-tickets/:ticket_id/link-profile/:profile_id', validate(UnlinkProfileParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id, profile_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `DELETE FROM welfare_ticket_profile WHERE ticket_id = $1 AND profile_id = $2 RETURNING ticket_id`,
      [ticket_id, profile_id]
    );
    if (!result.rows[0]) return sendError(res, 404, 'Link not found');
    logger.info('welfare.ticket.profile_unlinked', ctx(req, { ticketId: ticket_id, profileId: profile_id, uniId: uni_id }));
    res.json({ message: 'Unlinked' });
  } catch (error) {
    sendError(res, 500, 'Failed to unlink profile');
  }
});

/**
 * GET /api/committee/:uni_id/welfare-tickets/:ticket_id/activity
 */
router.get('/welfare-tickets/:ticket_id/activity', validate(UniTicketParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const ticketRow = await req.db.query(
      'SELECT ticket_id FROM welfare_ticket WHERE ticket_id = $1 AND uni_id = $2',
      [ticket_id, uni_id]
    );
    if (!ticketRow.rows[0]) return sendError(res, 404, 'Ticket not found');

    const result = await req.db.query(
      `SELECT a.*, u.display_name
       FROM welfare_ticket_activity a
       LEFT JOIN "User" u ON a.user_id = u.user_id
       WHERE a.ticket_id = $1 ORDER BY a.created_at ASC`,
      [ticket_id]
    );
    res.json({ activity: result.rows });
  } catch (error) {
    sendError(res, 500, 'Failed to fetch activity');
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets/:ticket_id/notes
 */
router.post('/welfare-tickets/:ticket_id/notes', validate(UniTicketParams, 'params'), validate(NoteBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const ticketRow = await req.db.query(
      'SELECT ticket_id FROM welfare_ticket WHERE ticket_id = $1 AND uni_id = $2',
      [ticket_id, uni_id]
    );
    if (!ticketRow.rows[0]) return sendError(res, 404, 'Ticket not found');

    const result = await req.db.query(
      `INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content)
       VALUES ($1, $2, 'note', $3) RETURNING *`,
      [ticket_id, req.session.userId, req.body.content]
    );
    logger.info('welfare.ticket.note_added', ctx(req, { category: 'welfare', ticketId: ticket_id }));
    res.json({ activity: result.rows[0] });
  } catch (error) {
    logger.error('welfare.ticket.note_failed', ctx(req, { category: 'welfare', ticketId: ticket_id, error: error.message }));
    sendError(res, 500, 'Failed to add note');
  }
});

// ============================================================================
// Welfare attachments
// ============================================================================

/**
 * GET /api/committee/:uni_id/welfare-tickets/:ticket_id/attachments
 */
router.get('/welfare-tickets/:ticket_id/attachments', validate(UniTicketParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `SELECT a.attachment_id, a.original_name, a.mime_type, a.file_size, a.created_at,
              u.display_name AS uploader_name
       FROM welfare_ticket_attachment a
       LEFT JOIN "User" u ON a.uploaded_by = u.user_id
       WHERE a.ticket_id = $1 AND a.uni_id = $2
       ORDER BY a.created_at ASC`,
      [ticket_id, uni_id]
    );
    res.json({ attachments: result.rows });
  } catch (error) {
    sendError(res, 500, 'Failed to fetch attachments');
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets/:ticket_id/attachments
 */
router.post('/welfare-tickets/:ticket_id/attachments', validate(UniTicketParams, 'params'), (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;

  uploadAttachment.single('file')(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return sendError(res, 413, 'File too large (max 10 MB)');
      return sendError(res, 400, err.message || 'Upload failed');
    }
    if (!req.file) return sendError(res, 400, 'No file provided');

    try {
      const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
      if (!canManage) {
        fs.unlink(req.file.path, () => {});
        return res.status(403).json({ error: 'No permission' });
      }

      // Verify ticket belongs to this uni
      const ticketRow = await req.db.query(
        'SELECT ticket_id FROM welfare_ticket WHERE ticket_id = $1 AND uni_id = $2',
        [ticket_id, uni_id]
      );
      if (!ticketRow.rows[0]) {
        fs.unlink(req.file.path, () => {});
        return sendError(res, 404, 'Ticket not found');
      }

      // Atomic conditional insert - only succeeds if fewer than 10 attachments exist
      const result = await req.db.query(
        `INSERT INTO welfare_ticket_attachment
           (ticket_id, uni_id, uploaded_by, original_name, stored_name, mime_type, file_size)
         SELECT $1, $2, $3, $4, $5, $6, $7
         WHERE (SELECT COUNT(*) FROM welfare_ticket_attachment WHERE ticket_id = $1) < 10
         RETURNING *`,
        [ticket_id, uni_id, req.session.userId, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size]
      );

      if (!result.rows[0]) {
        fs.unlink(req.file.path, () => {});
        return sendError(res, 400, 'Maximum 10 attachments per ticket');
      }

      logger.info('welfare.attachment.uploaded', ctx(req, { ticketId: ticket_id, filename: req.file.filename }));
      res.json({ attachment: result.rows[0] });
    } catch (error) {
      fs.unlink(req.file.path, () => {});
      logger.error('welfare.attachment.upload_failed', ctx(req, { error: error.message }));
      sendError(res, 500, 'Failed to save attachment');
    }
  });
});

/**
 * GET /api/committee/:uni_id/welfare-tickets/:ticket_id/attachments/:attachment_id/file
 * Serves the file - only accessible to committee members with manage_welfare
 */
router.get(
  '/welfare-tickets/:ticket_id/attachments/:attachment_id/file',
  validate(AttachmentParams, 'params'),
  async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
    const { uni_id, ticket_id, attachment_id } = req.params;
    try {
      const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
      if (!canManage) return res.status(403).json({ error: 'No permission' });

      const result = await req.db.query(
        `SELECT stored_name, original_name, mime_type
         FROM welfare_ticket_attachment
         WHERE attachment_id = $1 AND ticket_id = $2 AND uni_id = $3`,
        [attachment_id, ticket_id, uni_id]
      );
      if (!result.rows[0]) return sendError(res, 404, 'Attachment not found');

      const { stored_name, original_name, mime_type } = result.rows[0];
      const filePath = path.join(attachmentsDir, stored_name);

      if (!fs.existsSync(filePath)) return sendError(res, 404, 'File not found on disk');

      res.setHeader('Content-Type', mime_type);
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(original_name)}"`);
      fs.createReadStream(filePath).pipe(res);
    } catch (error) {
      sendError(res, 500, 'Failed to serve file');
    }
  }
);

/**
 * DELETE /api/committee/:uni_id/welfare-tickets/:ticket_id/attachments/:attachment_id
 */
router.delete(
  '/welfare-tickets/:ticket_id/attachments/:attachment_id',
  validate(AttachmentParams, 'params'),
  async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
    const { uni_id, ticket_id, attachment_id } = req.params;
    try {
      const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
      if (!canManage) return res.status(403).json({ error: 'No permission' });

      const result = await req.db.query(
        `DELETE FROM welfare_ticket_attachment
         WHERE attachment_id = $1 AND ticket_id = $2 AND uni_id = $3
         RETURNING stored_name`,
        [attachment_id, ticket_id, uni_id]
      );
      if (!result.rows[0]) return sendError(res, 404, 'Attachment not found');

      const filePath = path.join(attachmentsDir, result.rows[0].stored_name);
      fs.unlink(filePath, () => {});

      logger.info('welfare.attachment.deleted', ctx(req, { attachmentId: attachment_id, ticketId: ticket_id }));
      res.json({ message: 'Attachment deleted' });
    } catch (error) {
      sendError(res, 500, 'Failed to delete attachment');
    }
  }
);

// ============================================================================
// Welfare subject profiles
// ============================================================================

/**
 * GET /api/committee/:uni_id/welfare-subject-profiles
 */
router.get('/welfare-subject-profiles', validate(UniParam, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `SELECT sp.*,
              u.display_name AS linked_user_display_name,
              COALESCE(u.username, sp.pending_linked_username) AS linked_username,
              (sp.linked_user_id IS NOT NULL) AS is_registered,
              COUNT(wtp.ticket_id)::int AS ticket_count
       FROM welfare_subject_profile sp
       LEFT JOIN "User" u ON sp.linked_user_id = u.user_id
       LEFT JOIN welfare_ticket_profile wtp ON wtp.profile_id = sp.profile_id
       WHERE sp.uni_id = $1
       GROUP BY sp.profile_id, u.display_name, u.username
       ORDER BY sp.display_name ASC`,
      [uni_id]
    );
    res.json({ profiles: result.rows });
  } catch (error) {
    logger.error('welfare.profile.list_failed', ctx(req, { error: error.message }));
    sendError(res, 500, 'Failed to fetch profiles');
  }
});

/**
 * POST /api/committee/:uni_id/welfare-subject-profiles
 */
router.post('/welfare-subject-profiles', validate(UniParam, 'params'), validate(ProfileBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { display_name, real_name, student_id, linked_username, aliases, notes } = req.body;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    let linkedUserId = null;
    let pendingLinkedUsername = null;
    if (linked_username) {
      const userRow = await req.db.query(
        `SELECT user_id FROM "User"
         WHERE username = $1 AND uni_id = $2 AND is_deleted = FALSE LIMIT 1`,
        [linked_username.trim(), uni_id]
      );
      if (userRow.rows[0]) {
        linkedUserId = userRow.rows[0].user_id;
      } else {
        pendingLinkedUsername = linked_username.trim();
      }
    }

    const result = await req.db.query(
      `INSERT INTO welfare_subject_profile
         (uni_id, display_name, real_name, student_id, linked_user_id, pending_linked_username, aliases, notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [uni_id, display_name, real_name || null, student_id || null, linkedUserId, pendingLinkedUsername, aliases || null, notes || null, req.session.userId]
    );
    logger.info('welfare.profile.created', ctx(req, { profileId: result.rows[0].profile_id, uniId: uni_id }));
    res.status(201).json({ profile: result.rows[0] });
  } catch (error) {
    logger.error('welfare.profile.create_failed', ctx(req, { error: error.message }));
    sendError(res, 500, 'Failed to create profile');
  }
});

/**
 * PATCH /api/committee/:uni_id/welfare-subject-profiles/:profile_id
 */
router.patch('/welfare-subject-profiles/:profile_id', validate(ProfileParams, 'params'), validate(ProfileBody.partial()), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, profile_id } = req.params;
  const { display_name, real_name, student_id, linked_username, aliases, notes } = req.body;
  const hasLinkedUsername = Object.prototype.hasOwnProperty.call(req.body, 'linked_username');
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    let linkedUserId = undefined;
    let pendingLinkedUsername = undefined;
    if (hasLinkedUsername) {
      if (!linked_username) {
        linkedUserId = null;
        pendingLinkedUsername = null;
      } else {
        const userRow = await req.db.query(
          `SELECT user_id FROM "User"
           WHERE username = $1 AND uni_id = $2 AND is_deleted = FALSE LIMIT 1`,
          [linked_username.trim(), uni_id]
        );
        if (userRow.rows[0]) {
          linkedUserId = userRow.rows[0].user_id;
          pendingLinkedUsername = null;
        } else {
          linkedUserId = null;
          pendingLinkedUsername = linked_username.trim();
        }
      }
    }

    const result = await req.db.query(
      `UPDATE welfare_subject_profile
       SET display_name            = COALESCE($1, display_name),
           real_name               = COALESCE($2, real_name),
           student_id          = COALESCE($3, student_id),
           linked_user_id          = CASE WHEN $4 THEN $5::integer ELSE linked_user_id END,
           pending_linked_username = CASE WHEN $4 THEN $6 ELSE pending_linked_username END,
           aliases                 = COALESCE($7, aliases),
           notes                   = COALESCE($8, notes),
           updated_at              = NOW()
       WHERE profile_id = $9 AND uni_id = $10
       RETURNING *`,
      [
        display_name || null,
        real_name ?? null,
        student_id ?? null,
        hasLinkedUsername,
        linkedUserId ?? null,
        pendingLinkedUsername ?? null,
        aliases ?? null,
        notes ?? null,
        profile_id,
        uni_id,
      ]
    );
    if (!result.rows[0]) return sendError(res, 404, 'Profile not found');
    res.json({ profile: result.rows[0] });
  } catch (error) {
    sendError(res, 500, 'Failed to update profile');
  }
});

/**
 * DELETE /api/committee/:uni_id/welfare-subject-profiles/:profile_id
 */
router.delete('/welfare-subject-profiles/:profile_id', validate(ProfileParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, profile_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `DELETE FROM welfare_subject_profile WHERE profile_id = $1 AND uni_id = $2 RETURNING profile_id`,
      [profile_id, uni_id]
    );
    if (!result.rows[0]) return sendError(res, 404, 'Profile not found');

    logger.info('welfare.profile.deleted', ctx(req, { profileId: profile_id, uniId: uni_id }));
    res.json({ message: 'Profile deleted' });
  } catch (error) {
    sendError(res, 500, 'Failed to delete profile');
  }
});

/**
 * GET /api/committee/:uni_id/welfare-subject-profiles/:profile_id/tickets
 */
router.get('/welfare-subject-profiles/:profile_id/tickets', validate(ProfileParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, profile_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `SELECT wt.*,
              ua.display_name AS assigned_display_name,
              (SELECT json_agg(json_build_object('profile_id', sp2.profile_id, 'display_name', sp2.display_name)
                               ORDER BY sp2.display_name)
               FROM welfare_ticket_profile wtp2
               JOIN welfare_subject_profile sp2 ON sp2.profile_id = wtp2.profile_id
               WHERE wtp2.ticket_id = wt.ticket_id) AS linked_profiles
       FROM welfare_ticket wt
       JOIN welfare_ticket_profile wtp ON wtp.ticket_id = wt.ticket_id
       LEFT JOIN "User" ua ON wt.assigned_to = ua.user_id
       WHERE wtp.profile_id = $1 AND wt.uni_id = $2
       ORDER BY wt.created_at DESC`,
      [profile_id, uni_id]
    );
    res.json({ tickets: result.rows });
  } catch (error) {
    sendError(res, 500, 'Failed to fetch profile tickets');
  }
});

/**
 * GET /api/committee/:uni_id/welfare-subject-profiles/:profile_id/evidence
 * All attachments from all tickets linked to this profile, with ticket context.
 */
router.get('/welfare-subject-profiles/:profile_id/evidence', validate(ProfileParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, profile_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
    if (!canManage) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `SELECT wta.attachment_id, wta.ticket_id, wta.original_name, wta.mime_type,
              wta.file_size, wta.created_at,
              u.display_name AS uploader_name,
              wt.ticket_ref, wt.subject AS ticket_subject
       FROM welfare_ticket_attachment wta
       JOIN welfare_ticket wt ON wta.ticket_id = wt.ticket_id
       JOIN welfare_ticket_profile wtp ON wtp.ticket_id = wt.ticket_id
       LEFT JOIN "User" u ON wta.uploaded_by = u.user_id
       WHERE wtp.profile_id = $1 AND wt.uni_id = $2
       ORDER BY wt.created_at DESC, wta.created_at ASC`,
      [profile_id, uni_id]
    );
    res.json({ attachments: result.rows });
  } catch (error) {
    sendError(res, 500, 'Failed to fetch profile evidence');
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets/:ticket_id/create-thread
 * Create a Discord forum thread for an existing welfare ticket.
 * Requires the university to have a welfare_forum_channel_id configured.
 */
router.post('/welfare-tickets/:ticket_id/create-thread', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
  if (!canManage) return res.status(403).json({ error: 'No permission' });

  try {
    // Fetch ticket + university info together
    const [ticketRes, uniRes] = await Promise.all([
      req.db.query(
        `SELECT ticket_id, ticket_ref, subject, description, discord_thread_id
         FROM welfare_ticket WHERE ticket_id = $1 AND uni_id = $2`,
        [ticket_id, uni_id]
      ),
      req.db.query(
        `SELECT welfare_forum_channel_id, discord_guild_id, committee_guild_id
         FROM university WHERE uni_id = $1`,
        [uni_id]
      ),
    ]);

    if (!ticketRes.rows.length) return sendError(res, 404, 'Ticket not found');
    const ticket = ticketRes.rows[0];
    const uni = uniRes.rows[0];

    if (ticket.discord_thread_id) {
      return sendError(res, 409, 'This ticket already has a Discord thread linked');
    }
    if (!uni?.welfare_forum_channel_id) {
      return sendError(res, 400, 'No welfare forum channel configured in Discord Settings');
    }

    const botClient = req.app.locals.discordBot?.client;
    if (!botClient) return sendError(res, 503, 'Discord bot is unavailable');

    const channel = botClient.channels.cache.get(uni.welfare_forum_channel_id);
    if (!channel) {
      return sendError(res, 400, 'Welfare forum channel not found - make sure the bot is in the correct server');
    }

    const thread = await channel.threads.create({
      name: ticket.subject.slice(0, 100),
      message: {
        content: `**${ticket.ticket_ref}** - ${ticket.subject}\n\n${ticket.description.slice(0, 1800)}`,
      },
    });

    await req.db.query(
      `UPDATE welfare_ticket SET discord_thread_id = $1, discord_guild_id = $2, updated_at = NOW()
       WHERE ticket_id = $3`,
      [thread.id, thread.guildId, ticket_id]
    );

    logger.info('welfare.thread.created', ctx(req, { category: 'welfare', ticketId: ticket_id, threadId: thread.id }));
    res.json({ discord_thread_id: thread.id, discord_guild_id: thread.guildId });
  } catch (error) {
    logger.error('welfare.thread.create_failed', ctx(req, { category: 'welfare', ticketId: ticket_id, error: error?.message }));
    sendError(res, 500, 'Failed to create Discord thread');
  }
});

export default router;
