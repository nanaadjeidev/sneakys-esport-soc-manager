import Transport from 'winston-transport';

/**
 * Infer the log category from the event/message name when not explicitly set.
 * Explicit `category` in meta always wins; this is only a fallback.
 *
 * Rules are ordered from most-specific to least-specific so the first match wins.
 */
const CATEGORY_RULES = [
  // Discord bot infrastructure
  [/^discord\./, 'discord'],
  [/^memberSync\./, 'discord'],
  [/^supportServerSync\./, 'discord'],
  [/^announcementFeed\./, 'discord'],
  [/^voicePresence\./, 'discord'],
  // Scrim domain (includes Discord scrim automation)
  [/^scrim/, 'scrim'],
  [/^scrimAutomation\./, 'scrim'],
  [/^scrimRoles\./, 'scrim'],
  // Auth
  [/^auth\./, 'auth'],
  // Trial domain
  [/^trial/, 'trial'],
  [/^committee\.trial/, 'trial'],
  // Team domain
  [/^team[s]?\./, 'team'],
  // Welfare domain
  [/^welfare\./, 'welfare'],
  [/welfare/, 'welfare'],
];

function inferCategory(message) {
  for (const [pattern, cat] of CATEGORY_RULES) {
    if (pattern.test(message)) return cat;
  }
  return 'system';
}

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
    // Explicit category wins; otherwise infer from the event name (message field)
    const safeCategory = category || inferCategory(message || '');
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
