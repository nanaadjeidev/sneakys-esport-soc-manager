// server/utils/backup.js
import { spawn as defaultSpawn } from 'node:child_process';
import { createWriteStream, unlink, statSync, mkdirSync, existsSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import { URL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import logger from './logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BACKUPS_DIR = process.env.BACKUPS_DIR
  || path.resolve(__dirname, '..', 'backups');

// Ensure backups directory exists
if (!existsSync(BACKUPS_DIR)) {
  mkdirSync(BACKUPS_DIR, { recursive: true });
}

/**
 * Run a pg_dump backup, writing compressed output to outputPath.
 */
export async function runPgDump({ databaseUrl, outputPath, spawnFn = defaultSpawn }) {
  return new Promise((resolve, reject) => {
    const url = new URL(databaseUrl);
    const databaseName = url.pathname.slice(1);
    
    const pgDumpArgs = [
      '--no-password',
      '-h', url.hostname,
      '-p', url.port || '5432',
      '-U', url.username,
      '-d', databaseName,
      '--format=plain',
      '--no-owner',
      '--no-acl',
    ];

    const pg = spawnFn('pg_dump', pgDumpArgs, {
      env: { ...process.env, PGPASSWORD: url.password },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const gzip = createGzip();
    const out = createWriteStream(outputPath);

    let stderrOutput = '';
    pg.stderr.on('data', (data) => {
      stderrOutput += data.toString();
    });

    pg.stdout.pipe(gzip).pipe(out);

    let finished = false;
    const cleanup = (err) => {
      if (finished) return;
      finished = true;
      pg.stdout.destroy();
      gzip.destroy();
      out.destroy();
      if (err) reject(err);
    };

    out.on('error', cleanup);
    gzip.on('error', cleanup);
    pg.on('error', cleanup);

    out.on('finish', () => {
      if (finished) return;
      // We wait for the process to exit to confirm success
    });

    pg.on('close', (code) => {
      if (finished) return;
      if (code === 0) {
        finished = true;
        // Extract version from stderr (pg_dump prints it even on success)
        // Format: "pg_dump: server version: 16.2 (Debian 16.2-1.pgdg120+2); pg_dump version: 16.2 (Debian 16.2-1.pgdg120+2)"
        const versionMatch = stderrOutput.match(/pg_dump version: ([^\n\r]+)/);
        resolve({
          pg_dump_version: versionMatch ? versionMatch[1] : 'unknown',
          database_name: databaseName,
        });
      } else {
        cleanup(new Error(`pg_dump exited with code ${code}: ${stderrOutput}`));
      }
    });
  });
}

/**
 * Verify a .sql.gz file: checks file size > 0 and gunzip --test passes.
 */
export async function verifyBackupFile(filePath, spawnFn = defaultSpawn) {
  try {
    const stats = statSync(filePath);
    if (stats.size === 0) {
      return { ok: false, error: 'File is empty' };
    }

    return new Promise((resolve) => {
      const gz = spawnFn('gunzip', ['--test', filePath]);
      let stderr = '';
      gz.stderr.on('data', (d) => stderr += d.toString());
      gz.on('close', (code) => {
        if (code === 0) {
          resolve({ ok: true, error: null });
        } else {
          resolve({ ok: false, error: `gzip integrity check failed: ${stderr}` });
        }
      });
      gz.on('error', (err) => {
        resolve({ ok: false, error: `Failed to run gunzip: ${err.message}` });
      });
    });
  } catch (err) {
    return { ok: false, error: `Stat failed: ${err.message}` };
  }
}

/**
 * Full backup orchestration
 */
export async function runBackup(pool, type, triggeredByUserId, existingRowId, opts = {}) {
  const { spawnFn = defaultSpawn } = opts;
  let backupId = existingRowId;
  const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
  const filename = `${type}_${timestamp}.sql.gz`;
  const outputPath = path.join(BACKUPS_DIR, filename);

  try {
    if (!backupId) {
      const res = await pool.query(
        `INSERT INTO backup_file (filename, file_path, type, status, triggered_by_user_id)
         VALUES ($1, $2, $3, 'in_progress', $4) RETURNING id`,
        [filename, outputPath, type, triggeredByUserId]
      );
      backupId = res.rows[0].id;
    } else {
      await pool.query(
        `UPDATE backup_file SET filename = $1, file_path = $2, status = 'in_progress', error_message = NULL, updated_at = NOW() WHERE id = $3`,
        [filename, outputPath, backupId]
      );
    }

    const databaseUrl = process.env.DATABASE_URL || process.env.TEST_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is not configured');
    }

    const { pg_dump_version, database_name } = await runPgDump({
      databaseUrl,
      outputPath,
      spawnFn,
    });

    const verification = await verifyBackupFile(outputPath, spawnFn);
    if (!verification.ok) {
      throw new Error(verification.error);
    }

    const stats = statSync(outputPath);
    await pool.query(
      `UPDATE backup_file
       SET status = 'completed', file_size_bytes = $1, completed_at = NOW(), pg_dump_version = $2, database_name = $3
       WHERE id = $4`,
      [stats.size, pg_dump_version, database_name, backupId]
    );

    logger.info(`[backup] Successfully completed ${type} backup: ${filename}`);
  } catch (err) {
    logger.error(`[backup] Backup failed: ${err.message}`, { backupId, type });
    
    // Cleanup partial file
    if (existsSync(outputPath)) {
      unlink(outputPath, () => {});
    }

    if (backupId) {
      await pool.query(
        `UPDATE backup_file SET status = 'failed', error_message = $1, updated_at = NOW() WHERE id = $2`,
        [err.message, backupId]
      );
    }
    throw err;
  }
}
