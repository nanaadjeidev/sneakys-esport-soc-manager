import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import pg from 'pg';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import logger from './utils/logger.js';
import { DbLogTransport } from './utils/dbLogTransport.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin/index.js';
import committeeRoutes from './routes/committee.js';
import trialsRoutes from './routes/trials.js';
import templatesRoutes from './routes/templates.js';
import publicRoutes from './routes/public.js';
import usersRoutes from './routes/users.js';
import { requirePlatformAdmin } from './middleware/adminAuth.js';
import discordRoutes from './routes/discord-integration.js';
import scrimsRoutes from './routes/scrims.js';
import teamsRoutes from './routes/teams.js';
import settingsRoutes from './routes/settings.js';
import statsRoutes from './routes/stats.js';
import notificationsRoutes from './routes/notifications.js';
import dashboardRoutes from './routes/dashboard.js';
import errorsRoutes from './routes/errors.js';
import changelogRoutes from './routes/changelog.js';
import helpRoutes from './routes/help.js';
import cron from 'node-cron';
import { runBackup } from './utils/backup.js';
import { sendEmailIfPreferred, buildEventReminderEmail, buildBackupFailureEmail, sendAdminEmail } from './utils/email.js';
import { sendPushToUser } from './utils/push.js';
import { initDiscordTrialBot } from './services/discordTrialBot.js';
import { runMigrations } from './utils/runMigrations.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from parent directory (project root)
dotenv.config({ path: path.join(__dirname, '../.env') });

// Extract the real client IP regardless of proxy hops.
const getRealIp = (req) => {
  if (req.headers['cf-connecting-ip']) return req.headers['cf-connecting-ip'];
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const ips = forwarded.split(',').map(s => s.trim());
    if (ips[0]) return ips[0];
  }
  return req.socket?.remoteAddress || 'unknown';
};

// Helper function to load player data from JSON file
const loadPlayerData = (gameName) => {
  const dataPath = path.join(__dirname, 'data', `${gameName}_players.json`);

  if (!fs.existsSync(dataPath)) {
    logger.warn(`Player data file not found for game: ${gameName}`);
    return null;
  }

  try {
    const fileContent = fs.readFileSync(dataPath, 'utf-8');
    return JSON.parse(fileContent);
  } catch (error) {
    logger.error(`Error loading player data for ${gameName}`, { error: error.message });
    return null;
  }
};

// Helper function to load character/weapon/agent data
const loadCharacterData = (gameName) => {
  const dataFileMap = {
    'splatoon': 'splatoon3_weapons',
    'splatoon 3': 'splatoon3_weapons',
    'valorant': 'valorant_agents',
    'overwatch': 'overwatch_heroes',
    'overwatch 2': 'overwatch_heroes',
    'siege': 'siege_operators',
    'rainbow six siege': 'siege_operators',
    'league': 'league_champions',
    'league of legends': 'league_champions'
  };

  const dataFile = dataFileMap[gameName];
  if (!dataFile) {
    return null;
  }

  const dataPath = path.join(__dirname, '../data', `${dataFile}.json`);

  if (!fs.existsSync(dataPath)) {
    logger.warn('app.character_data.file_not_found', { gameName });
    return null;
  }

  try {
    const fileContent = fs.readFileSync(dataPath, 'utf-8');
    return JSON.parse(fileContent);
  } catch (error) {
    logger.error('app.character_data.load_failed', { event: 'app.character_data.load_failed', gameName, error: error.message });
    return null;
  }
};

// Helper function to get game config by game name
const getGameConfig = (gameName) => {
  const gameConfigs = {
    'splatoon': {
      name: 'Splatoon',
      teamSize: 4,
      roleSlots: [
        { role: 'Flex', count: 4 }
      ],
      showMains: true
    },
    'league': {
      name: 'League of Legends',
      teamSize: 5,
      roleSlots: [
        { role: 'Top', count: 1 },
        { role: 'Jungle', count: 1 },
        { role: 'Mid', count: 1 },
        { role: 'ADC', count: 1 },
        { role: 'Support', count: 1 }
      ],
      showMains: true
    },
    'overwatch': {
      name: 'Overwatch',
      teamSize: 5,
      roleSlots: [
        { role: 'Tank', count: 1 },
        { role: 'Damage', count: 2, displayName: 'DPS' },
        { role: 'Support', count: 2 }
      ],
      showMains: true
    },
    'siege': {
      name: 'Rainbow Six Siege',
      teamSize: 5,
      roleSlots: [
        { role: 'Flex', count: 5 }
      ],
      showMains: true
    },
    'rocketleague': {
      name: 'Rocket League',
      teamSize: 3,
      roleSlots: [
        { role: 'Flex', count: 3 }
      ],
      showMains: false
    },
    'cs2': {
      name: 'CS:2',
      teamSize: 5,
      roleSlots: [
        { role: 'Entry', count: 1 },
        { role: 'AWP', count: 1 },
        { role: 'Support', count: 1 },
        { role: 'Lurker', count: 1 },
        { role: 'IGL', count: 1, displayName: 'IGL/Support' }
      ],
      showMains: false
    },
    'valorant': {
      name: 'Valorant',
      teamSize: 5,
      roleSlots: [
        { role: 'Duelist', count: 2 },
        { role: 'Controller', count: 1 },
        { role: 'Initiator', count: 1 },
        { role: 'Sentinel', count: 1 }
      ],
      showMains: true
    }
  };

  return gameConfigs[gameName] || gameConfigs['overwatch'];
};

const BOT_UA_RE = /discordbot|twitterbot|slackbot|facebookexternalhit|whatsapp|linkedinbot|telegrambot|applebot|googlebot|bingbot|yandexbot/i;

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildOgHtml({ title, description, imageUrl, pageUrl }) {
  const platformName = "Sneaky's Esports Uni Hub";
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeImage = escapeHtml(imageUrl);
  const safeUrl = escapeHtml(pageUrl);
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <link rel="canonical" href="${safeUrl}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${escapeHtml(platformName)}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${safeUrl}" />
  ${safeImage ? `<meta property="og:image" content="${safeImage}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  ${safeImage ? `<meta name="twitter:image" content="${safeImage}" />` : ''}
</head>
<body></body>
</html>`;
}

async function notifyAdminsOfBackupFailure(pool, errorMessage, backupId) {
  try {
    const admins = await pool.query(
      `SELECT personal_email, username FROM "User"
       WHERE is_platform_admin = TRUE AND personal_email IS NOT NULL`
    );
    for (const admin of admins.rows) {
      const { subject, html } = buildBackupFailureEmail({
        username: admin.username,
        errorMessage,
        backupId,
      });
      await sendAdminEmail(admin.personal_email, subject, html).catch(() => {});
    }
  } catch (emailErr) {
    logger.error('[cron/backup] Failed to send failure notification emails', { error: emailErr.message });
  }
}

function setupCron(pool) {
  // Runs every minute; processes up to 100 due reminders per tick
  cron.schedule('* * * * *', async () => {
    try {
      const joined = await pool.query(
        `WITH due AS (
           SELECT er.reminder_id, er.event_id, er.uni_id, er.offset_label,
                  ue.title AS event_title, ue.event_date, ue.location
           FROM event_reminder er
           JOIN universityevent ue ON ue.event_id = er.event_id
           WHERE er.sent = FALSE AND er.remind_at <= NOW()
           LIMIT 100
         )
         SELECT d.*, ev.user_id
         FROM due d
         JOIN event_rsvp ev ON ev.event_id = d.event_id`
      );
      if (joined.rows.length === 0) return;

      // Group by reminder_id for email/push dispatch
      const byReminder = new Map();
      for (const row of joined.rows) {
        if (!byReminder.has(row.reminder_id)) {
          byReminder.set(row.reminder_id, { ...row, userIds: [] });
        }
        byReminder.get(row.reminder_id).userIds.push(row.user_id);
      }

      // Bulk INSERT all notifications in one round-trip
      const notifRows = joined.rows;
      await pool.query(
        `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
         SELECT v.user_id, v.uni_id, 'event_reminder', v.title, v.body, '/dashboard'
         FROM UNNEST($1::int[], $2::int[], $3::text[], $4::text[])
           AS v(user_id, uni_id, title, body)`,
        [
          notifRows.map(r => r.user_id),
          notifRows.map(r => r.uni_id),
          notifRows.map(r => `Reminder: ${r.event_title}`),
          notifRows.map(r => `${r.offset_label || 'Upcoming'}: ${r.event_title}`),
        ]
      );

      // Fire-and-forget email/push - NOT DB round-trips, leave as loop
      for (const [, r] of byReminder) {
        for (const user_id of r.userIds) {
          sendEmailIfPreferred(pool, user_id, 'event_reminder', () =>
            buildEventReminderEmail({
              eventTitle: r.event_title,
              eventDate: r.event_date,
              location: r.location,
              offsetLabel: r.offset_label,
            })
          );
          sendPushToUser(pool, user_id, {
            title: `Reminder: ${r.event_title}`,
            body: `${r.offset_label || 'Upcoming'}: ${r.event_title}`,
            url: '/dashboard',
          }, 'event_reminder');
        }
      }

      // Bulk UPDATE reminders as sent in one round-trip
      const reminderIds = [...byReminder.keys()];
      await pool.query(
        `UPDATE event_reminder SET sent = TRUE, sent_at = NOW()
         WHERE reminder_id = ANY($1::int[])`,
        [reminderIds]
      );
    } catch (err) {
      logger.error('[cron/reminders] Error processing reminders', { error: err.message });
    }

    // --- Meeting reminders ---
    try {
      const meetingJoined = await pool.query(
        `WITH due AS (
           SELECT mr.reminder_id, mr.meeting_id, mr.uni_id, mr.offset_label,
                  m.title AS meeting_title, m.scheduled_at
           FROM meeting_reminder mr
           JOIN meeting m ON m.meeting_id = mr.meeting_id
           WHERE mr.sent = FALSE AND mr.remind_at <= NOW()
           LIMIT 100
         )
         SELECT d.*, mi.user_id
         FROM due d
         JOIN meeting_invitee mi ON mi.meeting_id = d.meeting_id
           AND mi.attendance != 'absent'`
      );

      if (meetingJoined.rows.length > 0) {
        // Bulk insert notifications
        await pool.query(
          `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
           SELECT v.user_id, v.uni_id, 'meeting_reminder', v.title, v.body, '/committee'
           FROM UNNEST($1::int[], $2::int[], $3::text[], $4::text[])
             AS v(user_id, uni_id, title, body)`,
          [
            meetingJoined.rows.map(r => r.user_id),
            meetingJoined.rows.map(r => r.uni_id),
            meetingJoined.rows.map(r => `Reminder: ${r.meeting_title}`),
            meetingJoined.rows.map(r => `${r.offset_label || 'Upcoming'}: ${r.meeting_title}`),
          ]
        );

        // Bulk mark sent
        const meetingReminderIds = [...new Set(meetingJoined.rows.map(r => r.reminder_id))];
        await pool.query(
          `UPDATE meeting_reminder SET sent = TRUE, sent_at = NOW()
           WHERE reminder_id = ANY($1::int[])`,
          [meetingReminderIds]
        );
      }
    } catch (err) {
      logger.error('[cron/meeting-reminders] Error processing meeting reminders', { error: err.message });
    }
  });

  // Auto-end meetings that have been in_progress for more than 12 hours - runs every 15 minutes
  cron.schedule('*/15 * * * *', async () => {
    try {
      const result = await pool.query(
        `UPDATE meeting
         SET status = 'completed', ended_at = NOW(), updated_at = NOW()
         WHERE status = 'in_progress'
           AND started_at IS NOT NULL
           AND started_at < NOW() - INTERVAL '12 hours'
         RETURNING meeting_id, title`
      );
      if (result.rowCount > 0) {
        logger.info('[cron/meeting-auto-end] Auto-ended stale meetings', {
          event: 'cron.meeting_auto_end',
          count: result.rowCount,
          meetingIds: result.rows.map(r => r.meeting_id),
        });
      }
    } catch (err) {
      logger.error('[cron/meeting-auto-end] Error auto-ending meetings', { error: err.message });
    }
  });

  // Prune server_log rows older than 30 days - runs daily at 03:00
  // Log pruning and backup - daily at 03:00
  cron.schedule('0 3 * * *', async () => {
    // --- Automated database backup ---
    try {
      logger.info('[cron/backup] Starting scheduled automated backup');
      await runBackup(pool, 'auto', null, null);
      logger.info('[cron/backup] Automated backup completed successfully');

      // Prune auto backups - keep last 14 completed
      const pruned = await pool.query(`
        DELETE FROM backup_file
        WHERE id IN (
          SELECT id FROM backup_file
          WHERE type = 'auto' AND status = 'completed'
          ORDER BY created_at DESC OFFSET 14
        )
      `);
      if (pruned.rowCount > 0) {
        logger.info(`[cron/backup] Pruned ${pruned.rowCount} old auto backup(s)`);
      }
    } catch (backupErr) {
      logger.error('[cron/backup] Automated backup failed', { error: backupErr.message });
      await notifyAdminsOfBackupFailure(pool, backupErr.message, null);
    }

    // --- Prune server_log ---
    try {
      const result = await pool.query(
        `DELETE FROM server_log WHERE created_at < NOW() - INTERVAL '30 days'`
      );
      logger.info(`[cron/server-log] Pruned ${result.rowCount} old log entries`);
    } catch (err) {
      logger.error('[cron/server-log] Failed to prune old log entries', { error: err.message });
    }
  });
}

export function validateProductionEnv() {
  if (process.env.NODE_ENV !== 'production') return;
  const missing = [];
  if (!process.env.SESSION_SECRET) missing.push('SESSION_SECRET');
  if (!process.env.CORS_ORIGINS) missing.push('CORS_ORIGINS');
  if (missing.length > 0) {
    throw new Error(
      `[startup] Missing required environment variables in production: ${missing.join(', ')}. Server refused to start.`
    );
  }
}

export async function createApp({
  databaseUrl = process.env.DATABASE_URL,
  enableDiscordBot = true,
  enableCron = true,
  testSessionUserId = null,
  testSessionData = null,
} = {}) {
  validateProductionEnv();
  const app = express();
  const PORT = process.env.PORT || 3000;

  app.set('trust proxy', 1);

  const { Pool } = pg;
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', (err) => {
    logger.error('db.pool.error', { event: 'db.pool.error', error: err.message });
  });

  logger.add(new DbLogTransport(pool, { level: 'warn' }));

  // Clean up any in_progress backup rows from a previous interrupted run
  try {
    await pool.query(
      "UPDATE backup_file SET status = 'failed', error_message = 'Interrupted by server restart' WHERE status = 'in_progress'"
    );
  } catch (_) {
    // Table may not exist yet on first boot (migration hasn't run); ignore
  }

  // Ensure backups directory exists
  try {
    const { BACKUPS_DIR } = await import('./utils/backup.js');
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
  } catch (err) {
    logger.error('[startup] Failed to initialise backups directory', { error: err.message });
  }

  // Run pending migrations before accepting any traffic
  if (process.env.NODE_ENV !== 'test') {
    await runMigrations(pool);
  }

  const PgSession = connectPgSimple(session);

  const defaultOrigins = ['http://localhost:5173', 'http://localhost:3000'];
  const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
    : defaultOrigins;

  app.use(cors({
    origin: allowedOrigins,
    credentials: true,
  }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  });

  app.use('/api', globalLimiter);

  const SESSION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
  const SESSION_MAX_AGE_S = 90 * 24 * 60 * 60;

  const pgSessionStore = new PgSession({
    pool: pool,
    tableName: 'session',
    ttl: SESSION_MAX_AGE_S,
    pruneSessionInterval: 60 * 60,
    createTableIfMissing: true,
    errorLog: (...args) => logger.error('session.store.error', { event: 'session.store.error', error: String(args[0]) }),
  });
  pgSessionStore.on('error', (err) => {
    logger.error('session.store.fatal', { event: 'session.store.fatal', error: err.message });
  });

  const sessionMiddleware = session({
    store: pgSessionStore,
    name: 'esports.sid',
    secret: process.env.SESSION_SECRET,
    resave: true,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      maxAge: SESSION_MAX_AGE_MS,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    },
  });
  app.use(sessionMiddleware);
  app.locals.sessionMiddleware = sessionMiddleware;
  app.locals.allowedOrigins = allowedOrigins;
  app.locals.port = PORT;

  if (testSessionUserId || testSessionData) {
    app.use((req, _res, next) => {
      req.session = req.session || {};
      if (testSessionUserId) {
        req.session.userId = testSessionUserId;
      }
      if (testSessionData && typeof testSessionData === 'object') {
        Object.assign(req.session, testSessionData);
      }
      next();
    });
  }

  app.use((req, _res, next) => {
    req.db = pool;
    next();
  });

  // Methods that are almost exclusively scanner/probe traffic - suppress from DB unless 5xx
  const SCANNER_METHODS = new Set(['PROPFIND', 'TRACE', 'CONNECT', 'TRACK', 'SEARCH', 'MKCOL', 'LOCK', 'UNLOCK']);

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - start;
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'http';
      // Skip scanner noise below error level - they bloat the log with no signal
      if (SCANNER_METHODS.has(req.method) && res.statusCode < 500) return;
      logger.log(level, `${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`, {
        method: req.method,
        url: req.originalUrl,
        status: res.statusCode,
        ms,
        ip: getRealIp(req),
        category: 'http',
      });
    });
    next();
  });

  const imagesPath = path.join(__dirname, '../images');
  app.use('/images', express.static(imagesPath));

  const publicPath = path.join(__dirname, 'public');
  // Allow uploads and logos to live outside the repo via env vars (prevents git pull from wiping them)
  const uploadsDir = process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(publicPath, 'uploads');
  const logosDir = process.env.LOGOS_DIR
    ? path.resolve(process.env.LOGOS_DIR)
    : path.join(publicPath, 'logos');
  const helpScreenshotsDir = process.env.HELP_SCREENSHOTS_DIR
    ? path.resolve(process.env.HELP_SCREENSHOTS_DIR)
    : path.join(publicPath, 'help-screenshots');
  const charactersDir = process.env.CHARACTERS_DIR
    ? path.resolve(process.env.CHARACTERS_DIR)
    : path.join(publicPath, 'characters');
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(logosDir, { recursive: true });
  fs.mkdirSync(helpScreenshotsDir, { recursive: true });
  fs.mkdirSync(charactersDir, { recursive: true });
  // More-specific routes take precedence over the generic /public handler
  app.use('/public/uploads', express.static(uploadsDir));
  app.use('/public/logos', express.static(logosDir));
  app.use('/public/help-screenshots', express.static(helpScreenshotsDir));
  app.use('/public/characters', express.static(charactersDir));
  app.use('/public', express.static(publicPath));

  app.get('/api/health', async (req, res) => {
    try {
      await req.db.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'error', error: 'Database unreachable' });
    }
  });

  app.use(
    [
      '/api/auth/discord',
      '/api/auth/callback',
      '/api/auth/logout',
      '/api/auth/send-verification-code',
      '/api/auth/verify-code',
      '/api/auth/join-open-university',
      '/api/auth/refresh-discord-profile',
    ],
    authLimiter
  );
  app.use('/api/auth', authRoutes);

  app.use('/api/admin', requirePlatformAdmin, adminRoutes);
  app.use('/api/committee', committeeRoutes);
  app.use('/api/trials', trialsRoutes);
  app.use('/api/templates', templatesRoutes);
  app.use('/api/committee/:uni_id/discord', discordRoutes);
  app.use('/api/university', publicRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/scrims', scrimsRoutes);
  app.use('/api/teams', teamsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/errors', errorsRoutes);
  app.use('/api/changelog', changelogRoutes);
  app.use('/api/help', helpRoutes);

  app.get('/api/games', async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT game_id, game_name, image_url, team_size, role_config, supports_characters FROM game ORDER BY game_name`
      );
      res.json({ games: result.rows });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch games' });
    }
  });

  app.get('/api/games/:game_id/characters', async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT character_id, character_name, icon_url, character_type, display_order
         FROM gamecharacter
         WHERE game_id = $1 AND is_active = TRUE
         ORDER BY display_order ASC, character_name ASC`,
        [req.params.game_id]
      );
      res.json({ characters: result.rows });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch characters' });
    }
  });

  app.get('/api/universities', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          uni_id,
          uni_name,
          society_name,
          email_domain,
          logo_url,
          url_slug,
          created_at,
          is_premium,
          (SELECT COUNT(*) FROM "User" WHERE "User".uni_id = University.uni_id) as member_count,
          (SELECT COUNT(*) FROM team WHERE team.uni_id = University.uni_id AND team.is_active = TRUE) as team_count
        FROM University
        WHERE is_hidden = FALSE
        ORDER BY is_premium DESC, uni_name ASC
      `);

      res.json({ universities: result.rows });
    } catch (error) {
      logger.error('app.universities.fetch_failed', { event: 'app.universities.fetch_failed', error: error.message });
      res.status(500).json({ error: 'Failed to fetch universities' });
    }
  });

  app.get('/api/characters/:game', (req, res) => {
    const game = req.params.game;
    const characterData = loadCharacterData(game);

    if (!characterData) {
      return res.status(404).json({
        error: `Character data not found for game: ${game}`,
        availableGames: ['splatoon', 'overwatch', 'valorant', 'league', 'siege']
      });
    }

    res.json(characterData);
  });

  app.post('/api/report-match', (req, res) => {
    const matchResult = req.body;

    res.json({
      success: true,
      message: 'Match result recorded successfully'
    });
  });

  app.get('/api/trials/init', (req, res) => {
    const game = req.query.game || 'splatoon';

    let availablePlayers = loadPlayerData(game);

    if (!availablePlayers && game === 'splatoon') {
      availablePlayers = [
        { id: 100, name: 'InkblotTactics', rank: 'S+', roles: ['Slayer', 'Skirmisher'], availability: 'Weekends', comfort: 5, roleComfort: { Slayer: 9, Support: 6, Skirmisher: 8, Anchor: 4 }, trialRating: null, mains: ['splattershot', 'n-zap_85', 'splat_roller'] },
        { id: 101, name: 'SplatRollerPro', rank: 'S', roles: ['Slayer'], availability: 'Evenings', comfort: 4, roleComfort: { Slayer: 10, Support: 4, Skirmisher: 6, Anchor: 2 }, trialRating: null, mains: ['splat_roller', 'carbon_roller', 'dynamo_roller'] },
        { id: 102, name: 'ChargerSharpshot', rank: 'S+', roles: ['Anchor'], availability: 'Flexible', comfort: 5, roleComfort: { Slayer: 3, Support: 6, Skirmisher: 5, Anchor: 10 }, trialRating: null, mains: ['splat_charger', 'e-liter_4k', 'bamboozler_14_mk_i'] },
        { id: 103, name: 'BrushBlazer', rank: 'A+', roles: ['Slayer'], availability: 'Weekdays', comfort: 3, roleComfort: { Slayer: 9, Support: 3, Skirmisher: 6, Anchor: 1 }, trialRating: null, mains: ['octobrush', 'inkbrush', 'painbrush'] },
        { id: 104, name: 'SplatBombMaster', rank: 'S', roles: ['Support'], availability: 'Weekends', comfort: 4, roleComfort: { Slayer: 5, Support: 9, Skirmisher: 7, Anchor: 4 }, trialRating: null, mains: ['tri-slosher', 'slosher', 'bloblobber'] },
        { id: 105, name: 'InkjetFlyer', rank: 'S+', roles: ['Skirmisher'], availability: 'Flexible', comfort: 5, roleComfort: { Slayer: 7, Support: 6, Skirmisher: 10, Anchor: 5 }, trialRating: null, mains: ['splat_dualies', 'dapple_dualies', 'glooga_dualies'] },
        { id: 106, name: 'TentacleTank', rank: 'A', roles: ['Support'], availability: 'Evenings', comfort: 3, roleComfort: { Slayer: 4, Support: 8, Skirmisher: 5, Anchor: 6 }, trialRating: null, mains: ['splat_brella', 'tenta_brella', 'undercover_brella'] },
        { id: 107, name: 'SpecialWeapon', rank: 'S+', roles: ['Skirmisher', 'Support'], availability: 'Weekdays', comfort: 5, roleComfort: { Slayer: 6, Support: 9, Skirmisher: 9, Anchor: 5 }, trialRating: null, mains: ['sloshing_machine', 'explosher', 'tri-slosher'] },
        { id: 108, name: 'CoveringGround', rank: 'S', roles: ['Slayer', 'Skirmisher'], availability: 'Flexible', comfort: 4, roleComfort: { Slayer: 8, Support: 5, Skirmisher: 8, Anchor: 3 }, trialRating: null, mains: ['aerospray_mg', 'splash-o-matic', 'sploosh-o-matic'] },
        { id: 109, name: 'RallyTheSquad', rank: 'A+', roles: ['Support'], availability: 'Weekends', comfort: 3, roleComfort: { Slayer: 4, Support: 7, Skirmisher: 6, Anchor: 5 }, trialRating: null, mains: ['splattershot_jr', 'aerospray_rg', 'sploosh-o-matic'] },
        { id: 110, name: 'FountainMinion', rank: 'S', roles: ['Anchor'], availability: 'Evenings', comfort: 4, roleComfort: { Slayer: 3, Support: 7, Skirmisher: 5, Anchor: 9 }, trialRating: null, mains: ['heavy_splatling', 'hydra_splatling', 'ballpoint_splatling'] },
        { id: 111, name: 'SpatialAwareness', rank: 'S+', roles: ['Slayer', 'Skirmisher', 'Support', 'Anchor'], availability: 'Flexible', comfort: 5, roleComfort: { Slayer: 9, Support: 8, Skirmisher: 9, Anchor: 8 }, trialRating: 8.7, mains: ['splattershot', 'splat_roller', 'splat_charger', 'tri-slosher'] },
        { id: 112, name: 'SuperJump', rank: 'A', roles: ['Skirmisher'], availability: 'Weekdays', comfort: 3, roleComfort: { Slayer: 5, Support: 4, Skirmisher: 7, Anchor: 3 }, trialRating: null, mains: ['dark_tetra_dualies', 'splat_dualies'] },
        { id: 113, name: 'PaintTheMap', rank: 'S+', roles: ['Support'], availability: 'Weekends', comfort: 5, roleComfort: { Slayer: 5, Support: 10, Skirmisher: 7, Anchor: 6 }, trialRating: null, mains: ['aerospray_mg', 'aerospray_rg', 'splattershot_jr'] },
        { id: 114, name: 'InkWallExpert', rank: 'S', roles: ['Support', 'Anchor'], availability: 'Flexible', comfort: 4, roleComfort: { Slayer: 4, Support: 8, Skirmisher: 6, Anchor: 7 }, trialRating: null, mains: ['splat_brella', 'tenta_brella'] },
        { id: 115, name: 'SplatZoneControl', rank: 'A+', roles: ['Slayer', 'Support'], availability: 'Evenings', comfort: 3, roleComfort: { Slayer: 7, Support: 8, Skirmisher: 6, Anchor: 4 }, trialRating: null, mains: ['splat_roller', 'tri-slosher'] },
        { id: 116, name: 'RainmakerRunner', rank: 'S+', roles: ['Slayer'], availability: 'Weekdays', comfort: 5, roleComfort: { Slayer: 9, Support: 5, Skirmisher: 7, Anchor: 3 }, trialRating: null, mains: ['carbon_roller', 'octobrush', 'inkbrush'] },
        { id: 117, name: 'TowerClimber', rank: 'S', roles: ['Slayer', 'Skirmisher'], availability: 'Flexible', comfort: 4, roleComfort: { Slayer: 8, Support: 5, Skirmisher: 8, Anchor: 4 }, trialRating: null, mains: ['blaster', 'clash_blaster', 'range_blaster'] },
        { id: 118, name: 'ClamBlitzTiming', rank: 'A', roles: ['Skirmisher'], availability: 'Weekends', comfort: 3, roleComfort: { Slayer: 6, Support: 5, Skirmisher: 7, Anchor: 4 }, trialRating: null, mains: ['n-zap_85', 'splash-o-matic', 'splattershot'] },
        { id: 119, name: 'UltraSignal', rank: 'S+', roles: ['Support', 'Anchor'], availability: 'Evenings', comfort: 5, roleComfort: { Slayer: 5, Support: 9, Skirmisher: 7, Anchor: 9 }, trialRating: null, mains: ['jet_squelcher', 'heavy_splatling', 'splatterscope'] }
      ];
    }

    if (!availablePlayers) {
      return res.status(404).json({
        error: `Player data not found for game: ${game}`,
        availableGames: ['splatoon', 'overwatch', 'valorant', 'league', 'siege', 'cs2', 'rocketleague']
      });
    }

    res.json({
      game: game,
      gameConfig: getGameConfig(game),
      lobbyCount: 2,
      availablePlayers: availablePlayers
    });
  });

  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: 'File too large',
          message: 'File size must be less than 5MB'
        });
      }
      return res.status(400).json({
        error: 'File upload error',
        message: err.message
      });
    }

    if (err.message === 'Only image files are allowed!') {
      return res.status(400).json({
        error: 'Invalid file type',
        message: 'Only image files (jpeg, jpg, png, gif, svg, webp) are allowed'
      });
    }

    logger.error('Unhandled Express error', {
      message: err.message,
      stack: err.stack,
      method: req.method,
      url: req.originalUrl,
      ip: getRealIp(req),
    });

    // Notify all platform admins - fire-and-forget so this never blocks the response
    pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = TRUE AND is_deleted = FALSE')
      .then(({ rows }) => {
        if (!rows.length) return;
        const values = rows.map((_, i) => `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`).join(', ');
        const params = rows.flatMap(r => [
          r.user_id,
          'system_error',
          'Server Error',
          `${req.method} ${req.originalUrl} - ${err.message}`,
          '/admin',
        ]);
        return pool.query(
          `INSERT INTO notification (user_id, notification_type, title, body, link_url) VALUES ${values}`,
          params
        );
      })
      .catch(notifErr => logger.error('Failed to send 500 admin notifications', { error: notifErr.message }));

    res.status(500).json({
      error: 'Internal server error',
      message: err.message
    });
  });

  const clientDistPath = path.join(__dirname, '../client/dist');
  app.use(express.static(clientDistPath));

  const PLATFORM_URL = process.env.PLATFORM_URL || 'https://sneakyunihub.com';
  const PLATFORM_OG_IMAGE = process.env.PLATFORM_OG_IMAGE || `${PLATFORM_URL}/favicon.jpg`;

  app.get('/humans.txt', (req, res) => {
    res.set('Content-Type', 'text/plain; charset=utf-8');
    const humansPath = path.join(__dirname, '../client/public/humans.txt');
    res.sendFile(humansPath);
  });

  app.get('/robots.txt', (req, res) => {
    res.set('Content-Type', 'text/plain; charset=utf-8');
    res.send(`User-agent: *
Disallow: /api/
Disallow: /admin/
Disallow: /committee/
Disallow: /settings
Disallow: /dashboard
Disallow: /uploads/
Disallow: /public/logos/

Sitemap: ${PLATFORM_URL}/sitemap.xml
`);
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const now = new Date().toISOString().split('T')[0];

      const [uniRes, teamRes, userRes, articleRes] = await Promise.all([
        pool.query(`SELECT url_slug, created_at FROM university ORDER BY uni_id`),
        pool.query(`SELECT team_id, created_at FROM team WHERE is_active = TRUE ORDER BY team_id`),
        pool.query(`SELECT username, created_at FROM "User" WHERE verified = TRUE ORDER BY user_id`),
        pool.query(
          `SELECT u.url_slug, a.slug AS article_slug, a.updated_at
           FROM universityarticle a
           JOIN university u ON u.uni_id = a.uni_id
           WHERE a.is_published = TRUE
           ORDER BY a.updated_at DESC`
        ),
      ]);

      const staticPages = ['/', '/about', '/universities', '/templates', '/scrims'];

      const urls = [
        ...staticPages.map(p => ({ loc: `${PLATFORM_URL}${p}`, lastmod: now })),
        ...uniRes.rows.map(r => ({
          loc: `${PLATFORM_URL}/university/${r.url_slug}`,
          lastmod: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : now,
        })),
        ...teamRes.rows.map(r => ({
          loc: `${PLATFORM_URL}/team/${r.team_id}`,
          lastmod: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : now,
        })),
        ...userRes.rows.map(r => ({
          loc: `${PLATFORM_URL}/user/${r.username}`,
          lastmod: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : now,
        })),
        ...articleRes.rows.map(r => ({
          loc: `${PLATFORM_URL}/university/${r.url_slug}/articles/${r.article_slug}`,
          lastmod: r.updated_at ? new Date(r.updated_at).toISOString().split('T')[0] : now,
        })),
      ];

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${u.lastmod}</lastmod>
  </url>`).join('\n')}
</urlset>`;

      res.set('Content-Type', 'application/xml; charset=utf-8');
      res.set('Cache-Control', 'public, max-age=3600');
      res.send(xml);
    } catch (err) {
      logger.error('[sitemap] Failed to generate sitemap', { error: err.message });
      res.status(500).send('');
    }
  });

  app.get('/university/:slug/articles/:article_slug', async (req, res, next) => {
    const ua = req.headers['user-agent'] || '';
    if (!BOT_UA_RE.test(ua)) return next();

    const { slug, article_slug } = req.params;
    try {
      const result = await pool.query(
        `SELECT a.title, a.content, a.cover_image_url, a.updated_at,
                u.uni_name, u.society_name, u.url_slug
         FROM universityarticle a
         JOIN university u ON u.uni_id = a.uni_id
         WHERE (u.url_slug = $1 OR u.uni_id::text = $1)
           AND a.slug = $2
           AND a.is_published = TRUE
         LIMIT 1`,
        [slug, article_slug]
      );
      if (result.rows.length === 0) return next();

      const article = result.rows[0];
      const uniName = article.society_name || `${article.uni_name} Esports`;
      const title = `${article.title} | ${uniName}`;
      const rawDesc = article.content
        ? article.content.replace(/[#*`[\]]/g, '').slice(0, 200).trim()
        : null;
      const description = rawDesc || `Read this article from ${uniName} on Sneaky's Esports Uni Hub.`;
      const rawImage = article.cover_image_url;
      const imageUrl = rawImage
        ? (rawImage.startsWith('http') ? rawImage : `${PLATFORM_URL}${rawImage}`)
        : PLATFORM_OG_IMAGE;
      const pageUrl = `${PLATFORM_URL}/university/${article.url_slug}/articles/${article_slug}`;

      return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
    } catch (err) {
      logger.error('[OG] Failed to generate article meta tags', { error: err.message });
      return next();
    }
  });

  app.get([
    '/university/:slug',
    '/university/:slug/teams',
    '/university/:slug/events',
    '/university/:slug/members',
    '/university/:slug/articles',
  ], async (req, res, next) => {
    const ua = req.headers['user-agent'] || '';
    if (!BOT_UA_RE.test(ua)) return next();

    const { slug } = req.params;
    try {
      const uniResult = await pool.query(
        `SELECT u.uni_name, u.society_name, u.logo_url, u.url_slug,
                c.hero_subtitle, c.about_text, c.hero_image_url
         FROM University u
         LEFT JOIN universitypageconfig c ON c.uni_id = u.uni_id
         WHERE u.url_slug = $1 OR u.uni_id::text = $1
         LIMIT 1`,
        [slug]
      );

      if (uniResult.rows.length === 0) return next();

      const uni = uniResult.rows[0];
      const name = uni.society_name || `${uni.uni_name} Esports`;
      const title = `${name} | Sneaky's Esports Uni Hub`;
      const description = uni.hero_subtitle || uni.about_text ||
        `${name} esports society: teams, trials, and more on Sneaky's Esports Uni Hub.`;
      const rawUniImage = uni.hero_image_url || uni.logo_url;
      const imageUrl = rawUniImage
        ? rawUniImage.startsWith('http') ? rawUniImage : `${PLATFORM_URL}${rawUniImage}`
        : PLATFORM_OG_IMAGE;
      const pageUrl = `${PLATFORM_URL}/university/${uni.url_slug}`;

      return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
    } catch (err) {
      logger.error('[OG] Failed to generate university meta tags', { error: err.message });
      return next();
    }
  });

  app.get('/university/:url_slug/:gamename/trials', async (req, res, next) => {
    const ua = req.headers['user-agent'] || '';
    if (!BOT_UA_RE.test(ua)) return next();

    const { url_slug, gamename } = req.params;
    const actualGameName = gamename.replace(/-/g, ' ');
    try {
      const result = await pool.query(
        `SELECT u.uni_name, u.society_name, u.logo_url, u.url_slug,
                g.game_name, ts.status, ts.session_date
         FROM University u
         JOIN TrialSession ts ON ts.uni_id = u.uni_id
         JOIN Game g ON g.game_id = ts.game_id
         WHERE (u.url_slug = $1 OR u.uni_id::text = $1)
           AND LOWER(g.game_name) = LOWER($2)
           AND ts.status != 'closed'
         LIMIT 1`,
        [url_slug, actualGameName]
      );

      const uni = result.rows[0];
      const uniName = uni ? (uni.society_name || `${uni.uni_name} Esports`) : 'University Esports';
      const gameName = uni ? uni.game_name : actualGameName.replace(/\b\w/g, c => c.toUpperCase());
      const title = `${gameName} Trials | ${uniName}`;
      const isOpen = uni && uni.status === 'open';
      const sessionDate = uni?.session_date
        ? new Date(uni.session_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
        : null;
      const statusNote = isOpen && sessionDate
        ? ` Trials open - ${sessionDate}.`
        : isOpen
          ? ' Trials currently open.'
          : '';
      const description = `Sign up for ${gameName} trials at ${uniName} via Sneaky's Esports Uni Hub.${statusNote}`;
      const logoUrl = uni?.logo_url;
      const imageUrl = logoUrl
        ? (logoUrl.startsWith('http') ? logoUrl : `${PLATFORM_URL}${logoUrl}`)
        : PLATFORM_OG_IMAGE;
      const pageUrl = `${PLATFORM_URL}/university/${url_slug}/${gamename}`;

      return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
    } catch (err) {
      logger.error('[OG] Failed to generate trials meta tags', { error: err.message });
      return next();
    }
  });

  app.get('/user/:username', async (req, res, next) => {
    const ua = req.headers['user-agent'] || '';
    if (!BOT_UA_RE.test(ua)) return next();

    const { username } = req.params;
    try {
      const result = await pool.query(
        `SELECT u.username, u.display_name, u.avatar_url, u.bio, u.banner_image_url,
                uni.uni_name, uni.society_name
         FROM "User" u
         LEFT JOIN University uni ON uni.uni_id = u.uni_id
         WHERE lower(u.username) = lower($1)
         LIMIT 1`,
        [username]
      );
      if (result.rows.length === 0) return next();

      const user = result.rows[0];
      const displayName = user.display_name || user.username;
      const uniLabel = user.society_name || user.uni_name;
      const title = `${displayName} (@${user.username}) | Sneaky's Esports Uni Hub`;
      const description = user.bio
        ? user.bio.slice(0, 200)
        : uniLabel
          ? `${displayName} is a member of ${uniLabel} on Sneaky's Esports Uni Hub.`
          : `${displayName}'s profile on Sneaky's Esports Uni Hub.`;
      const rawImage = user.banner_image_url || user.avatar_url;
      const imageUrl = rawImage
        ? rawImage.startsWith('http') ? rawImage : `${PLATFORM_URL}${rawImage}`
        : PLATFORM_OG_IMAGE;
      const pageUrl = `${PLATFORM_URL}/user/${user.username}`;

      return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
    } catch (err) {
      logger.error('[OG] Failed to generate user profile meta tags', { error: err.message });
      return next();
    }
  });

  app.get('/team/:team_id', async (req, res, next) => {
    const ua = req.headers['user-agent'] || '';
    if (!BOT_UA_RE.test(ua)) return next();

    const teamId = parseInt(req.params.team_id, 10);
    if (isNaN(teamId)) return next();

    try {
      const result = await pool.query(
        `SELECT t.team_name, t.team_type, t.logo_url, t.description,
                g.game_name, g.image_url AS game_image_url,
                u.uni_name, u.society_name
         FROM team t
         JOIN game g ON g.game_id = t.game_id
         JOIN university u ON u.uni_id = t.uni_id
         WHERE t.team_id = $1
         LIMIT 1`,
        [teamId]
      );
      if (result.rows.length === 0) return next();

      const team = result.rows[0];
      const uniLabel = team.society_name || team.uni_name;
      const title = `${team.team_name} | Sneaky's Esports Uni Hub`;
      const description = team.description
        ? team.description.slice(0, 200)
        : `${team.team_name} plays ${team.game_name} for ${uniLabel} on Sneaky's Esports Uni Hub.`;
      const rawImage = team.logo_url || team.game_image_url;
      const imageUrl = rawImage
        ? rawImage.startsWith('http') ? rawImage : `${PLATFORM_URL}${rawImage}`
        : PLATFORM_OG_IMAGE;
      const pageUrl = `${PLATFORM_URL}/team/${teamId}`;

      return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
    } catch (err) {
      logger.error('[OG] Failed to generate team meta tags', { error: err.message });
      return next();
    }
  });

  app.get('/universities', async (req, res, next) => {
    const ua = req.headers['user-agent'] || '';
    if (!BOT_UA_RE.test(ua)) return next();

    try {
      const countRes = await pool.query(`SELECT COUNT(*) AS cnt FROM university`);
      const count = parseInt(countRes.rows[0].cnt, 10);
      return res.send(buildOgHtml({
        title: "Universities | Sneaky's Esports Uni Hub",
        description: `Browse ${count} university esports societies on Sneaky's Esports Uni Hub.`,
        imageUrl: PLATFORM_OG_IMAGE,
        pageUrl: `${PLATFORM_URL}/universities`,
      }));
    } catch (err) {
      logger.error('[OG] Failed to generate universities listing meta tags', { error: err.message });
      return next();
    }
  });

  const STATIC_OG_PAGES = {
    '/trials': {
      title: "Trials Board | Sneaky's Esports Uni Hub",
      description: "Find open trials across all universities and games on Sneaky's Esports Uni Hub.",
    },
    '/scrims': {
      title: "Scrims Board | Sneaky's Esports Uni Hub",
      description: "Find scrim and exhibition match opportunities for university esports teams.",
    },
    '/about': {
      title: "About | Sneaky's Esports Uni Hub",
      description: "Learn about Sneaky's Esports Uni Hub - the platform connecting UK university esports societies.",
    },
    '/templates': {
      title: "Templates | Sneaky's Esports Uni Hub",
      description: "Browse and use pre-built trial templates for university esports tryouts.",
    },
  };

  app.get(Object.keys(STATIC_OG_PAGES), (req, res, next) => {
    const ua = req.headers['user-agent'] || '';
    if (!BOT_UA_RE.test(ua)) return next();

    const page = STATIC_OG_PAGES[req.path];
    if (!page) return next();

    return res.send(buildOgHtml({
      title: page.title,
      description: page.description,
      imageUrl: PLATFORM_OG_IMAGE,
      pageUrl: `${PLATFORM_URL}${req.path}`,
    }));
  });

  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });

  if (enableCron) {
    setupCron(pool);
  }

  if (process.env.NODE_ENV !== 'test') {
    let poolHealthy = true;
    setInterval(async () => {
      try {
        await pool.query('SELECT 1');
        if (!poolHealthy) {
          logger.info('db.pool.recovered', { event: 'db.pool.recovered' });
          poolHealthy = true;
        }
      } catch (err) {
        poolHealthy = false;
        logger.warn('db.pool.unreachable', { event: 'db.pool.unreachable', error: err.message });
      }
    }, 30_000);
  }

  let discordTrialBot = null;
  if (enableDiscordBot) {
    discordTrialBot = await initDiscordTrialBot(pool);
  }
  app.locals.discordTrialBot = discordTrialBot;
  app.locals.discordBot = discordTrialBot?.bot || null;
  app.locals.pool = pool;

  return { app, pool, sessionMiddleware, allowedOrigins, discordTrialBot };
}
