import Transport from 'winston-transport';

/**
 * Winston transport that inserts warn/error log entries into the server_log
 * table so they are viewable in the admin panel. Failures are silently
 * swallowed so a DB hiccup never takes down the logging pipeline.
 */
export class DbLogTransport extends Transport {
  constructor(pool, opts = {}) {
    super({ ...opts, level: opts.level || 'warn' });
    this.pool = pool;
  }

  log(info, callback) {
    setImmediate(() => this.emit('logged', info));

    const { level, message, stack, timestamp: ts, category, ...meta } = info;
    const safeMessage = (stack || message || '').slice(0, 2000);
    const safeCategory = category || null;
    const safeMeta = Object.keys(meta).length ? meta : null;

    this.pool
      .query(
        `INSERT INTO server_log (level, message, meta, category, created_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [level, safeMessage, safeMeta ? JSON.stringify(safeMeta) : null, safeCategory]
      )
      .catch(() => {}); // never throw from a log transport

    callback();
  }
}
