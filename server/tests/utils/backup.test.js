import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runPgDump, verifyBackupFile, runBackup, BACKUPS_DIR } from '../../utils/backup.js';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import path from 'node:path';

// Mock logger to avoid noise
vi.mock('../../utils/logger.js', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock node:fs
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    statSync: vi.fn(),
    writeFileSync: vi.fn(),
    unlinkSync: vi.fn(),
    unlink: vi.fn((p, cb) => { if (cb) cb(null); }),
    existsSync: vi.fn(),
    mkdirSync: vi.fn(),
    createWriteStream: vi.fn(() => {
      const s = new EventEmitter();
      s.write = vi.fn();
      s.end = vi.fn();
      s.destroy = vi.fn();
      return s;
    }),
  };
});

function makeMockProcess({ exitCode = 0, stderrData = '', stdoutData = 'SQL dump content' } = {}) {
  const proc = new EventEmitter();
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.stdin = { destroy: vi.fn() };
  
  proc.stdout.destroy = vi.fn();
  proc.stderr.destroy = vi.fn();
  
  proc.stdout.pipe = vi.fn().mockImplementation((dest) => {
    process.nextTick(() => {
      if (stdoutData && dest.write) dest.write(Buffer.from(stdoutData));
      if (dest.end) dest.end();
      dest.emit?.('finish');
    });
    return dest;
  });

  process.nextTick(() => {
    if (stderrData) proc.stderr.emit('data', Buffer.from(stderrData));
    proc.emit('close', exitCode);
  });
  
  return proc;
}

describe('backup utility', () => {
  const testDbUrl = 'postgresql://user:pass@localhost:5432/dbname';
  const testPath = path.join(BACKUPS_DIR, 'test_backup.sql.gz');

  beforeEach(() => {
    vi.clearAllMocks();
    // Clear potentially conflicting env vars from host
    delete process.env.DATABASE_URL;
    delete process.env.TEST_DATABASE_URL;
    vi.spyOn(fs, 'existsSync').mockReturnValue(true);
    vi.spyOn(fs, 'statSync').mockReturnValue({ size: 1024 });
  });

  describe('runPgDump', () => {
    it('should successfully run pg_dump and resolve with version', async () => {
      const spawnFn = vi.fn().mockReturnValue(makeMockProcess({
        stderrData: 'pg_dump version: 16.2'
      }));

      const result = await runPgDump({
        databaseUrl: testDbUrl,
        outputPath: testPath,
        spawnFn
      });

      expect(result).toEqual({
        pg_dump_version: '16.2',
        database_name: 'dbname'
      });
    });

    it('should reject if pg_dump exits with non-zero code', async () => {
      const spawnFn = vi.fn().mockReturnValue(makeMockProcess({
        exitCode: 1,
        stderrData: 'pg_dump: error: connection failed'
      }));

      await expect(runPgDump({
        databaseUrl: testDbUrl,
        outputPath: testPath,
        spawnFn
      })).rejects.toThrow('pg_dump exited with code 1');
    });
  });

  describe('verifyBackupFile', () => {
    it('should return ok: true for a valid non-empty file', async () => {
      const spawnFn = vi.fn().mockReturnValue(makeMockProcess({ exitCode: 0 }));
      const result = await verifyBackupFile(testPath, spawnFn);
      expect(result).toEqual({ ok: true, error: null });
    });

    it('should return error if file is empty', async () => {
      vi.spyOn(fs, 'statSync').mockReturnValue({ size: 0 });
      const result = await verifyBackupFile(testPath);
      expect(result.ok).toBe(false);
      expect(result.error).toBe('File is empty');
    });
  });

  describe('runBackup', () => {
    it('should orchestrate a full successful backup', async () => {
      const mockPool = {
        query: vi.fn()
          .mockResolvedValueOnce({ rows: [{ id: 123 }] }) // Insert
          .mockResolvedValueOnce({ rows: [] }), // Update
      };
      
      const spawnFn = vi.fn().mockImplementation((cmd) => {
        if (cmd === 'pg_dump') return makeMockProcess({ stderrData: 'pg_dump version: 16.2' });
        if (cmd === 'gunzip') return makeMockProcess({ exitCode: 0 });
      });

      process.env.TEST_DATABASE_URL = testDbUrl;
      await runBackup(mockPool, 'manual', 1, null, { spawnFn });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO backup_file'),
        expect.arrayContaining(['manual', 1])
      );
      
      const updateCall = mockPool.query.mock.calls.find(c => c[0].includes("SET status = 'completed'"));
      expect(updateCall).toBeDefined();
      expect(updateCall[1]).toEqual(expect.arrayContaining([1024, '16.2', 'dbname', 123]));
    });
  });
});
