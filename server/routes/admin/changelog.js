/**
 * Admin Changelog Routes
 * Platform changelog entry management
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router();

const ChangelogBody = z.object({
  version: z.string().min(1).max(50),
  title: z.string().min(1).max(200),
  content: z.string().min(1),
});

const ChangelogIdParams = z.object({ changelog_id: z.coerce.number().int().positive() });

// Helper function to get client IP address
const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    req.ip;
};

/**
 * GET /api/admin/changelog
 * List all changelog entries (admin view, includes publisher info).
 */
router.get('/changelog', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT c.changelog_id, c.version, c.title, c.content, c.created_at,
              u.username AS published_by_username
       FROM platform_changelog c
       LEFT JOIN "User" u ON u.user_id = c.published_by
       ORDER BY c.created_at DESC`,
    );
    res.json({ entries: result.rows });
  } catch (error) {
    logger.error('admin.changelog.list_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to fetch changelog');
  }
});

/**
 * POST /api/admin/changelog
 * Publish a new changelog entry and notify all active users.
 */
router.post('/changelog', validate(ChangelogBody), async (req, res) => {
  const { version, title, content } = req.body;
  try {
    const insertResult = await req.db.query(
      `INSERT INTO platform_changelog (version, title, content, published_by)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [version, title, content, req.adminUser.userId],
    );
    const entry = insertResult.rows[0];

    // Notify every active user with a direct link to this version's entry
    await req.db.query(
      `INSERT INTO notification (user_id, notification_type, title, body, link_url)
       SELECT user_id,
              'platform_update',
              $1,
              $2,
              $3
       FROM "User"
       WHERE is_deleted = FALSE`,
      [`Platform Update ${version}`, title, `/about?tab=changelog&v=${encodeURIComponent(version)}`],
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'changelog_published',
      actionDetails: { version, title, changelog_id: entry.changelog_id },
      ipAddress: getClientIp(req),
    });

    // Fire-and-forget: post patch notes embed to configured Discord channel
    (async () => {
      try {
        const [chanCfg, fmtCfg, pingSetting] = await Promise.all([
          req.db.query(`SELECT value FROM platform_config WHERE key = 'patch_notes_channel_id'`),
          req.db.query(`SELECT value FROM platform_config WHERE key = 'patch_notes_format'`),
          req.db.query(`SELECT value FROM platform_config WHERE key = 'patch_notes_ping'`),
        ]);
        const channelId = chanCfg.rows[0]?.value;
        if (!channelId) return;

        const discordClient = req.app.locals.discordBot?.client;
        if (!discordClient) return;

        const channel = await discordClient.channels.fetch(channelId).catch(() => null);
        if (!channel?.isTextBased()) return;

        const platformUrl = process.env.PLATFORM_URL || 'https://esportsunihub.com';
        const changelogUrl = `${platformUrl}/about?tab=changelog&v=${encodeURIComponent(version)}`;
        const useEmbed = (fmtCfg.rows[0]?.value || 'embed') !== 'plain';
        const pingValue = pingSetting.rows[0]?.value || 'everyone';
        // 'everyone' → @everyone, 'none' → no ping, anything else is a role ID
        const pingStr = pingValue === 'everyone' ? '@everyone'
          : pingValue === 'none' ? ''
          : `<@&${pingValue}>`;

        if (useEmbed) {
          // Parse Markdown content into embed fields (one per ### heading)
          const fields = [];
          let preamble = '';
          let current = null;
          for (const line of content.split('\n')) {
            const h = line.match(/^#{1,3}\s+(.+)/);
            if (h) {
              if (current) fields.push(current);
              current = { name: h[1].trim(), lines: [] };
            } else if (current) {
              if (line.trim()) current.lines.push(line);
            } else if (line.trim()) {
              preamble += line + '\n';
            }
          }
          if (current) fields.push(current);

          await channel.send({
            content: pingStr || undefined,
            embeds: [{
              title: `${version}: ${title}`,
              url: changelogUrl,
              color: 0x6366f1,
              description: preamble.trim() || undefined,
              fields: fields.map(f => ({
                name: f.name,
                value: f.lines.join('\n').slice(0, 1024) || '...',
              })),
              timestamp: new Date().toISOString(),
            }],
          });
        } else {
          await channel.send(`${pingStr}\n**${version}: ${title}**\n\n${content}\n\nView online: ${changelogUrl}`);
        }
      } catch (err) {
        logger.error('admin.changelog.discord_notify_failed', { error: err.message });
      }
    })();

    res.status(201).json({ entry });
  } catch (error) {
    logger.error('admin.changelog.publish_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to publish changelog');
  }
});

/**
 * PUT /api/admin/changelog/:changelog_id
 * Update an existing changelog entry (version, title, content).
 */
router.put('/changelog/:changelog_id', validate(ChangelogIdParams, 'params'), validate(ChangelogBody), async (req, res) => {
  const { changelog_id } = req.params;
  const { version, title, content } = req.body;
  try {
    const result = await req.db.query(
      `UPDATE platform_changelog SET version = $1, title = $2, content = $3
       WHERE changelog_id = $4
       RETURNING changelog_id, version, title, content, created_at`,
      [version, title, content, changelog_id],
    );
    if (result.rowCount === 0) return sendError(res, 404, 'Entry not found');

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'changelog_updated',
      actionDetails: { changelog_id: Number(changelog_id), version, title },
      ipAddress: getClientIp(req),
    });

    res.json({ entry: result.rows[0] });
  } catch (error) {
    logger.error('admin.changelog.update_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to update changelog entry');
  }
});

/**
 * DELETE /api/admin/changelog/:changelog_id
 */
router.delete('/changelog/:changelog_id', validate(ChangelogIdParams, 'params'), async (req, res) => {
  const { changelog_id } = req.params;
  try {
    const result = await req.db.query(
      `DELETE FROM platform_changelog WHERE changelog_id = $1 RETURNING version`,
      [changelog_id],
    );
    if (result.rowCount === 0) return sendError(res, 404, 'Entry not found');

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'changelog_deleted',
      actionDetails: { changelog_id: Number(changelog_id), version: result.rows[0].version },
      ipAddress: getClientIp(req),
    });

    res.json({ success: true });
  } catch (error) {
    logger.error('admin.changelog.delete_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to delete changelog entry');
  }
});

export default router;
