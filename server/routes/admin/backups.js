/**
 * Admin Backups Routes
 * Backup CRUD, disk status, trigger backup, download, delete
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import path from 'path';
import os from 'node:os';
import { statfs, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { runBackup } from '../../utils/backup.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router();

const BackupIdParams = z.object({ id: z.coerce.number().int().positive() });
const TriggerBackupBody = z.object({});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKUPS_DIR = process.env.BACKUPS_DIR
  || path.resolve(__dirname, '../../backups');

/**
 * GET /api/admin/backups
 * List all backup files.
 */
router.get('/backups', async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT * FROM backup_file ORDER BY created_at DESC LIMIT 100'
    );
    res.json({ backups: result.rows, total: result.rowCount });
  } catch (err) {
    logger.error('[admin/backups] fetch error', { error: err.message });
    sendError(res, 500, err.message);
  }
});

/**
 * GET /api/admin/backups/disk-status
 * Check available disk space in the backups directory.
 */
router.get('/backups/disk-status', async (req, res) => {
  try {
    const stats = await statfs(BACKUPS_DIR);
    const available_bytes = stats.bfree * stats.bsize;
    const LOW_SPACE_MB = 500;
    res.json({
      available_bytes,
      available_mb: Math.floor(available_bytes / (1024 * 1024)),
      low_space: available_bytes < LOW_SPACE_MB * 1024 * 1024,
      threshold_mb: LOW_SPACE_MB,
    });
  } catch (err) {
    logger.error('[admin/backups] disk-status error', { error: err.message });
    sendError(res, 500, err.message);
  }
});

/**
 * POST /api/admin/backups/trigger
 * Manually trigger a new database backup.
 */
router.post('/backups/trigger', validate(TriggerBackupBody), async (req, res) => {
  try {
    const existing = await req.db.query(
      "SELECT id FROM backup_file WHERE status = 'in_progress'"
    );
    if (existing.rows.length > 0) {
      return sendError(res, 409, 'A backup is already in progress');
    }

    const databaseUrl = process.env.DATABASE_URL || process.env.TEST_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is not configured');
    }

    let dbName = 'unknown';
    try {
      dbName = new URL(databaseUrl).pathname.slice(1);
    } catch (_) {
      // Fallback for non-standard connection strings
    }

    const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
    const filename = `manual_${timestamp}.sql.gz`;
    const filePath = path.join(BACKUPS_DIR, filename);

    const row = await req.db.query(
      `INSERT INTO backup_file (filename, file_path, type, status, triggered_by_user_id, database_name)
       VALUES ($1, $2, 'manual', 'in_progress', $3, $4) RETURNING *`,
      [filename, filePath, req.adminUser.userId, dbName]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'trigger_backup',
      actionDetails: { backup_id: row.rows[0].id, filename },
    });

    res.status(202).json({ backup: row.rows[0] });

    // Background execution - fire and forget
    runBackup(req.db, 'manual', req.adminUser.userId, row.rows[0].id)
      .catch((err) => {
        logger.error('[admin/backups] Manual backup failed', { error: err.message, backup_id: row.rows[0].id });
      });
  } catch (err) {
    logger.error('[admin/backups] trigger error', { error: err.message });
    return sendError(res, 500, err.message);
  }
});

/**
 * GET /api/admin/backups/:id/download
 * Download a completed backup file.
 */
router.get('/backups/:id/download', validate(BackupIdParams, 'params'), async (req, res) => {
  try {
    const result = await req.db.query(
      "SELECT * FROM backup_file WHERE id = $1 AND status = 'completed'",
      [req.params.id]
    );
    if (!result.rows[0]) {
      return sendError(res, 404, 'Backup not found or not completed');
    }
    const { file_path, filename } = result.rows[0];
    const safePath = path.resolve(BACKUPS_DIR, path.basename(file_path));
    if (!safePath.startsWith(path.resolve(BACKUPS_DIR))) {
      return sendError(res, 400, 'Invalid backup path');
    }
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'download_backup',
      actionDetails: { backup_id: Number(req.params.id), filename },
    });
    res.download(safePath, filename);
  } catch (err) {
    logger.error('[admin/backups] download error', { error: err.message });
    return sendError(res, 500, err.message);
  }
});

/**
 * DELETE /api/admin/backups/:id
 * Delete a backup record and its associated file.
 */
router.delete('/backups/:id', validate(BackupIdParams, 'params'), async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT * FROM backup_file WHERE id = $1',
      [req.params.id]
    );
    if (!result.rows[0]) {
      return sendError(res, 404, 'Backup not found');
    }
    const { file_path, filename } = result.rows[0];

    // Delete file from disk (ignore if already gone)
    try {
      await unlink(file_path);
    } catch (unlinkErr) {
      if (unlinkErr.code !== 'ENOENT') {
        logger.warn('[admin/backups] Could not delete backup file', { error: unlinkErr.message, file_path });
      }
    }

    await req.db.query('DELETE FROM backup_file WHERE id = $1', [req.params.id]);

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_backup',
      actionDetails: { backup_id: Number(req.params.id), filename },
    });

    return res.json({ success: true });
  } catch (err) {
    logger.error('[admin/backups] delete error', { error: err.message });
    return sendError(res, 500, err.message);
  }
});

export default router;
