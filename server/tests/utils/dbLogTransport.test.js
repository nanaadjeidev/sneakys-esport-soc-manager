import { describe, it, expect, vi } from 'vitest';
import { DbLogTransport } from '../../utils/dbLogTransport.js';

describe('DbLogTransport', () => {
  it('writes to pool and calls callback', () => {
    const pool = { query: vi.fn().mockResolvedValue({}) };
    const transport = new DbLogTransport(pool, { level: 'warn' });
    const cb = vi.fn();
    transport.log({ level: 'warn', message: 'test', timestamp: new Date().toISOString() }, cb);
    expect(pool.query).toHaveBeenCalled();
    expect(cb).toHaveBeenCalled();
  });
});
