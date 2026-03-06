/**
 * Public Trials Routes
 *
 * These routes are publicly accessible (no authentication required)
 * for players to sign up for team trials.
 */

import express from 'express';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { sendEmailIfPreferred, buildTrialSignupConfirmationEmail } from '../utils/email.js';

const router = express.Router();

// Simple in-memory rate limiting (per IP address)
const signupRateLimit = new Map();
const RATE_LIMIT_WINDOW = 60 * 60 * 1000; // 1 hour
const MAX_SIGNUPS_PER_WINDOW = 5;

/**
 * Helper function to get client IP address
 */
const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    req.ip;
};

/**
 * Rate limiting middleware
 */
const checkRateLimit = (req, res, next) => {
  const ip = getClientIp(req);
  const now = Date.now();

  if (!signupRateLimit.has(ip)) {
    signupRateLimit.set(ip, []);
  }

  const attempts = signupRateLimit.get(ip);

  // Remove attempts outside the time window
  const recentAttempts = attempts.filter(timestamp => now - timestamp < RATE_LIMIT_WINDOW);

  if (recentAttempts.length >= MAX_SIGNUPS_PER_WINDOW) {
    return res.status(429).json({
      error: 'Too many signup attempts',
      message: 'You have exceeded the maximum number of signups allowed per hour. Please try again later.',
      retryAfter: RATE_LIMIT_WINDOW / 1000
    });
  }

  // Update the attempts list
  signupRateLimit.set(ip, recentAttempts);
  next();
};

/**
 * GET /api/trials/games/:game_id/characters
 * Fetch all active characters for a game (public endpoint)
 */
router.get('/games/:game_id/characters', async (req, res) => {
  const { game_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT character_id, character_name, character_type, icon_url, icon_main_url
       FROM GameCharacter
       WHERE game_id = $1 AND is_active = TRUE
       ORDER BY display_order, character_name`,
      [game_id]
    );

    res.json({ characters: result.rows });
  } catch (error) {
    logger.error('trials.characters.fetch_failed', ctx(req, { event: 'trials.characters.fetch_failed', error: error.message }));
    res.status(500).json({
      error: 'Failed to fetch characters',
      message: 'An error occurred while retrieving character data'
    });
  }
});

/**
 * GET /api/trials/games/:game_id/ranks
 * Fetch all ranks for a game (public endpoint)
 */
router.get('/games/:game_id/ranks', async (req, res) => {
  const { game_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT rank_id, rank_name, rank_tier, rank_order, icon_url
       FROM GameRank
       WHERE game_id = $1
       ORDER BY rank_order ASC`,
      [game_id]
    );

    // Format display name with tier
    const ranks = result.rows.map(rank => ({
      ...rank,
      display_name: rank.rank_tier ? `${rank.rank_name} ${rank.rank_tier}` : rank.rank_name,
    }));

    res.json({ ranks });
  } catch (error) {
    logger.error('trials.ranks.fetch_failed', ctx(req, { event: 'trials.ranks.fetch_failed', error: error.message }));
    res.status(500).json({
      error: 'Failed to fetch ranks',
      message: 'An error occurred while retrieving rank data'
    });
  }
});

/**
 * GET /api/trials/public/:url_slug/:game_name
 * Get active trial information for sign-up page (requires authentication)
 */
router.get('/public/:url_slug/:game_name', async (req, res) => {
  const { url_slug, game_name } = req.params;

  // Authentication required
  if (!req.session.userId) {
    return res.status(401).json({
      error: 'Authentication required',
      message: 'You must be logged in to view trials'
    });
  }

  try {
    // Look up university by url_slug
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name, society_name, url_slug FROM University WHERE url_slug = $1',
      [url_slug.toLowerCase()]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({
        error: 'University not found',
        message: 'No university exists with this URL'
      });
    }

    const university = uniResult.rows[0];

    // Convert URL-formatted game name (with hyphens) back to actual game name (with spaces)
    // e.g., "splatoon-3" -> "Splatoon 3"
    const actualGameName = game_name.replace(/-/g, ' ');

    // Look up game by name (case-insensitive)
    const gameResult = await req.db.query(
      'SELECT game_id, game_name FROM Game WHERE LOWER(game_name) = LOWER($1)',
      [actualGameName]
    );

    if (gameResult.rows.length === 0) {
      return res.status(404).json({
        error: 'Game not found',
        message: `No game found with name "${actualGameName}"`
      });
    }

    const game = gameResult.rows[0];

    // Find active trial for this university and game
    // Join with TrialTemplate to get character_role_mappings if available
    const trialResult = await req.db.query(
      `SELECT
        ts.trial_session_id,
        ts.title,
        ts.description,
        ts.status,
        ts.max_signups,
        ts.signup_deadline,
        ts.created_at,
        ts.custom_fields,
        ts.custom_role_config,
        ts.template_id,
        COALESCE(ts.character_role_mappings, tt.character_role_mappings) AS character_role_mappings,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id) as current_signups
      FROM TrialSession ts
      LEFT JOIN TrialTemplate tt ON ts.template_id = tt.template_id
      WHERE ts.uni_id = $1 AND ts.game_id = $2 AND ts.status = 'open'
      ORDER BY ts.created_at DESC
      LIMIT 1`,
      [university.uni_id, game.game_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({
        error: 'No active trial',
        message: `There are currently no open trials for ${game.game_name} at this university`
      });
    }

    const trial = trialResult.rows[0];

    // Check if deadline has passed
    if (trial.signup_deadline && new Date(trial.signup_deadline) < new Date()) {
      return res.status(400).json({
        error: 'Trial signup closed',
        message: 'The signup deadline for this trial has passed'
      });
    }

    // Check if max signups reached
    if (trial.max_signups && trial.current_signups >= trial.max_signups) {
      return res.status(400).json({
        error: 'Trial is full',
        message: 'This trial has reached the maximum number of signups'
      });
    }

    // Return trial information
    res.json({
      trial: {
        trial_session_id: trial.trial_session_id,
        uni_id: university.uni_id,
        uni_name: university.uni_name,
        society_name: university.society_name,
        url_slug: university.url_slug,
        game_id: game.game_id,
        game_name: game.game_name,
        title: trial.title,
        description: trial.description,
        status: trial.status,
        max_signups: trial.max_signups,
        current_signups: parseInt(trial.current_signups),
        signup_deadline: trial.signup_deadline,
        spots_remaining: trial.max_signups ? trial.max_signups - parseInt(trial.current_signups) : null,
        custom_fields: trial.custom_fields || [],
        custom_role_config: trial.custom_role_config || {},
        character_role_mappings: trial.character_role_mappings || null
      }
    });
  } catch (error) {
    logger.error('trials.info.fetch_failed', ctx(req, { event: 'trials.info.fetch_failed', error: error.message }));
    res.status(500).json({
      error: 'Failed to fetch trial information',
      message: 'An error occurred while retrieving trial details'
    });
  }
});

/**
 * POST /api/trials/public/:url_slug/:game_name/signup
 * Submit a trial sign-up (requires authentication)
 */
router.post('/public/:url_slug/:game_name/signup', checkRateLimit, async (req, res) => {
  const { url_slug, game_name } = req.params;

  // Authentication required
  if (!req.session.userId) {
    return res.status(401).json({
      error: 'Authentication required',
      message: 'You must be logged in to sign up for trials'
    });
  }

  const {
    custom_responses,
    rank_id
  } = req.body;

  try {
    // Get user information from database
    const userResult = await req.db.query(
      'SELECT username, display_name, COALESCE(university_email, personal_email) as email, uni_id FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];
    const player_name = user.display_name || user.username;
    const player_email = user.email;
    const user_discord_username = user.username;

    if (!player_email) {
      return res.status(403).json({
        error: 'Email required',
        code: 'email_required',
        message: 'You need to add an email to your account before signing up for trials. Please go to Settings to complete your profile.',
      });
    }
    // Look up university by url_slug
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name, is_premium FROM University WHERE url_slug = $1',
      [url_slug.toLowerCase()]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    const uni_id = uniResult.rows[0].uni_id;
    const uni_name = uniResult.rows[0].uni_name;
    const uni_is_premium = uniResult.rows[0].is_premium;

    // Convert URL-formatted game name (with hyphens) back to actual game name (with spaces)
    const actualGameName = game_name.replace(/-/g, ' ');

    // Look up game by name
    const gameResult = await req.db.query(
      'SELECT game_id FROM Game WHERE LOWER(game_name) = LOWER($1)',
      [actualGameName]
    );

    if (gameResult.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }

    const game_id = gameResult.rows[0].game_id;

    // Find active trial
    const trialResult = await req.db.query(
      `SELECT
        trial_session_id,
        status,
        max_signups,
        signup_deadline,
        auto_accept,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = TrialSession.trial_session_id) as current_signups
      FROM TrialSession
      WHERE uni_id = $1 AND game_id = $2 AND status = 'open'
      ORDER BY created_at DESC
      LIMIT 1`,
      [uni_id, game_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({
        error: 'No active trial',
        message: 'There are currently no open trials for this game'
      });
    }

    const trial = trialResult.rows[0];

    // Check if trial is still open
    if (trial.status !== 'open') {
      return res.status(400).json({
        error: 'Trial is closed',
        message: 'This trial is no longer accepting signups'
      });
    }

    // Check deadline
    if (trial.signup_deadline && new Date(trial.signup_deadline) < new Date()) {
      return res.status(400).json({
        error: 'Signup deadline passed',
        message: 'The signup deadline for this trial has passed'
      });
    }

    // Check max signups — premium unis allow waitlist overflow, free unis block
    const isFull = trial.max_signups && parseInt(trial.current_signups) >= trial.max_signups;
    const useWaitlist = isFull && uni_is_premium;
    if (isFull && !uni_is_premium) {
      return res.status(400).json({
        error: 'Trial is full',
        message: 'This trial has reached the maximum number of signups'
      });
    }

    // Check for duplicate user (one signup per user per trial)
    const duplicateCheck = await req.db.query(
      'SELECT signup_id FROM TrialSignup WHERE trial_session_id = $1 AND user_id = $2',
      [trial.trial_session_id, req.session.userId]
    );

    if (duplicateCheck.rows.length > 0) {
      return res.status(409).json({
        error: 'Already signed up',
        message: 'You have already signed up for this trial'
      });
    }

    // Validate main_characters if present in custom_responses
    if (custom_responses && custom_responses.main_characters) {
      const charSelection = custom_responses.main_characters;

      // Handle both old format (array) and new format (object with character_ids and main_character_id)
      let characterIds;
      if (Array.isArray(charSelection)) {
        // Old format - just an array of IDs
        characterIds = charSelection;
      } else if (charSelection.character_ids && Array.isArray(charSelection.character_ids)) {
        // New format - object with character_ids array and main_character_id
        characterIds = charSelection.character_ids;

        // Validate main_character_id is in the character_ids array
        if (charSelection.main_character_id && !characterIds.includes(charSelection.main_character_id)) {
          return res.status(400).json({
            error: 'Invalid main character',
            message: 'Main character must be one of the selected characters'
          });
        }
      } else {
        return res.status(400).json({
          error: 'Invalid character selection',
          message: 'Please select at least one character'
        });
      }

      if (characterIds.length === 0) {
        return res.status(400).json({
          error: 'Invalid character selection',
          message: 'Please select at least one character'
        });
      }

      // Validate all character IDs exist and are active for this game
      const validChars = await req.db.query(
        `SELECT character_id FROM GameCharacter
         WHERE game_id = $1 AND character_id = ANY($2) AND is_active = TRUE`,
        [game_id, characterIds]
      );

      if (validChars.rows.length !== characterIds.length) {
        // Check if characters exist but belong to a different game
        const wrongGameChars = await req.db.query(
          `SELECT gc.character_id, gc.character_name, g.game_name
           FROM GameCharacter gc
           JOIN Game g ON gc.game_id = g.game_id
           WHERE gc.character_id = ANY($1) AND gc.game_id != $2`,
          [characterIds, game_id]
        );

        if (wrongGameChars.rows.length > 0) {
          const wrongGame = wrongGameChars.rows[0].game_name;
          return res.status(400).json({
            error: 'Invalid character selection',
            message: `Selected characters belong to ${wrongGame}, not this game. Please select characters for the correct game.`
          });
        }

        return res.status(400).json({
          error: 'Invalid character selection',
          message: 'One or more selected characters are invalid or inactive'
        });
      }
    }

    // Determine signup status: waitlist if full (premium unis only), otherwise auto_accept logic
    const signupStatus = useWaitlist ? 'waitlist' : (trial.auto_accept ? 'accepted' : 'pending');

    // Determine preferred contact (discord if they have a discord username, otherwise email)
    const preferred_contact = user_discord_username ? 'discord' : 'email';

    // Insert the signup (all form data is in custom_responses now)
    const signupResult = await req.db.query(
      `INSERT INTO TrialSignup (
        trial_session_id,
        player_name,
        player_email,
        user_id,
        preferred_contact,
        discord_username,
        custom_responses,
        status,
        rank_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING signup_id`,
      [
        trial.trial_session_id,
        player_name.trim(),
        player_email.toLowerCase().trim(),
        req.session.userId,
        preferred_contact,
        user_discord_username || null,
        custom_responses ? JSON.stringify(custom_responses) : '{}',
        signupStatus,
        rank_id || null
      ]
    );

    // Record this signup attempt for rate limiting
    const ip = getClientIp(req);
    const attempts = signupRateLimit.get(ip) || [];
    attempts.push(Date.now());
    signupRateLimit.set(ip, attempts);

    logger.info('trial.signup.created', ctx(req, {
      event: 'trial.signup.created',
      signupId: signupResult.rows[0].signup_id,
      trialSessionId: trial.trial_session_id,
      uniId: trial.uni_id,
      gameName: actualGameName,
      status: signupStatus,
      isWaitlist: signupStatus === 'waitlist',
      rankId: rank_id ?? null,
    }));

    sendEmailIfPreferred(req.db, req.session.userId, 'trial_signup_confirmation', () =>
      buildTrialSignupConfirmationEmail({
        gameName: actualGameName,
        uniName: uni_name,
        trialDate: trial.signup_deadline
          ? new Date(trial.signup_deadline).toLocaleDateString('en-GB')
          : null,
      })
    );

    res.status(201).json({
      success: true,
      signup_id: signupResult.rows[0].signup_id,
      status: signupStatus,
      on_waitlist: signupStatus === 'waitlist',
      message: signupStatus === 'waitlist'
        ? 'The trial is full. You have been added to the waitlist and will be notified if a spot opens up.'
        : 'Successfully signed up for trials! The committee will review your application.',
    });
  } catch (error) {
    logger.error('trial.signup.create_failed', ctx(req, { error: error.message }));
    res.status(500).json({
      error: 'Failed to submit signup',
      message: 'An error occurred while processing your signup. Please try again.'
    });
  }
});

export default router;
