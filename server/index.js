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
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import committeeRoutes from './routes/committee.js';
import trialsRoutes from './routes/trials.js';
import templatesRoutes from './routes/templates.js';
import publicRoutes from './routes/public.js';
import usersRoutes from './routes/users.js';
import { requirePlatformAdmin } from './middleware/adminAuth.js';
import { setupTrialSockets } from './sockets/trialSocket.js';
import { initDiscordTrialBot } from './services/discordTrialBot.js';
import discordRoutes from './routes/discord.js';
import scrimsRoutes from './routes/scrims.js';
import teamsRoutes from './routes/teams.js';
import settingsRoutes from './routes/settings.js';
import statsRoutes from './routes/stats.js';
import notificationsRoutes from './routes/notifications.js';
import dashboardRoutes from './routes/dashboard.js';
import cron from 'node-cron';
import { sendEmailIfPreferred, buildEventReminderEmail } from './utils/email.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from parent directory (project root)
dotenv.config({ path: path.join(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 3000;

// Always trust the first proxy hop so express-rate-limit and session cookies
// use the real client IP from X-Forwarded-For rather than the reverse proxy's
// address. Without this every user appears as the same IP and rate limits fire
// immediately for everyone.
app.set('trust proxy', 1);

// PostgreSQL connection pool
const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// PostgreSQL session store
const PgSession = connectPgSimple(session);

// Middleware
const defaultOrigins = ['http://localhost:5173', 'http://localhost:3000'];
const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
  : defaultOrigins;

app.use(cors({
  origin: allowedOrigins,
  credentials: true, // Allow cookies to be sent
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting
// Extract the real client IP regardless of how many proxy hops sit in front.
// Prefer CF-Connecting-IP (Cloudflare), then the last untrusted entry in
// X-Forwarded-For, then fall back to the socket remote address.
const getRealIp = (req) => {
  if (req.headers['cf-connecting-ip']) return req.headers['cf-connecting-ip'];
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    // X-Forwarded-For can be "client, proxy1, proxy2" — leftmost is real client
    const ips = forwarded.split(',').map(s => s.trim());
    if (ips[0]) return ips[0];
  }
  return req.socket?.remoteAddress || 'unknown';
};

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: getRealIp,
  message: { error: 'Too many requests, please try again later.' },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: getRealIp,
  message: { error: 'Too many requests, please try again later.' },
});

app.use('/api', globalLimiter);

// Session middleware
const SESSION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
const SESSION_MAX_AGE_S = 90 * 24 * 60 * 60;         // same in seconds (for pg store TTL)

const sessionMiddleware = session({
  store: new PgSession({
    pool: pool,
    tableName: 'session',
    // Keep the store TTL in sync with the cookie so rows aren't pruned early
    ttl: SESSION_MAX_AGE_S,
    // Prune expired sessions once per hour to keep the table clean
    pruneSessionInterval: 60 * 60,
  }),
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-this',
  resave: false,
  saveUninitialized: false,
  // rolling: true resets the 90-day expiry on every request, so active users
  // are never logged out while they're using the app
  rolling: true,
  cookie: {
    maxAge: SESSION_MAX_AGE_MS,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  },
});
app.use(sessionMiddleware);

// Database middleware - attach db pool to request object
app.use((req, res, next) => {
  req.db = pool;
  next();
});

// Request logger — enabled only when LOG_REQUESTS=true
if (process.env.LOG_REQUESTS === 'true') {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - start;
      const ts = new Date().toISOString();
      console.log(`[${ts}] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
    });
    next();
  });
}

// Serve images folder (before static files to prioritize API routes)
const imagesPath = path.join(__dirname, '../images');
app.use('/images', express.static(imagesPath));

// Serve public folder (for logos and other assets)
const publicPath = path.join(__dirname, 'public');
fs.mkdirSync(path.join(publicPath, 'uploads'), { recursive: true });
app.use('/public', express.static(publicPath));

// Helper function to load player data from JSON file
const loadPlayerData = (gameName) => {
  const dataPath = path.join(__dirname, 'data', `${gameName}_players.json`);

  // Check if file exists
  if (!fs.existsSync(dataPath)) {
    console.warn(`Player data file not found for game: ${gameName}`);
    return null;
  }

  try {
    const fileContent = fs.readFileSync(dataPath, 'utf-8');
    return JSON.parse(fileContent);
  } catch (error) {
    console.error(`Error loading player data for ${gameName}:`, error);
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

  // Character data is in the client/data folder (not server/data)
  const dataPath = path.join(__dirname, '../data', `${dataFile}.json`);

  if (!fs.existsSync(dataPath)) {
    console.warn(`Character data file not found for game: ${gameName}`);
    return null;
  }

  try {
    const fileContent = fs.readFileSync(dataPath, 'utf-8');
    return JSON.parse(fileContent);
  } catch (error) {
    console.error(`Error loading character data for ${gameName}:`, error);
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
      showMains: true // Show weapon mains for Splatoon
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
      showMains: true // Show champion mains for League
    },
    'overwatch': {
      name: 'Overwatch',
      teamSize: 5,
      roleSlots: [
        { role: 'Tank', count: 1 },
        { role: 'Damage', count: 2, displayName: 'DPS' },
        { role: 'Support', count: 2 }
      ],
      showMains: true // Show hero mains for Overwatch
    },
    'siege': {
      name: 'Rainbow Six Siege',
      teamSize: 5,
      roleSlots: [
        { role: 'Flex', count: 5 }
      ],
      showMains: true // Show operator mains for Siege
    },
    'rocketleague': {
      name: 'Rocket League',
      teamSize: 3,
      roleSlots: [
        { role: 'Flex', count: 3 }
      ],
      showMains: false // No mains for Rocket League (everyone uses same car mechanics)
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
      showMains: false // No mains for CS:2 (everyone uses same weapons)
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
      showMains: true // Show agent mains for Valorant
    }
  };

  return gameConfigs[gameName] || gameConfigs['overwatch']; // Default to overwatch if not found
};

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// Auth routes
// Apply the strict limiter only to state-changing / OAuth endpoints.
// /api/auth/user is called on every page load and must not be rate-limited here
// (it is still covered by the global 200/15min limiter above).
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

// Admin routes (protected by requirePlatformAdmin middleware)
app.use('/api/admin', requirePlatformAdmin, adminRoutes);

// Committee routes (protected by permission middleware within routes)
app.use('/api/committee', committeeRoutes);

// Trials routes (public endpoints for sign-ups)
app.use('/api/trials', trialsRoutes);

// Templates routes (global trial templates)
app.use('/api/templates', templatesRoutes);

// Discord integration routes
app.use('/api/committee/:uni_id/discord', discordRoutes);

// Public university profile routes (unauthenticated)
app.use('/api/university', publicRoutes);

// Public user profile routes
app.use('/api/users', usersRoutes);

// Scrims & exhibition matches
app.use('/api/scrims', scrimsRoutes);

// Team public pages
app.use('/api/teams', teamsRoutes);

// User settings (authenticated)
app.use('/api/settings', settingsRoutes);

// Public platform stats (cached 15 min)
app.use('/api/stats', statsRoutes);

// In-app notifications
app.use('/api/notifications', notificationsRoutes);

// Dashboard aggregation
app.use('/api/dashboard', dashboardRoutes);

// Games list endpoint (used by committee page manager)
app.get('/api/games', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT game_id, game_name, image_url FROM game ORDER BY game_name`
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

// Universities endpoint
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
        0 as team_count
      FROM University
      ORDER BY is_premium DESC, uni_name ASC
    `);

    res.json({ universities: result.rows });
  } catch (error) {
    console.error('Error fetching universities:', error);
    res.status(500).json({ error: 'Failed to fetch universities' });
  }
});

// Character/weapon/agent data endpoint
app.get('/api/characters/:game', (req, res) => {
  const game = req.params.game;
  console.log(`[API] Character data requested for game: ${game}`);
  const characterData = loadCharacterData(game);

  if (!characterData) {
    console.log(`[API] Character data not found for game: ${game}`);
    return res.status(404).json({
      error: `Character data not found for game: ${game}`,
      availableGames: ['splatoon', 'overwatch', 'valorant', 'league', 'siege']
    });
  }

  console.log(`[API] Returning character data for game: ${game}`);
  res.json(characterData);
});

// Match result reporting endpoint
app.post('/api/report-match', (req, res) => {
  const matchResult = req.body;
  console.log('[API] Match result reported:', JSON.stringify(matchResult, null, 2));

  // Here you would typically:
  // 1. Store the match result in a database
  // 2. Update player ratings/statistics
  // 3. Use the data to inform next round matchmaking
  // For now, we'll just log it and return success

  res.json({
    success: true,
    message: 'Match result recorded successfully'
  });
});

// Trials initialization endpoint - returns all data needed for trials
app.get('/api/trials/init', (req, res) => {
  // Get game from query parameter, default to splatoon
  const game = req.query.game || 'splatoon';

  // Load player data from JSON file, or fallback to hardcoded Splatoon data
  let availablePlayers = loadPlayerData(game);

  // Fallback to hardcoded Splatoon data if file doesn't exist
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

  // If still no players found, return error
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

// Error handling middleware (must be after all routes)
app.use((err, req, res, next) => {
  // Handle multer errors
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

  // Handle custom errors (like file type validation)
  if (err.message === 'Only image files are allowed!') {
    return res.status(400).json({
      error: 'Invalid file type',
      message: 'Only image files (jpeg, jpg, png, gif, svg, webp) are allowed'
    });
  }

  // Handle other errors
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message
  });
});

// Serve static files from the client build (AFTER API routes)
const clientDistPath = path.join(__dirname, '../client/dist');
app.use(express.static(clientDistPath));

// ─── Social media / Discord OG meta tag middleware ───────────────────────────
// Discord, Twitter, Slack, and other link-preview crawlers only see the static
// index.html which has generic OG tags. This middleware intercepts crawler
// requests for university/trial pages and serves a lightweight HTML shell with
// per-page OG tags so the preview cards show the right title, description, and
// university logo.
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

// Match university profile routes and trial signup routes
const PLATFORM_URL = process.env.PLATFORM_URL || 'https://sneakyunihub.com';
// Default OG image used when no specific image is available (platform logo)
const PLATFORM_OG_IMAGE = process.env.PLATFORM_OG_IMAGE || `${PLATFORM_URL}/favicon.jpg`;

app.get([
  '/university/:slug',
  '/university/:slug/teams',
  '/university/:slug/events',
  '/university/:slug/members',
  '/university/:slug/articles',
  '/university/:slug/articles/:article_slug',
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
      `${name} esports society — teams, trials, and more on Sneaky's Esports Uni Hub.`;
    const rawUniImage = uni.hero_image_url || uni.logo_url;
    const imageUrl = rawUniImage
      ? rawUniImage.startsWith('http') ? rawUniImage : `${PLATFORM_URL}${rawUniImage}`
      : PLATFORM_OG_IMAGE;
    const pageUrl = `${PLATFORM_URL}/university/${uni.url_slug}`;

    return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
  } catch (err) {
    console.error('[OG] Failed to generate university meta tags:', err.message);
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
              g.game_name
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
    const description = `Sign up for ${gameName} trials at ${uniName} via Sneaky's Esports Uni Hub.`;
    const logoUrl = uni?.logo_url;
    const imageUrl = logoUrl
      ? (logoUrl.startsWith('http') ? logoUrl : `${PLATFORM_URL}${logoUrl}`)
      : PLATFORM_OG_IMAGE;
    const pageUrl = `${PLATFORM_URL}/university/${url_slug}/${gamename}/trials`;

    return res.send(buildOgHtml({ title, description, imageUrl, pageUrl }));
  } catch (err) {
    console.error('[OG] Failed to generate trials meta tags:', err.message);
    return next();
  }
});
// ─────────────────────────────────────────────────────────────────────────────

// ─── OG tags: user profiles ───────────────────────────────────────────────────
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
    console.error('[OG] Failed to generate user profile meta tags:', err.message);
    return next();
  }
});

// ─── OG tags: team pages ──────────────────────────────────────────────────────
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
    console.error('[OG] Failed to generate team meta tags:', err.message);
    return next();
  }
});

// ─── OG tags: static pages ────────────────────────────────────────────────────
const STATIC_OG_PAGES = {
  '/universities': {
    title: "Universities | Sneaky's Esports Uni Hub",
    description: "Browse all university esports societies on Sneaky's Esports Uni Hub.",
  },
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
    description: "Learn about Sneaky's Esports Uni Hub — the platform connecting UK university esports societies.",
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
// ─────────────────────────────────────────────────────────────────────────────

// Serve React app for /trials route and all other routes (catch-all, must be last)
app.get('*', (req, res) => {
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

// Create HTTP server and socket.io
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: allowedOrigins,
    credentials: true
  }
});
io.engine.use(sessionMiddleware);
const discordTrialBot = await initDiscordTrialBot(pool);
app.locals.discordTrialBot = discordTrialBot;
app.locals.discordBot = discordTrialBot?.bot || null;
setupTrialSockets(io, pool, discordTrialBot);

httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// ─── Event reminder cron scheduler ───────────────────────────────────────────
// Runs every minute; processes up to 100 due reminders per tick
cron.schedule('* * * * *', async () => {
  try {
    const due = await pool.query(
      `SELECT er.*, ue.title AS event_title, ue.event_date, ue.location
       FROM event_reminder er
       JOIN universityevent ue ON ue.event_id = er.event_id
       WHERE er.sent = FALSE AND er.remind_at <= NOW()
       LIMIT 100`
    );
    if (due.rows.length === 0) return;

    for (const r of due.rows) {
      const rsvps = await pool.query(
        `SELECT user_id FROM event_rsvp WHERE event_id = $1`,
        [r.event_id]
      );
      for (const { user_id } of rsvps.rows) {
        await pool.query(
          `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
           VALUES ($1, $2, 'event_reminder', $3, $4, $5)`,
          [user_id, r.uni_id,
           `Reminder: ${r.event_title}`,
           `${r.offset_label || 'Upcoming'}: ${r.event_title}`,
           '/dashboard']
        );
        sendEmailIfPreferred(pool, user_id, 'event_reminder', () =>
          buildEventReminderEmail({
            eventTitle: r.event_title,
            eventDate: r.event_date,
            location: r.location,
            offsetLabel: r.offset_label,
          })
        );
      }
      await pool.query(
        `UPDATE event_reminder SET sent = TRUE, sent_at = NOW() WHERE reminder_id = $1`,
        [r.reminder_id]
      );
    }
  } catch (err) {
    console.error('[cron/reminders] Error processing reminders:', err.message);
  }
});
// ─────────────────────────────────────────────────────────────────────────────
