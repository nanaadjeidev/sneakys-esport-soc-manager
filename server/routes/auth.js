import express from 'express';
import axios from 'axios';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { getValidDiscordToken, getUserGuilds, getUserProfile } from '../utils/discord.js';
import { generateVerificationCode, sendVerificationEmail } from '../utils/email.js';
import logger from '../utils/logger.js';
import { ctx, getIp } from '../utils/logContext.js';
import { findUniversityByEmail } from '../utils/universityEmailDomains.js';

const router = express.Router();

/**
 * Checks for any pending committee invites for the given Discord username and
 * assigns the user to those roles immediately. Safe to call on every session
 * load - it exits quickly when there are no pending invites.
 */
async function applyPendingCommitteeInvites(db, userId, discordUsername) {
  if (!discordUsername) return;
  try {
    const pendingInvites = await db.query(
      `SELECT pcm.id, pcm.uni_id, pcm.role_id, cr.role_name, u.uni_name
       FROM pending_committee_member pcm
       JOIN committeerole cr ON cr.role_id = pcm.role_id
       JOIN university u ON u.uni_id = pcm.uni_id
       WHERE LOWER(pcm.discord_username) = LOWER($1)`,
      [discordUsername]
    );
    for (const invite of pendingInvites.rows) {
      const yearResult = await db.query(
        'SELECT year_id FROM committee_year WHERE uni_id = $1 AND is_current = TRUE',
        [invite.uni_id]
      );
      const currentYearId = yearResult.rows[0]?.year_id ?? null;
      await db.query(
        `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active, year_id)
         VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE, $3) ON CONFLICT DO NOTHING`,
        [userId, invite.role_id, currentYearId]
      );
      await db.query(
        `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
         VALUES ($1, $2, 'committee_position', $3, $4, '/committee')`,
        [userId, invite.uni_id,
         `Welcome to the committee!`,
         `You've been automatically assigned as ${invite.role_name} at ${invite.uni_name}. Click to access your committee portal.`]
      );
      await db.query('DELETE FROM pending_committee_member WHERE id = $1', [invite.id]);
      logger.info('auth.pending_committee.auto_assigned', { event: 'auth.pending_committee.auto_assigned', userId, uniId: invite.uni_id, roleName: invite.role_name });
    }
  } catch (err) {
    logger.warn('auth.pending_committee.assign_failed', { event: 'auth.pending_committee.assign_failed', userId, error: err.message });
  }
}

/**
 * Checks for any pending team invites for the given Discord username and
 * adds the user to those teams immediately. Safe to call on every login.
 */
async function applyPendingTeamInvites(db, userId, discordUsername) {
  if (!discordUsername) return;
  try {
    const pending = await db.query(
      `SELECT tpi.id, tpi.team_id, t.team_name, u.uni_id, u.uni_name
       FROM team_pending_invite tpi
       JOIN team t ON t.team_id = tpi.team_id
       JOIN university u ON u.uni_id = t.uni_id
       WHERE LOWER(tpi.discord_username) = LOWER($1)`,
      [discordUsername]
    );
    for (const invite of pending.rows) {
      await db.query(
        `INSERT INTO teamuser (user_id, team_id, joined_at, is_active)
         VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
         ON CONFLICT DO NOTHING`,
        [userId, invite.team_id]
      );
      await db.query(
        `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
         VALUES ($1, $2, 'team_invite', $3, $4, $5)`,
        [userId, invite.uni_id,
         `You've been added to ${invite.team_name}!`,
         `You were pre-invited to ${invite.team_name} at ${invite.uni_name}. Welcome to the team!`,
         `/team/${invite.team_id}`]
      );
      await db.query('DELETE FROM team_pending_invite WHERE id = $1', [invite.id]);
      logger.info('auth.pending_team.auto_added', { event: 'auth.pending_team.auto_added', userId, teamId: invite.team_id, teamName: invite.team_name });
    }
  } catch (err) {
    logger.warn('auth.pending_team.assign_failed', { event: 'auth.pending_team.assign_failed', userId, error: err.message });
  }
}

// --- Schemas ---

const CallbackQuery = z.object({
  code: z.string({ required_error: 'code is required' }).min(1, 'code is required'),
});

const SendVerificationCodeBody = z.object({
  universityEmail: z.string({ required_error: 'university email is required' }).trim().toLowerCase().email('invalid email format'),
  personalEmail: z.string().trim().toLowerCase().email('invalid email format').optional().nullable(),
});

const VerifyCodeBody = z.object({
  code: z.string({ required_error: 'code is required' }).min(1, 'code is required'),
});

const JoinOpenUniversityBody = z.object({
  uni_id: z.coerce.number({ required_error: 'uni_id is required' }).int().positive(),
  personal_email: z.string({ required_error: 'personal_email is required' }).trim().toLowerCase().email('invalid email format'),
});

// --- Routes ---

// Discord OAuth endpoints
const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_OAUTH_URL = `${DISCORD_API_BASE}/oauth2/authorize`;
const DISCORD_TOKEN_URL = `${DISCORD_API_BASE}/oauth2/token`;
const DISCORD_USER_URL = `${DISCORD_API_BASE}/users/@me`;

// Route: GET /api/auth/discord
// Initiates Discord OAuth flow by redirecting to Discord's authorisation page
router.get('/discord', (req, res) => {
  const params = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID,
    redirect_uri: process.env.DISCORD_REDIRECT_URI,
    response_type: 'code',
    scope: 'identify guilds', // Request identity and guild (server) access
  });

  const discordAuthUrl = `${DISCORD_OAUTH_URL}?${params}`;
  res.redirect(discordAuthUrl);
});

// Route: GET /api/auth/callback
// Handles the OAuth callback from Discord after user authorises
router.get('/callback', validate(CallbackQuery, 'query'), async (req, res) => {
  const { code } = req.query;

  try {
    // Exchange authorisation code for access token
    const tokenResponse = await axios.post(
      DISCORD_TOKEN_URL,
      new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: process.env.DISCORD_REDIRECT_URI,
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    const { access_token, refresh_token, expires_in } = tokenResponse.data;

    // Calculate token expiration time
    const tokenExpiresAt = new Date(Date.now() + expires_in * 1000);

    // Fetch user information from Discord
    const userResponse = await axios.get(DISCORD_USER_URL, {
      headers: {
        Authorization: `Bearer ${access_token}`,
      },
    });

    const discordUser = userResponse.data;

    // Check if user already exists in database
    const existingUserResult = await req.db.query(
      'SELECT user_id FROM "User" WHERE discord_id = $1',
      [discordUser.id]
    );

    let user;
    let isNewUser = false;

    if (existingUserResult.rows.length > 0) {
      // User exists, update their info and tokens
      const avatarUrl = discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
        : null;

      const updateResult = await req.db.query(
        `UPDATE "User"
         SET avatar_url = $1,
             discord_access_token = $2,
             discord_refresh_token = $3,
             discord_token_expires_at = $4,
             display_name = $5
         WHERE discord_id = $6
         RETURNING *`,
        [avatarUrl, access_token, refresh_token, tokenExpiresAt, discordUser.global_name || discordUser.username, discordUser.id]
      );

      user = updateResult.rows[0];
      logger.info('auth.login', {
        event: 'auth.login',
        userId: user.user_id,
        username: user.username,
        discordId: discordUser.id,
        ip: getIp(req),
      });
    } else {
      // Create new user with Discord information
      isNewUser = true;
      let username = discordUser.username || `user_${discordUser.id}`;
      const displayName = discordUser.global_name || discordUser.username || `User ${discordUser.id}`;
      const avatarUrl = discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
        : null;

      // If the username is already taken (e.g. by a soft-deleted account), append
      // a short Discord ID suffix to avoid a unique constraint violation.
      const taken = await req.db.query(
        'SELECT 1 FROM "User" WHERE username = $1',
        [username]
      );
      if (taken.rows.length > 0) {
        username = `${username}_${discordUser.id.slice(-6)}`;
      }

      const insertResult = await req.db.query(
        `INSERT INTO "User" (username, display_name, discord_id, avatar_url, verified,
                             discord_access_token, discord_refresh_token, discord_token_expires_at)
         VALUES ($1, $2, $3, $4, FALSE, $5, $6, $7)
         RETURNING *`,
        [username, displayName, discordUser.id, avatarUrl, access_token, refresh_token, tokenExpiresAt]
      );

      user = insertResult.rows[0];
      logger.info('auth.signup', {
        event: 'auth.signup',
        userId: user.user_id,
        username: user.username,
        discordId: discordUser.id,
        ip: getIp(req),
      });
    }

    // Store user in session
    req.session.userId = user.user_id;
    req.session.discordId = user.discord_id;

    // Fire-and-forget: auto-assign president role if this Discord ID was pre-registered on a university.
    //
    // Two cases handled:
    //   1. New user with no uni_id: we look up by discord_id alone, set their uni_id,
    //      assign the president committee role, then sync support server roles.
    //   2. Returning user whose uni_id already matches: same role assignment + sync.
    if (user.discord_id) {
      (async () => {
        try {
          // Look up any university that has this discord_id pre-registered as president.
          // If the user already has a uni_id, restrict to that university only.
          const presidentMatch = await req.db.query(
            `SELECT u.uni_id, cr.role_id, cr.role_name, u.uni_name
             FROM University u
             JOIN CommitteeRole cr ON cr.uni_id = u.uni_id AND cr.is_president = TRUE
             WHERE u.president_discord_id = $1
               AND ($2::int IS NULL OR u.uni_id = $2)`,
            [user.discord_id, user.uni_id || null]
          );
          if (presidentMatch.rows.length === 0) return;

          const match = presidentMatch.rows[0];

          // Only assign if no active president already exists for that university
          const existing = await req.db.query(
            `SELECT ucr.user_id FROM UserCommitteeRole ucr
             JOIN CommitteeRole cr ON cr.role_id = ucr.role_id
             WHERE cr.uni_id = $1 AND cr.is_president = TRUE AND ucr.is_active = TRUE`,
            [match.uni_id]
          );
          if (existing.rows.length > 0) return;

          // If the user has no uni_id yet, set it now so they land in the right university
          if (!user.uni_id) {
            await req.db.query(
              `UPDATE "User" SET uni_id = $1 WHERE user_id = $2`,
              [match.uni_id, user.user_id]
            );
            user = { ...user, uni_id: match.uni_id };
            logger.info('auth.president.uni_set', { event: 'auth.president.uni_set', userId: user.user_id, uniId: match.uni_id });
          }

          await req.db.query(
            `INSERT INTO UserCommitteeRole (user_id, role_id, assigned_at, is_active)
             VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
             ON CONFLICT DO NOTHING`,
            [user.user_id, match.role_id]
          );
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             VALUES ($1, $2, 'committee_added', $3, $4, '/committee')`,
            [user.user_id, match.uni_id, `Welcome, President!`, `You've been automatically assigned as President of ${match.uni_name}. Click to access your committee portal.`]
          );

          logger.info('auth.president.auto_assigned', { event: 'auth.president.auto_assigned', userId: user.user_id, uniId: match.uni_id });

          // Sync support server roles so the president role is assigned immediately
          req.app.locals.discordBot?.getFeature?.('supportServerSync')
            ?.syncUserInSupportServer(user.discord_id);
        } catch (err) {
          logger.warn('auth.president.auto_assign_failed', { event: 'auth.president.auto_assign_failed', userId: user.user_id, error: err.message });
        }
      })();
    }

    // Fire-and-forget: auto-assign any pending committee roles for this Discord username
    applyPendingCommitteeInvites(req.db, user.user_id, discordUser.username);

    // Fire-and-forget: auto-add to any teams pre-invited by Discord username
    applyPendingTeamInvites(req.db, user.user_id, discordUser.username);

    // Fire-and-forget: assign Discord verified role only for fully verified website members
    if (user.discord_id && user.uni_id && user.verified) {
      (async () => {
        try {
          const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
          if (!memberSync) return;
          const uniRes = await req.db.query(
            'SELECT discord_guild_id FROM university WHERE uni_id = $1',
            [user.uni_id]
          );
          const guildId = uniRes.rows[0]?.discord_guild_id;
          if (guildId) {
            await memberSync.assignVerifiedRole(guildId, user.discord_id);
          }
        } catch (err) {
          logger.warn('auth.discord_role.assign_failed', {
            event: 'auth.discord_role.assign_failed',
            userId: user.user_id,
            uniId: user.uni_id,
            discordId: user.discord_id,
            error: err.message,
          });
        }
      })();
    }

    // Fire-and-forget: auto-assign committee roles based on Discord guild roles the
    // user already holds. Covers returning members who gained Discord roles before
    // or between logins. Only runs when the user is linked to a university so the
    // correct guild can be resolved.
    if (user.discord_id && user.uni_id) {
      (async () => {
        try {
          const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
          if (!memberSync?.syncCommitteeRolesFromDiscord) return;
          await memberSync.syncCommitteeRolesFromDiscord(user.uni_id, user.user_id, user.discord_id);
        } catch (err) {
          logger.warn('auth.discord_committee_sync.failed', {
            event: 'auth.discord_committee_sync.failed',
            userId: user.user_id,
            uniId: user.uni_id,
            error: err.message,
          });
        }
      })();
    }

    // Always redirect to success - unverified users access the app in restricted mode
    // and can verify their university email from Settings.
    const baseUrl = process.env.DISCORD_REDIRECT_URI.replace('/api/auth/callback', '');
    const redirectPath = '/auth/success';

    // Explicitly save session to the store before redirecting.
    // Without this, the async write may not complete before the browser follows
    // the redirect and calls /api/auth/user, resulting in a 401 race condition.
    req.session.save((saveErr) => {
      if (saveErr) {
        logger.error('auth.session.save_failed', { event: 'auth.session.save_failed', error: saveErr.message, ip: getIp(req) });
        return res.redirect(`${baseUrl}/auth/error?message=Session+error`);
      }
      res.redirect(`${baseUrl}${redirectPath}`);
    });
  } catch (error) {
    logger.error('auth.oauth.callback_failed', {
      event: 'auth.oauth.callback_failed',
      error: error.response?.data || error.message,
      ip: getIp(req),
    });
    const baseUrl = process.env.DISCORD_REDIRECT_URI.replace('/api/auth/callback', '');
    res.redirect(`${baseUrl}/auth/error?message=Authentication+failed`);
  }
});

// Route: GET /api/auth/session-check - dev-only, no sensitive data
if (process.env.NODE_ENV !== 'production') {
  router.get('/session-check', (req, res) => {
    res.json({
      sessionId: req.sessionID ? req.sessionID.substring(0, 8) + '...' : null,
      hasUserId: !!req.session?.userId,
      cookieExpires: req.session?.cookie?.expires,
    });
  });
}

// Route: GET /api/auth/user
// Returns the currently authenticated user's information
router.get('/user', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const result = await req.db.query(
      `SELECT u.user_id, u.username, u.display_name, u.discord_id, u.avatar_url,
              u.university_email, u.personal_email, u.uni_id, u.secondary_uni_id, u.active_uni_id,
              u.verified, u.is_alumni, u.needs_reverification, u.is_platform_admin, u.created_at,
              COALESCE(auni.url_slug, uni.url_slug) AS uni_slug
       FROM "User" u
       LEFT JOIN university uni ON u.uni_id = uni.uni_id
       LEFT JOIN university auni ON u.active_uni_id = auni.uni_id
       WHERE u.user_id = $1`,
      [req.session.userId]
    );

    if (result.rows.length === 0) {
      // Session exists but user doesn't - clear session
      req.session.destroy();
      return res.status(401).json({ error: 'User not found' });
    }

    const userRow = result.rows[0];

    // Apply any pending committee invites for users who were pre-invited
    // while already having an active session (fire-and-forget).
    applyPendingCommitteeInvites(req.db, userRow.user_id, userRow.username);

    res.json({ user: userRow });
  } catch (error) {
    logger.error('auth.user.fetch_failed', ctx(req, { event: 'auth.user.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch user information' });
  }
});

// Route: POST /api/auth/logout
// Logs out the current user by destroying their session
router.post('/logout', (req, res) => {
  const logoutUserId = req.session.userId;
  req.session.destroy((err) => {
    if (err) {
      logger.error('auth.logout.failed', { event: 'auth.logout.failed', userId: logoutUserId, error: err.message });
      return res.status(500).json({ error: 'Failed to logout' });
    }
    logger.info('auth.logout', { event: 'auth.logout', userId: logoutUserId, ip: getIp(req) });
    res.json({ success: true, message: 'Logged out successfully' });
  });
});

// Route: GET /api/auth/discord-guilds
// Returns the user's Discord guilds (servers)
router.get('/discord-guilds', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get a valid access token (will refresh if needed)
    const accessToken = await getValidDiscordToken(req.db, req.session.userId);

    // Fetch user's guilds
    const guilds = await getUserGuilds(accessToken);

    res.json({ guilds });
  } catch (error) {
    if (error.code === 'DISCORD_TOKEN_REVOKED' || error.message === 'User has not connected Discord account') {
      return res.status(401).json({ error: 'Discord account must be reconnected', reconnect_required: true });
    }
    logger.error('auth.discord_guilds.fetch_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to fetch Discord guilds' });
  }
});

// Route: POST /api/auth/refresh-discord-profile
// Manually refresh user's Discord profile (avatar, display name)
router.post('/refresh-discord-profile', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get a valid access token (will refresh if needed)
    const accessToken = await getValidDiscordToken(req.db, req.session.userId);

    // Fetch updated profile from Discord
    const profile = await getUserProfile(accessToken);

    // Update database with fresh data
    const avatarUrl = profile.avatar
      ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
      : null;

    const result = await req.db.query(
      `UPDATE "User"
       SET avatar_url = $1,
           display_name = $2
       WHERE user_id = $3
       RETURNING user_id, username, display_name, discord_id, avatar_url,
                 university_email, personal_email, uni_id, verified, is_alumni, created_at`,
      [avatarUrl, profile.global_name || profile.username, req.session.userId]
    );

    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('auth.discord_profile.refresh_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to refresh Discord profile' });
  }
});

// Route: POST /api/auth/send-verification-code
// Sends a verification code to the user's university email
router.post('/send-verification-code', validate(SendVerificationCodeBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { universityEmail, personalEmail } = req.body;

  try {
    // Rate limiting: Check when the last code was sent
    const rateLimitResult = await req.db.query(
      `SELECT email_verification_code_expires_at,
              EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - (email_verification_code_expires_at - INTERVAL '15 minutes'))) as seconds_since_sent
       FROM "User"
       WHERE user_id = $1 AND email_verification_code IS NOT NULL`,
      [req.session.userId]
    );

    if (rateLimitResult.rows.length > 0) {
      const secondsSinceSent = rateLimitResult.rows[0].seconds_since_sent;
      const rateLimitSeconds = 60; // 1 minute cooldown

      if (secondsSinceSent < rateLimitSeconds) {
        const waitTime = Math.ceil(rateLimitSeconds - secondsSinceSent);
        return res.status(429).json({
          error: `Please wait ${waitTime} seconds before requesting a new code`,
          retryAfter: waitTime
        });
      }
    }

    // Check if university email is already used by another user
    const emailCheckResult = await req.db.query(
      'SELECT user_id FROM "User" WHERE university_email = $1 AND user_id != $2',
      [universityEmail, req.session.userId]
    );

    if (emailCheckResult.rows.length > 0) {
      return res.status(400).json({ error: 'This university email is already registered' });
    }

    const domain = universityEmail.split('@')[1];
    const university = await findUniversityByEmail(req.db, universityEmail);

    if (!university) {
      return res.status(404).json({
        error: 'University not registered',
        errorType: 'UNIVERSITY_NOT_FOUND',
        domain: domain,
        message: 'Your university is not yet registered on our platform.'
      });
    }

    // Generate verification code
    const verificationCode = generateVerificationCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    // Store pending emails and verification code in database
    await req.db.query(
      `UPDATE "User"
       SET pending_university_email = $1,
           pending_personal_email = $2,
           email_verification_code = $3,
           email_verification_code_expires_at = $4
       WHERE user_id = $5`,
      [universityEmail, personalEmail || null, verificationCode, expiresAt, req.session.userId]
    );

    // Send verification email
    await sendVerificationEmail(universityEmail, verificationCode, university.uni_name);

    logger.info('auth.verification_code.sent', ctx(req, {
      event: 'auth.verification_code.sent',
      uniId: university.uni_id,
      uniName: university.uni_name,
      emailDomain: university.matched_domain,
    }));

    res.json({
      success: true,
      message: 'Verification code sent to your email',
      university: university.uni_name
    });
  } catch (error) {
    logger.error('auth.verification_code.send_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to send verification code' });
  }
});

// Route: POST /api/auth/verify-code
// Verifies the code and completes email verification
router.post('/verify-code', validate(VerifyCodeBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { code } = req.body;

  try {
    // Get user's pending verification data (including current uni_id to detect university switches)
    const result = await req.db.query(
      `SELECT email_verification_code, email_verification_code_expires_at,
              pending_university_email, pending_personal_email, uni_id as current_uni_id
       FROM "User" WHERE user_id = $1`,
      [req.session.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];

    if (!user.email_verification_code || !user.pending_university_email) {
      return res.status(400).json({ error: 'No verification code pending' });
    }

    // Check if code has expired
    const now = new Date();
    const expiresAt = new Date(user.email_verification_code_expires_at);

    if (now > expiresAt) {
      return res.status(400).json({ error: 'Verification code has expired' });
    }

    // Verify code matches
    if (user.email_verification_code !== code) {
      return res.status(400).json({ error: 'Invalid verification code' });
    }

    const university = await findUniversityByEmail(req.db, user.pending_university_email);

    if (!university) {
      return res.status(400).json({ error: 'University not found' });
    }

    // If switching universities, mark the user inactive on their old university's active teams
    if (user.current_uni_id && user.current_uni_id !== university.uni_id) {
      const deactivateResult = await req.db.query(
        `UPDATE TeamUser tu
         SET is_active = FALSE
         FROM Team t
         WHERE tu.team_id = t.team_id
           AND tu.user_id = $1
           AND tu.is_active = TRUE
           AND t.uni_id = $2`,
        [req.session.userId, user.current_uni_id]
      );
      logger.info('auth.university.switched', ctx(req, {
        event: 'auth.university.switched',
        oldUniId: user.current_uni_id,
        newUniId: university.uni_id,
        newUniName: university.uni_name,
        teamsDeactivated: deactivateResult.rowCount,
      }));
    }

    // Update user with verified emails and university
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET university_email = pending_university_email,
           personal_email = COALESCE(pending_personal_email, personal_email),
           uni_id = $1,
           verified = TRUE,
           needs_reverification = FALSE,
           email_verification_code = NULL,
           email_verification_code_expires_at = NULL,
           pending_university_email = NULL,
           pending_personal_email = NULL
       WHERE user_id = $2
       RETURNING user_id, username, display_name, discord_id, avatar_url,
                 university_email, personal_email, uni_id, verified, is_alumni, needs_reverification, created_at`,
      [university.uni_id, req.session.userId]
    );

    const verifiedUser = updateResult.rows[0];

    logger.info('auth.email_verified', ctx(req, {
      event: 'auth.email_verified',
      uniId: university.uni_id,
      uniName: university.uni_name,
    }));

    // Fire-and-forget: assign Discord verified role now that the user is fully verified
    // Covers the case where the user was already in the Discord server before signing up
    if (verifiedUser.discord_id) {
      (async () => {
        try {
          const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
          if (!memberSync) return;
          const uniRes = await req.db.query(
            'SELECT discord_guild_id FROM university WHERE uni_id = $1',
            [verifiedUser.uni_id]
          );
          const guildId = uniRes.rows[0]?.discord_guild_id;
          if (guildId) {
            await memberSync.assignVerifiedRole(guildId, verifiedUser.discord_id);
          }
        } catch (err) {
          logger.warn('auth.discord_role.assign_failed', {
            event: 'auth.discord_role.assign_failed',
            userId: verifiedUser.user_id,
            uniId: verifiedUser.uni_id,
            discordId: verifiedUser.discord_id,
            trigger: 'email_verification',
            error: err.message,
          });
        }
      })();
    }

    // Fire-and-forget: auto-assign committee roles based on Discord guild roles.
    // This is the primary trigger point for new users - they get uni_id here for
    // the first time after email verification, so their guild roles can now be
    // checked against the committee role mappings.
    if (verifiedUser.discord_id && verifiedUser.uni_id) {
      (async () => {
        try {
          const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
          if (!memberSync?.syncCommitteeRolesFromDiscord) return;
          await memberSync.syncCommitteeRolesFromDiscord(verifiedUser.uni_id, verifiedUser.user_id, verifiedUser.discord_id);
        } catch (err) {
          logger.warn('auth.discord_committee_sync.failed', {
            event: 'auth.discord_committee_sync.failed',
            userId: verifiedUser.user_id,
            uniId: verifiedUser.uni_id,
            trigger: 'email_verification',
            error: err.message,
          });
        }
      })();
    }

    res.json({
      success: true,
      user: verifiedUser,
      university: university.uni_name
    });
  } catch (error) {
    logger.error('auth.verify_code.failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to verify code' });
  }
});

// Route: GET /api/auth/open-universities
// Returns all universities with open enrollment enabled (public, no auth required)
router.get('/open-universities', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT uni_id, uni_name, society_name, logo_url, url_slug
       FROM University
       WHERE open_enrollment = TRUE
       ORDER BY uni_name`
    );
    res.json({ universities: result.rows });
  } catch (error) {
    logger.error('auth.open_universities.fetch_failed', ctx(req, { event: 'auth.open_universities.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch open universities' });
  }
});

// Route: POST /api/auth/join-open-university
// Instantly joins an open-enrollment university using a personal email (no uni email required)
router.post('/join-open-university', validate(JoinOpenUniversityBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, personal_email } = req.body;

  try {
    // Check user isn't already in a university
    const userResult = await req.db.query(
      'SELECT uni_id FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    if (userResult.rows[0]?.uni_id) {
      return res.status(400).json({ error: 'You are already part of a university' });
    }

    // Check the university has open enrollment
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name FROM University WHERE uni_id = $1 AND open_enrollment = TRUE',
      [uni_id]
    );
    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'Open-enrollment university not found' });
    }

    // Check personal email not already in use
    const emailCheck = await req.db.query(
      'SELECT user_id FROM "User" WHERE personal_email = $1 AND user_id != $2',
      [personal_email, req.session.userId]
    );
    if (emailCheck.rows.length > 0) {
      return res.status(400).json({ error: 'This email is already registered to another account' });
    }

    // Assign user to university immediately - no email verification needed
    await req.db.query(
      `UPDATE "User"
       SET uni_id = $1, personal_email = $2, verified = TRUE
       WHERE user_id = $3`,
      [uni_id, personal_email, req.session.userId]
    );

    logger.info('auth.open_enrollment.joined', ctx(req, {
      event: 'auth.open_enrollment.joined',
      uniId: uni_id,
      uniName: uniResult.rows[0].uni_name,
    }));
    res.json({ success: true, university: uniResult.rows[0].uni_name });
  } catch (error) {
    logger.error('auth.open_enrollment.join_failed', ctx(req, { uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to join university' });
  }
});

// ─── Alumni Application Schemas ───────────────────────────────────────────────
const AlumniApplicationBody = z.object({
  uni_id: z.coerce.number().int().positive(),
  message: z.string().max(500).optional().nullable(),
});

const GetUniversitiesQuery = z.object({
  q: z.string().optional(),
});

/**
 * GET /api/auth/universities-list
 * Return all active universities for the alumni application university picker.
 */
router.get('/universities-list', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT uni_id, uni_name, email_domain, email_domains, logo_url
       FROM university
       WHERE is_disabled = FALSE
       ORDER BY uni_name ASC`
    );
    res.json({ universities: result.rows });
  } catch (error) {
    logger.error('auth.universities_list.failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to fetch universities' });
  }
});

/**
 * POST /api/auth/alumni-apply
 * Authenticated user submits an alumni application to a university.
 * The committee (manage_members) can then approve or reject it.
 */
router.post('/alumni-apply', validate(AlumniApplicationBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, message } = req.body;

  try {
    // University must exist and be active
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name FROM university WHERE uni_id = $1 AND is_disabled = FALSE',
      [uni_id]
    );
    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    // User must not already be a member of this university
    const userResult = await req.db.query(
      'SELECT user_id, uni_id, secondary_uni_id, is_alumni FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    const user = userResult.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.uni_id === uni_id || user.secondary_uni_id === uni_id) {
      return res.status(400).json({ error: 'You are already a member of this university' });
    }

    // Insert application - unique index on (user_id, uni_id) WHERE pending prevents duplicates
    await req.db.query(
      `INSERT INTO alumni_applications (user_id, uni_id, message)
       VALUES ($1, $2, $3)`,
      [req.session.userId, uni_id, message || null]
    );

    logger.info('auth.alumni_apply.submitted', ctx(req, {
      event: 'auth.alumni_apply.submitted',
      uniId: uni_id,
      uniName: uniResult.rows[0].uni_name,
    }));

    res.status(201).json({ success: true, university: uniResult.rows[0].uni_name });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ error: 'You already have a pending application for this university' });
    }
    logger.error('auth.alumni_apply.failed', ctx(req, { uniId: uni_id, error: error?.message }));
    res.status(500).json({ error: 'Failed to submit alumni application' });
  }
});

export default router;
