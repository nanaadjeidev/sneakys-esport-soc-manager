/**
 * Admin Support Server Routes
 * Support server management, member sync, configuration, and server stats
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import os from 'node:os';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router();

const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
const GameIdParams = z.object({ game_id: z.coerce.number().int().positive() });

const SupportServerBody = z.object({
  support_server_id: z.string().min(1).optional(),
  support_server_invite: z.string().url().or(z.string().length(0)).optional().nullable(),
  patch_notes_channel_id: z.string().max(30).optional().nullable(),
  patch_notes_format: z.enum(['embed', 'plain']).optional(),
  patch_notes_ping: z.string().max(30).optional().nullable(),
  support_server_name: z.string().max(100).optional().nullable(),
  support_server_committee_role_id: z.string().optional().nullable(),
  support_server_admin_role_id: z.string().optional().nullable(),
  support_server_president_role_id: z.string().optional().nullable(),
  support_server_scrim_roles_channel_id: z.string().optional().nullable(),
  support_server_scrims_channel_id: z.string().optional().nullable(),
});

const GameDiscordRoleBody = z.object({
  discord_role_id: z.string().optional().nullable(),
});

const UniSupportRoleBody = z.object({
  support_server_role_id: z.string().optional().nullable(),
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKUPS_DIR = process.env.BACKUPS_DIR
  || path.resolve(__dirname, '../../backups');

// Helper function to get client IP address
const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    req.ip;
};

/**
 * GET /api/admin/server-stats
 * Returns Node.js process metrics, OS stats, disk usage, and backup folder stats.
 */
router.get('/server-stats', async (req, res) => {
  try {
    // Process uptime
    const uptimeSec = process.uptime();
    const d = Math.floor(uptimeSec / 86400);
    const h = Math.floor((uptimeSec % 86400) / 3600);
    const m = Math.floor((uptimeSec % 3600) / 60);
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    parts.push(`${m}m`);
    const uptime_human = parts.join(' ');

    // Memory
    const { heapUsed, heapTotal, rss } = process.memoryUsage();

    // CPU load averages
    const [load_1, load_5, load_15] = os.loadavg();

    // Disk - statfs on the server directory (same partition as backups)
    const { statfs } = await import('node:fs/promises');
    const diskStats = await statfs(path.resolve(__dirname, '../..'));
    const disk_total = diskStats.blocks * diskStats.bsize;
    const disk_free = diskStats.bfree * diskStats.bsize;

    // Backup folder size - readdir + stat loop (no du CLI)
    let backup_size = 0;
    let backup_count = 0;
    try {
      const { readdir, stat } = await import('node:fs/promises');
      const entries = await readdir(BACKUPS_DIR);
      for (const f of entries) {
        const s = await stat(path.join(BACKUPS_DIR, f));
        if (s.isFile()) { backup_size += s.size; backup_count++; }
      }
    } catch {
      // BACKUPS_DIR may not exist yet - silently handle
    }

    // Docker detection - /.dockerenv file check only (no subprocess)
    let docker = null;
    try {
      const { access } = await import('node:fs/promises');
      await access('/.dockerenv');
      docker = { available: true, detection_method: 'dockerenv_file' };
    } catch {
      // Not in Docker - omit section
    }

    logger.info('admin.server-stats.read', ctx(req, {}));

    res.json({
      process: {
        uptime_seconds: uptimeSec,
        uptime_human,
        node_version: process.version,
        platform: os.platform(),
        arch: os.arch(),
      },
      memory: {
        heap_used_bytes: heapUsed,
        heap_total_bytes: heapTotal,
        rss_bytes: rss,
      },
      cpu: { load_1, load_5, load_15 },
      disk: {
        total_bytes: disk_total,
        free_bytes: disk_free,
        used_bytes: disk_total - disk_free,
      },
      backups: {
        folder_size_bytes: backup_size,
        file_count: backup_count,
      },
      docker,
    });
  } catch (err) {
    logger.error('admin.server-stats.error', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to retrieve server stats');
  }
});

/**
 * GET /api/admin/support-server
 * Returns current support server configuration from platform_config.
 */
router.get('/support-server', async (req, res) => {
  try {
    const [configRes, unisRes] = await Promise.all([
      req.db.query(
        `SELECT key, value FROM platform_config
         WHERE key IN (
           'support_server_id',
           'support_server_invite',
           'support_server_name',
           'support_server_committee_role_id',
           'support_server_admin_role_id',
           'support_server_president_role_id',
           'support_server_scrim_roles_channel_id',
           'support_server_scrims_channel_id',
           'patch_notes_channel_id',
           'patch_notes_format',
           'patch_notes_ping'
         )`
      ),
      req.db.query(
        `SELECT u.uni_id, u.uni_name, u.url_slug, u.logo_url, u.support_server_role_id,
                upc.accent_color
         FROM university u
         LEFT JOIN universitypageconfig upc ON upc.uni_id = u.uni_id
         WHERE u.is_hidden = FALSE OR u.is_hidden IS NULL
         ORDER BY u.uni_name ASC`
      ),
    ]);

    // Games query uses migration-134 column - degrade gracefully if not yet applied
    let gamesRows = [];
    try {
      const gamesRes = await req.db.query(
        `SELECT game_id, game_name, image_url, discord_role_id
         FROM game ORDER BY game_name ASC`
      );
      gamesRows = gamesRes.rows;
    } catch {
      // Migration 134 not yet applied - return games without discord_role_id
      try {
        const gamesRes = await req.db.query(
          `SELECT game_id, game_name, image_url, NULL::text AS discord_role_id
           FROM game ORDER BY game_name ASC`
        );
        gamesRows = gamesRes.rows;
      } catch { /* ignore */ }
    }

    const config = {};
    for (const row of configRes.rows) config[row.key] = row.value;

    res.json({
      support_server_id: config['support_server_id'] || null,
      support_server_invite: config['support_server_invite'] || null,
      support_server_name: config['support_server_name'] || null,
      support_server_committee_role_id: config['support_server_committee_role_id'] || null,
      support_server_admin_role_id: config['support_server_admin_role_id'] || null,
      support_server_president_role_id: config['support_server_president_role_id'] || null,
      support_server_scrim_roles_channel_id: config['support_server_scrim_roles_channel_id'] || null,
      support_server_scrims_channel_id: config['support_server_scrims_channel_id'] || null,
      patch_notes_channel_id: config['patch_notes_channel_id'] || null,
      patch_notes_format: config['patch_notes_format'] || 'embed',
      patch_notes_ping: config['patch_notes_ping'] || 'everyone',
      universities: unisRes.rows,
      games: gamesRows,
    });
  } catch (err) {
    logger.error('admin.support-server.get_failed', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to load support server config');
  }
});

/**
 * PUT /api/admin/support-server
 * Update support server configuration keys.
 */
router.put('/support-server', validate(SupportServerBody), async (req, res) => {
  const keys = [
    'support_server_id',
    'support_server_invite',
    'support_server_name',
    'support_server_committee_role_id',
    'support_server_admin_role_id',
    'support_server_president_role_id',
    'support_server_scrim_roles_channel_id',
    'support_server_scrims_channel_id',
    'patch_notes_channel_id',
    'patch_notes_format',
    'patch_notes_ping',
  ];

  try {
    for (const key of keys) {
      if (req.body[key] !== undefined) {
        const val = req.body[key] === '' ? null : req.body[key];
        if (val === null) {
          await req.db.query('DELETE FROM platform_config WHERE key = $1', [key]);
        } else {
          await req.db.query(
            `INSERT INTO platform_config (key, value) VALUES ($1, $2)
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
            [key, val]
          );
        }
      }
    }

    // Invalidate bot config cache if bot is running
    try {
      const bot = req.app.get('discordBot');
      bot?.getFeature?.('supportServerSync')?.invalidateConfig?.();
    } catch {
      // Bot may not be running - non-fatal
    }

    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'support_server_config_updated', actionDetails: { fields: Object.keys(req.body) } });
    logger.info('admin.support-server.updated', ctx(req, {}));
    res.json({ ok: true });
  } catch (err) {
    logger.error('admin.support-server.update_failed', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to update support server config');
  }
});

/**
 * PUT /api/admin/support-server/university/:uni_id/role
 * Set the support server Discord role ID for a specific university.
 */
router.put(
  '/support-server/university/:uni_id/role',
  validate(UniIdParams, 'params'),
  validate(UniSupportRoleBody),
  async (req, res) => {
    const { uni_id } = req.params;
    const { support_server_role_id } = req.body;
    try {
      await req.db.query(
        `UPDATE university SET support_server_role_id = $1 WHERE uni_id = $2`,
        [support_server_role_id || null, uni_id]
      );
      await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'university_support_role_updated', targetUniId: Number(uni_id), actionDetails: { support_server_role_id } });
      res.json({ ok: true });
    } catch (err) {
      logger.error('admin.support-server.uni-role-update_failed', ctx(req, { error: err.message }));
      sendError(res, 500, 'Failed to update university support server role');
    }
  }
);

/**
 * POST /api/admin/support-server/university/:uni_id/create-role
 * Auto-create a Discord role in the support server for a university,
 * using their page builder accent colour if available.
 */
router.post(
  '/support-server/university/:uni_id/create-role',
  validate(UniIdParams, 'params'),
  async (req, res) => {
    const { uni_id } = req.params;
    try {
      const uniRes = await req.db.query(
        `SELECT u.uni_name, upc.accent_color
         FROM university u
         LEFT JOIN universitypageconfig upc ON upc.uni_id = u.uni_id
         WHERE u.uni_id = $1`,
        [uni_id]
      );
      if (!uniRes.rows.length) return sendError(res, 404, 'University not found');
      const { uni_name, accent_color } = uniRes.rows[0];

      const bot = req.app.locals.discordBot;
      const sync = bot?.getFeature?.('supportServerSync');
      if (!sync) return sendError(res, 503, 'Discord bot is not available');

      const roleId = await sync.createUniversityRole(parseInt(uni_id), uni_name, accent_color);
      if (!roleId) return sendError(res, 502, 'Failed to create Discord role - check bot permissions and support server config');

      await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'university_support_role_created', targetUniId: Number(uni_id), actionDetails: { role_id: roleId } });
      logger.info('admin.support-server.role-created', ctx(req, { uni_id, role_id: roleId }));
      res.json({ role_id: roleId });
    } catch (err) {
      logger.error('admin.support-server.create-role_failed', ctx(req, { error: err.message }));
      sendError(res, 500, 'Failed to create university Discord role');
    }
  }
);

/**
 * PUT /api/admin/support-server/game/:game_id/role
 * Set the Discord ping role ID for a specific game (used in the scrim roles channel).
 */
router.put(
  '/support-server/game/:game_id/role',
  validate(GameIdParams, 'params'),
  validate(GameDiscordRoleBody),
  async (req, res) => {
    const { game_id } = req.params;
    const { discord_role_id } = req.body;
    try {
      await req.db.query(
        `UPDATE game SET discord_role_id = $1 WHERE game_id = $2`,
        [discord_role_id || null, game_id]
      );
      await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'game_discord_role_updated', actionDetails: { game_id, discord_role_id } });
      res.json({ ok: true });
    } catch (err) {
      logger.error('admin.support-server.game-role-update_failed', ctx(req, { error: err.message }));
      sendError(res, 500, 'Failed to update game Discord role');
    }
  }
);

/**
 * POST /api/admin/support-server/games/create-all-roles
 * Auto-create a Discord role in the support server for every game that lacks one.
 */
router.post('/support-server/games/create-all-roles', async (req, res) => {
  const bot = req.app.locals.discordBot;
  if (!bot) return sendError(res, 503, 'Discord bot is not available');

  try {
    const cfgRes = await req.db.query(
      `SELECT value FROM platform_config WHERE key = 'support_server_id'`
    );
    const supportServerId = cfgRes.rows[0]?.value;
    if (!supportServerId) return sendError(res, 400, 'support_server_id not configured');

    const guild = await bot.client.guilds.fetch(supportServerId).catch(() => null);
    if (!guild) return sendError(res, 502, 'Support server not found - check bot permissions');

    const gamesRes = await req.db.query(
      `SELECT game_id, game_name FROM game WHERE discord_role_id IS NULL ORDER BY game_name ASC`
    );

    const created = [];
    const failed = [];
    for (const game of gamesRes.rows) {
      try {
        const role = await guild.roles.create({
          name: game.game_name,
          reason: `Auto-created scrim ping role for game: ${game.game_name}`,
        });
        await req.db.query(
          `UPDATE game SET discord_role_id = $1 WHERE game_id = $2`,
          [role.id, game.game_id]
        );
        created.push({ game_id: game.game_id, game_name: game.game_name, role_id: role.id });
      } catch (err) {
        failed.push({ game_id: game.game_id, game_name: game.game_name, error: err.message });
      }
    }

    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'game_roles_bulk_created', actionDetails: { created: created.length, failed: failed.length } });
    logger.info('admin.support-server.game-roles-bulk-created', ctx(req, { created: created.length }));
    res.json({ ok: true, created, failed });
  } catch (err) {
    logger.error('admin.support-server.create-all-game-roles_failed', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to create game roles');
  }
});

/**
 * POST /api/admin/support-server/sync-all
 * Manually trigger a full role sync for all current support server members.
 */
router.post('/support-server/sync-all', async (req, res) => {
  const sync = req.app.locals.discordBot?.getFeature?.('supportServerSync');
  if (!sync) return sendError(res, 503, 'Discord bot is not available');

  try {
    const count = await sync.syncAllSupportServerMembers();
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'support_server_sync_all', actionDetails: { members_synced: count } });
    logger.info('admin.support-server.sync-all', ctx(req, { members_synced: count }));
    res.json({ ok: true, members_synced: count });
  } catch (err) {
    logger.error('admin.support-server.sync-all_failed', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to sync support server members');
  }
});

/**
 * POST /api/admin/support-server/post-scrim-roles
 * Post (or refresh) the scrim ping roles message in the configured channel.
 */
router.post('/support-server/post-scrim-roles', async (req, res) => {
  const scrimRoles = req.app.locals.discordBot?.getFeature?.('scrimRoles');
  if (!scrimRoles) return sendError(res, 503, 'Discord bot is not available');

  try {
    const messageId = await scrimRoles.postOrRefreshRolesMessage(req.db);
    if (!messageId) return sendError(res, 502, 'Failed to post scrim roles message - check bot permissions and channel config');
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'scrim_roles_message_posted', actionDetails: { message_id: messageId } });
    logger.info('admin.support-server.post-scrim-roles', ctx(req, { message_id: messageId }));
    res.json({ ok: true, message_id: messageId });
  } catch (err) {
    logger.error('admin.support-server.post-scrim-roles_failed', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to post scrim roles message');
  }
});

export default router;
