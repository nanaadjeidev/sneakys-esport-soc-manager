/**
 * Society Mail Routes
 *
 * Committee-to-committee messaging between universities.
 * All committee members of a university share one inbox.
 * Mounted via server/routes/committee.js at /:uni_id
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { sanitizeText } from '../../utils/sanitize.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendMailDiscordNotification } from '../../utils/auditLog.js';

const router = express.Router({ mergeParams: true });

const ComposeSchema = z.object({
  to_uni_id: z.number().int().positive(),
  subject: z.string().min(1).max(255).transform(s => sanitizeText(s)),
  body: z.string().min(1).max(10000).transform(s => sanitizeText(s)),
  reply_to_mail_id: z.number().int().positive().optional().nullable(),
  show_author: z.boolean().optional().default(true),
});

const BlockUpsertSchema = z.object({
  blocked_uni_id: z.number().int().positive(),
  block_messages: z.boolean(),
  block_notifications: z.boolean(),
});

/**
 * Middleware: require the user to be an active committee member of this university.
 */
async function requireCommitteeMember(req, res, next) {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const uniId = req.params.uni_id;
  try {
    const r = await req.db.query(
      `SELECT EXISTS (
         SELECT 1 FROM usercommitteerole ucr
         JOIN committeerole cr ON ucr.role_id = cr.role_id
         WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
       ) AS is_member`,
      [req.session.userId, uniId]
    );
    if (!r.rows[0].is_member) return res.status(403).json({ error: 'Not a committee member' });
    next();
  } catch (err) {
    logger.error(ctx(req, 'mail auth check error'), { err });
    res.status(500).json({ error: 'Auth check failed' });
  }
}

/**
 * GET /api/committee/:uni_id/mail/inbox
 * Returns all non-archived mail addressed to this university.
 */
router.get('/mail/inbox', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  try {
    const result = await req.db.query(
      `SELECT
         sm.mail_id,
         sm.from_uni_id,
         u_from.uni_name AS from_uni_name,
         u_from.logo_url AS from_logo_url,
         u_from.url_slug AS from_slug,
         sm.sent_by_user_id,
         usr.username AS sent_by_username,
         usr.display_name AS sent_by_display_name,
         usr.avatar_url AS sent_by_avatar_url,
         sm.subject,
         sm.body,
         sm.is_read,
         sm.read_at,
         sm.created_at,
         sm.reply_to_mail_id,
         parent.subject AS reply_to_subject,
         u_parent.uni_name AS reply_to_from_uni_name
       FROM society_mail sm
       JOIN university u_from ON u_from.uni_id = sm.from_uni_id
       LEFT JOIN "User" usr ON usr.user_id = sm.sent_by_user_id
       LEFT JOIN society_mail parent ON parent.mail_id = sm.reply_to_mail_id
       LEFT JOIN university u_parent ON u_parent.uni_id = parent.from_uni_id
       WHERE sm.to_uni_id = $1
         AND sm.is_archived_recipient = FALSE
       ORDER BY sm.created_at DESC
       LIMIT 200`,
      [uniId]
    );
    res.json({ mail: result.rows });
  } catch (err) {
    logger.error(ctx(req, 'mail inbox error'), { err });
    res.status(500).json({ error: 'Failed to fetch inbox' });
  }
});

/**
 * GET /api/committee/:uni_id/mail/sent
 * Returns all non-archived mail sent by this university.
 */
router.get('/mail/sent', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  try {
    const result = await req.db.query(
      `SELECT
         sm.mail_id,
         sm.to_uni_id,
         u_to.uni_name AS to_uni_name,
         u_to.logo_url AS to_logo_url,
         u_to.url_slug AS to_slug,
         sm.sent_by_user_id,
         usr.username AS sent_by_username,
         usr.display_name AS sent_by_display_name,
         usr.avatar_url AS sent_by_avatar_url,
         sm.subject,
         sm.body,
         sm.is_read,
         sm.created_at,
         sm.reply_to_mail_id,
         parent.subject AS reply_to_subject,
         u_parent.uni_name AS reply_to_from_uni_name
       FROM society_mail sm
       JOIN university u_to ON u_to.uni_id = sm.to_uni_id
       LEFT JOIN "User" usr ON usr.user_id = sm.sent_by_user_id
       LEFT JOIN society_mail parent ON parent.mail_id = sm.reply_to_mail_id
       LEFT JOIN university u_parent ON u_parent.uni_id = parent.from_uni_id
       WHERE sm.from_uni_id = $1
         AND sm.is_archived_sender = FALSE
       ORDER BY sm.created_at DESC
       LIMIT 200`,
      [uniId]
    );
    res.json({ mail: result.rows });
  } catch (err) {
    logger.error(ctx(req, 'mail sent error'), { err });
    res.status(500).json({ error: 'Failed to fetch sent mail' });
  }
});

/**
 * GET /api/committee/:uni_id/mail/unread-count
 * Returns count of unread inbox mail (for badge display).
 */
router.get('/mail/unread-count', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  try {
    const result = await req.db.query(
      `SELECT COUNT(*) AS count
       FROM society_mail
       WHERE to_uni_id = $1
         AND is_read = FALSE
         AND is_archived_recipient = FALSE`,
      [uniId]
    );
    res.json({ count: parseInt(result.rows[0].count) });
  } catch (err) {
    logger.error(ctx(req, 'mail unread count error'), { err });
    res.status(500).json({ error: 'Failed to fetch unread count' });
  }
});

/**
 * GET /api/committee/:uni_id/mail/universities
 * Returns a list of active universities to use as compose targets.
 */
router.get('/mail/universities', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  try {
    const result = await req.db.query(
      `SELECT uni_id, uni_name, society_name, logo_url, url_slug
       FROM university
       WHERE is_disabled = FALSE
         AND is_hidden = FALSE
         AND uni_id != $1
       ORDER BY uni_name ASC`,
      [uniId]
    );
    res.json({ universities: result.rows });
  } catch (err) {
    logger.error(ctx(req, 'mail universities error'), { err });
    res.status(500).json({ error: 'Failed to fetch universities' });
  }
});

/**
 * POST /api/committee/:uni_id/mail
 * Compose and send mail to another university.
 */
router.post('/mail', requireCommitteeMember, validate(ComposeSchema), async (req, res) => {
  const fromUniId = parseInt(req.params.uni_id);
  const { to_uni_id, subject, body, reply_to_mail_id, show_author } = req.body;
  const userId = req.session?.userId;
  const effectiveUserId = show_author !== false ? (userId || null) : null;

  if (to_uni_id === fromUniId) {
    return res.status(400).json({ error: 'Cannot send mail to your own society' });
  }

  try {
    const targetCheck = await req.db.query(
      'SELECT uni_id FROM university WHERE uni_id = $1 AND is_disabled = FALSE',
      [to_uni_id]
    );
    if (!targetCheck.rowCount) {
      return res.status(404).json({ error: 'Target university not found' });
    }

    // Check if the recipient has blocked this sender
    const blockCheck = await req.db.query(
      `SELECT block_messages FROM society_mail_blocks
       WHERE blocker_uni_id = $1 AND blocked_uni_id = $2 AND block_messages = TRUE`,
      [to_uni_id, fromUniId]
    );
    if (blockCheck.rowCount) {
      return res.status(403).json({ error: 'Unable to deliver message to this university' });
    }

    // Validate the parent mail belongs to a conversation this university is part of
    if (reply_to_mail_id) {
      const parentCheck = await req.db.query(
        'SELECT mail_id FROM society_mail WHERE mail_id = $1 AND (from_uni_id = $2 OR to_uni_id = $2)',
        [reply_to_mail_id, fromUniId]
      );
      if (!parentCheck.rowCount) {
        return res.status(400).json({ error: 'Invalid reply_to_mail_id' });
      }
    }

    const result = await req.db.query(
      `INSERT INTO society_mail (from_uni_id, to_uni_id, sent_by_user_id, subject, body, reply_to_mail_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING mail_id, created_at`,
      [fromUniId, to_uni_id, effectiveUserId, subject, body, reply_to_mail_id || null]
    );

    logger.info(ctx(req, 'society mail sent'), { fromUniId, to_uni_id, mailId: result.rows[0].mail_id, replyTo: reply_to_mail_id || null });

    // Fire-and-forget Discord notification to the recipient university
    const senderRes = await req.db.query(
      'SELECT uni_name, society_name, logo_url FROM university WHERE uni_id = $1',
      [fromUniId]
    );
    const sender = senderRes.rows[0];
    if (sender) {
      sendMailDiscordNotification(req.db, req.app.locals.discordBot?.client, to_uni_id, {
        fromUniId,
        fromUniName: sender.uni_name,
        fromSocietyName: sender.society_name,
        fromLogoUrl: sender.logo_url,
        subject,
        body,
      });
    }

    res.status(201).json({ mail_id: result.rows[0].mail_id, created_at: result.rows[0].created_at });
  } catch (err) {
    logger.error(ctx(req, 'send mail error'), { err });
    res.status(500).json({ error: 'Failed to send mail' });
  }
});

/**
 * PATCH /api/committee/:uni_id/mail/:mail_id/read
 * Mark an inbox message as read.
 */
router.patch('/mail/:mail_id/read', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  const mailId = parseInt(req.params.mail_id);
  const userId = req.session?.userId;

  try {
    const result = await req.db.query(
      `UPDATE society_mail
       SET is_read = TRUE, read_at = NOW(), read_by_user_id = $3
       WHERE mail_id = $1 AND to_uni_id = $2 AND is_read = FALSE
       RETURNING mail_id`,
      [mailId, uniId, userId || null]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Mail not found or already read' });
    res.json({ ok: true });
  } catch (err) {
    logger.error(ctx(req, 'mark read error'), { err });
    res.status(500).json({ error: 'Failed to mark as read' });
  }
});

/**
 * PATCH /api/committee/:uni_id/mail/:mail_id/archive
 * Archive a mail message (either as sender or recipient).
 */
router.patch('/mail/:mail_id/archive', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  const mailId = parseInt(req.params.mail_id);

  try {
    const check = await req.db.query(
      'SELECT from_uni_id, to_uni_id FROM society_mail WHERE mail_id = $1',
      [mailId]
    );
    if (!check.rowCount) return res.status(404).json({ error: 'Mail not found' });

    const { from_uni_id, to_uni_id } = check.rows[0];
    let updateSql;

    if (to_uni_id === uniId) {
      updateSql = 'UPDATE society_mail SET is_archived_recipient = TRUE WHERE mail_id = $1';
    } else if (from_uni_id === uniId) {
      updateSql = 'UPDATE society_mail SET is_archived_sender = TRUE WHERE mail_id = $1';
    } else {
      return res.status(403).json({ error: 'Forbidden' });
    }

    await req.db.query(updateSql, [mailId]);
    res.json({ ok: true });
  } catch (err) {
    logger.error(ctx(req, 'archive mail error'), { err });
    res.status(500).json({ error: 'Failed to archive mail' });
  }
});

/**
 * GET /api/committee/:uni_id/mail/blocks
 * Returns the list of universities this university has blocked.
 */
router.get('/mail/blocks', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  try {
    const result = await req.db.query(
      `SELECT smb.blocked_uni_id, u.uni_name, u.society_name, u.logo_url,
              smb.block_messages, smb.block_notifications, smb.created_at
       FROM society_mail_blocks smb
       JOIN university u ON u.uni_id = smb.blocked_uni_id
       WHERE smb.blocker_uni_id = $1
       ORDER BY u.uni_name ASC`,
      [uniId]
    );
    res.json({ blocks: result.rows });
  } catch (err) {
    logger.error(ctx(req, 'mail blocks list error'), { err });
    res.status(500).json({ error: 'Failed to fetch block list' });
  }
});

/**
 * POST /api/committee/:uni_id/mail/blocks
 * Create or update a block entry.
 */
router.post('/mail/blocks', requireCommitteeMember, validate(BlockUpsertSchema), async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  const { blocked_uni_id, block_messages, block_notifications } = req.body;

  if (blocked_uni_id === uniId) {
    return res.status(400).json({ error: 'Cannot block your own university' });
  }

  try {
    const targetCheck = await req.db.query(
      'SELECT uni_id FROM university WHERE uni_id = $1',
      [blocked_uni_id]
    );
    if (!targetCheck.rowCount) {
      return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      `INSERT INTO society_mail_blocks (blocker_uni_id, blocked_uni_id, block_messages, block_notifications)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (blocker_uni_id, blocked_uni_id)
       DO UPDATE SET block_messages = $3, block_notifications = $4`,
      [uniId, blocked_uni_id, block_messages, block_notifications]
    );

    logger.info(ctx(req, 'mail block upserted'), { uniId, blocked_uni_id, block_messages, block_notifications });
    res.json({ ok: true });
  } catch (err) {
    logger.error(ctx(req, 'mail block upsert error'), { err });
    res.status(500).json({ error: 'Failed to update block' });
  }
});

/**
 * DELETE /api/committee/:uni_id/mail/blocks/:blocked_uni_id
 * Remove a block entry entirely.
 */
router.delete('/mail/blocks/:blocked_uni_id', requireCommitteeMember, async (req, res) => {
  const uniId = parseInt(req.params.uni_id);
  const blockedUniId = parseInt(req.params.blocked_uni_id);

  try {
    const result = await req.db.query(
      `DELETE FROM society_mail_blocks
       WHERE blocker_uni_id = $1 AND blocked_uni_id = $2`,
      [uniId, blockedUniId]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Block not found' });

    logger.info(ctx(req, 'mail block removed'), { uniId, blockedUniId });
    res.json({ ok: true });
  } catch (err) {
    logger.error(ctx(req, 'mail block delete error'), { err });
    res.status(500).json({ error: 'Failed to remove block' });
  }
});

export default router;
