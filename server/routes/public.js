/**
 * Public University Profile Routes
 * Unauthenticated endpoints for public-facing university pages
 */

import express from 'express';
import rateLimit from 'express-rate-limit';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES } from '../utils/auditLog.js';
import { sendEmailIfPreferred, buildEventRsvpEmail } from '../utils/email.js';
import { sendPushToUser } from '../utils/push.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { sanitizeText } from '../utils/sanitize.js';

const router = express.Router();

const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many reports submitted, please try again later.' },
});

/**
 * Resolve a university by url_slug or numeric uni_id
 */
async function resolveUni(db, slug) {
  const r = await db.query(
    `SELECT uni_id, uni_name, society_name, email_domain, email_domains, logo_url, url_slug,
            is_premium, is_disabled, discord_guild_id, discord_announcement_channel_ids,
            discord_default_category_id, discord_staging_voice_id,
            discord_announcements_channel_id, discord_verified_role_id,
            open_enrollment
     FROM university
     WHERE url_slug = $1 OR uni_id::text = $1
     LIMIT 1`,
    [slug]
  );
  return r.rows[0] || null;
}

/**
 * Returns true and sends a 410 response if the university is disabled.
 * Use as: if (rejectIfDisabled(uni, res)) return;
 */
function rejectIfDisabled(uni, res) {
  if (uni.is_disabled) {
    res.status(410).json({ error: 'This university page is no longer available.' });
    return true;
  }
  return false;
}

/**
 * GET /api/university/twitch-live?channel=channelname
 * Server-side Twitch Helix proxy - keeps client credentials off the client.
 * Requires TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in env.
 * NOTE: must be registered before /:slug to avoid slug wildcard capture.
 */
const twitchTokenCache = { token: null, expiresAt: 0 };
async function getTwitchAppToken() {
  if (twitchTokenCache.token && Date.now() < twitchTokenCache.expiresAt) {
    return twitchTokenCache.token;
  }
  const { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET } = process.env;
  if (!TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET) return null;

  const resp = await fetch(
    `https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(TWITCH_CLIENT_ID)}&client_secret=${encodeURIComponent(TWITCH_CLIENT_SECRET)}&grant_type=client_credentials`,
    { method: 'POST' }
  );
  if (!resp.ok) return null;
  const data = await resp.json();
  twitchTokenCache.token = data.access_token;
  twitchTokenCache.expiresAt = Date.now() + (data.expires_in - 60) * 1000;
  return twitchTokenCache.token;
}

const twitchLiveLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests' },
});

router.get('/twitch-live', twitchLiveLimiter, async (req, res) => {
  const channel = (req.query.channel || '').toString().trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!channel) return res.status(400).json({ error: 'Missing channel parameter' });

  const { TWITCH_CLIENT_ID } = process.env;
  if (!TWITCH_CLIENT_ID) return res.json({ is_live: false, error: 'Twitch not configured' });

  try {
    const token = await getTwitchAppToken();
    if (!token) return res.json({ is_live: false });

    const resp = await fetch(`https://api.twitch.tv/helix/streams?user_login=${encodeURIComponent(channel)}`, {
      headers: {
        'Client-ID': TWITCH_CLIENT_ID,
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!resp.ok) return res.json({ is_live: false });
    const data = await resp.json();
    const stream = data.data?.[0];
    if (!stream) return res.json({ is_live: false });

    res.json({
      is_live: true,
      title: stream.title,
      game_name: stream.game_name,
      viewer_count: stream.viewer_count,
      thumbnail_url: stream.thumbnail_url,
      started_at: stream.started_at,
    });
  } catch (error) {
    logger.error('public.twitch_live.fetch_failed', ctx(req, { event: 'public.twitch_live.fetch_failed', error: error.message }));
    res.json({ is_live: false });
  }
});

/**
 * GET /api/university/youtube-live?type=handle|channel_id|custom&value=...
 * Server-side YouTube Data API proxy - keeps API key off the client.
 * Requires YOUTUBE_API_KEY in env.
 * NOTE: must be registered before /:slug to avoid slug wildcard capture.
 */
const youtubeLiveLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests' },
});

router.get('/youtube-live', youtubeLiveLimiter, async (req, res) => {
  const type = (req.query.type || '').toString().trim();
  const value = (req.query.value || '').toString().trim();

  const VALID_TYPES = ['handle', 'channel_id', 'custom'];
  if (!VALID_TYPES.includes(type) || !value || value.length > 100) {
    return res.status(400).json({ error: 'Invalid parameters' });
  }

  const { YOUTUBE_API_KEY } = process.env;
  if (!YOUTUBE_API_KEY) return res.json({ is_live: false, error: 'YouTube not configured' });

  try {
    let channelId = type === 'channel_id' ? value : null;
    if (!channelId) {
      const searchResp = await fetch(
        `https://www.googleapis.com/youtube/v3/channels?part=id,snippet&${type === 'handle' ? `forHandle=${encodeURIComponent('@' + value)}` : `forUsername=${encodeURIComponent(value)}`}&key=${YOUTUBE_API_KEY}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!searchResp.ok) return res.json({ is_live: false });
      const searchData = await searchResp.json();
      channelId = searchData.items?.[0]?.id;
      if (!channelId) return res.json({ is_live: false });
    }

    const liveResp = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${encodeURIComponent(channelId)}&eventType=live&type=video&key=${YOUTUBE_API_KEY}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!liveResp.ok) return res.json({ is_live: false });
    const liveData = await liveResp.json();
    const item = liveData.items?.[0];
    if (!item) return res.json({ is_live: false });

    res.json({
      is_live: true,
      title: item.snippet?.title,
      thumbnail_url: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url,
      channel_name: item.snippet?.channelTitle,
      video_id: item.id?.videoId,
    });
  } catch (error) {
    logger.error('public.youtube_live.fetch_failed', ctx(req, { event: 'public.youtube_live.fetch_failed', error: error.message }));
    res.json({ is_live: false });
  }
});

/**
 * GET /api/university/oembed?url=...
 * Server-side oEmbed proxy for social posts (Twitter/X, TikTok).
 * NOTE: must be registered before /:slug to avoid slug wildcard capture.
 */
const OEMBED_ALLOWLIST = [
  { pattern: /^https:\/\/(www\.)?(twitter\.com|x\.com)\//, endpoint: 'https://publish.twitter.com/oembed' },
  { pattern: /^https:\/\/(www\.)?tiktok\.com\//, endpoint: 'https://www.tiktok.com/oembed' },
];

const oembedLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests' },
});

router.get('/oembed', oembedLimiter, async (req, res) => {
  const url = (req.query.url || '').toString().trim();
  if (!url) return res.status(400).json({ error: 'Missing url parameter' });

  const allowed = OEMBED_ALLOWLIST.find(a => a.pattern.test(url));
  if (!allowed) return res.status(400).json({ error: 'URL not in allowlist' });

  try {
    const oembedUrl = `${allowed.endpoint}?url=${encodeURIComponent(url)}`;
    const resp = await fetch(oembedUrl, {
      headers: { 'User-Agent': 'EsportSocManager/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return res.status(502).json({ error: 'oEmbed provider error' });
    const data = await resp.json();
    res.json({ html: data.html, author_name: data.author_name, provider_name: data.provider_name });
  } catch (error) {
    logger.error('public.oembed.fetch_failed', ctx(req, { event: 'public.oembed.fetch_failed', error: error.message }));
    res.status(502).json({ error: 'Failed to fetch embed' });
  }
});

/**
 * GET /api/university/:slug
 * Get university profile: uni info + page config + visible sections
 */
router.get('/:slug', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const [configRes, sectionsRes] = await Promise.all([
      req.db.query(
        `SELECT uni_id, hero_title, hero_subtitle, hero_image_url, about_text,
                accent_color, bg_color, card_color, text_color, discord_widget_url,
                left_sidebar_width, right_sidebar_width, social_links, teams_visibility,
                title_style, subtitle_style, contact_info, committee_tab_layout, updated_at
         FROM universitypageconfig WHERE uni_id = $1`,
        [uni.uni_id]
      ),
      req.db.query(
        `SELECT section_id, uni_id, section_type, position, is_visible, config, created_at
         FROM universitypagesection
         WHERE uni_id = $1 AND is_visible = TRUE
           AND (config->>'audience' IS NULL OR config->>'audience' = 'external')
         ORDER BY position ASC`,
        [uni.uni_id]
      ),
    ]);

    res.json({
      uni_id: uni.uni_id,
      uni_name: uni.uni_name,
      society_name: uni.society_name,
      email_domain: uni.email_domain,
      logo_url: uni.logo_url,
      url_slug: uni.url_slug,
      is_premium: uni.is_premium || false,
      config: configRes.rows[0] || null,
      sections: sectionsRes.rows,
    });
  } catch (error) {
    logger.error('public.university.fetch_failed', ctx(req, { event: 'public.university.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch university profile' });
  }
});

/**
 * GET /api/university/:slug/teams
 * Get public team list, respecting visibility settings
 */
router.get('/:slug/teams', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const configRes = await req.db.query(
      `SELECT teams_visibility FROM universitypageconfig WHERE uni_id = $1`,
      [uni.uni_id]
    );
    const teamsVisibility = configRes.rows[0]?.teams_visibility || {};
    const hiddenIds = teamsVisibility.hidden_team_ids || [];
    const anonymousIds = teamsVisibility.anonymous_team_ids || [];
    const hiddenMemberIds = teamsVisibility.hidden_member_ids || {};

    const result = await req.db.query(
      `SELECT
        t.team_id,
        t.team_name,
        t.team_type,
        t.team_rating,
        t.is_active,
        t.captain_id,
        t.nse_link,
        t.nuel_link,
        t.logo_url,
        t.category_id,
        tc.name AS category_name,
        t.category_rank,
        g.game_id,
        g.game_name,
        g.image_url AS game_image_url,
        u.display_name AS captain_name,
        u.username AS captain_username,
        u.avatar_url AS captain_avatar,
        (SELECT COUNT(*) FROM teamuser tu2 WHERE tu2.team_id = t.team_id AND tu2.is_active = TRUE) AS member_count,
        COALESCE(
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'user_id', tu.user_id,
              'username', mu.username,
              'display_name', mu.display_name,
              'avatar_url', mu.avatar_url,
              'player_role', tu.player_role,
              'is_captain', (tu.user_id = t.captain_id)
            ) ORDER BY
              CASE WHEN tu.user_id = t.captain_id THEN 0 ELSE 1 END,
              tu.joined_at ASC
          ) FILTER (WHERE tu.user_id IS NOT NULL),
          '[]'
        ) AS members
      FROM team t
      JOIN game g ON t.game_id = g.game_id
      LEFT JOIN "User" u ON t.captain_id = u.user_id
      LEFT JOIN teamuser tu ON t.team_id = tu.team_id AND tu.is_active = TRUE
      LEFT JOIN "User" mu ON tu.user_id = mu.user_id
      LEFT JOIN team_category tc ON tc.category_id = t.category_id
      WHERE t.uni_id = $1
      GROUP BY t.team_id, t.team_name, t.team_type, t.team_rating, t.is_active, t.captain_id,
               t.nse_link, t.nuel_link, t.logo_url, t.category_id, tc.name, t.category_rank,
               g.game_id, g.game_name, g.image_url, u.display_name, u.username, u.avatar_url
      ORDER BY g.game_name, t.team_name`,
      [uni.uni_id]
    );

    const teams = result.rows
      .filter((t) => !hiddenIds.includes(t.team_id))
      .map((t) => {
        const hiddenForTeam = hiddenMemberIds[String(t.team_id)] || [];
        const filteredMembers = (t.members || []).filter((m) => !hiddenForTeam.includes(m.user_id));
        if (anonymousIds.includes(t.team_id)) {
          return {
            ...t,
            captain_name: null,
            captain_avatar: null,
            members: filteredMembers.map((m) => ({ ...m, display_name: 'Anonymous', avatar_url: null })),
          };
        }
        return { ...t, members: filteredMembers };
      });

    res.json({ teams });
  } catch (error) {
    logger.error('public.teams.fetch_failed', ctx(req, { event: 'public.teams.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

/**
 * GET /api/university/:slug/events
 * Get merged events (manual + open trial sessions), upcoming first
 */
router.get('/:slug/events', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const sessionUserId = req.session?.userId || null;

    const [eventsRes, trialsRes] = await Promise.all([
      req.db.query(
        `SELECT
          e.event_id,
          e.uni_id,
          e.title,
          e.description,
          e.event_date,
          e.end_date,
          e.location,
          e.game_id,
          g.game_name,
          g.image_url AS game_image_url,
          e.banner_image_url,
          e.event_type,
          e.link_url,
          e.is_members_only,
          e.visible_to_outside,
          FALSE AS is_trial,
          NULL AS game_slug,
          (SELECT COUNT(*) FROM event_rsvp er WHERE er.event_id = e.event_id AND er.status = 'going')::int AS rsvp_going_count,
          (SELECT COUNT(*) FROM event_rsvp er WHERE er.event_id = e.event_id AND er.status = 'tentative')::int AS rsvp_tentative_count,
          (SELECT er2.status FROM event_rsvp er2 WHERE er2.event_id = e.event_id AND er2.user_id = $2) AS my_rsvp_status
        FROM universityevent e
        LEFT JOIN game g ON e.game_id = g.game_id
        WHERE e.uni_id = $1 AND e.is_visible = TRUE AND e.event_date >= NOW() - INTERVAL '1 day'
          AND (
            e.visible_to_outside = TRUE
            OR EXISTS (
              SELECT 1 FROM "User" u
              WHERE u.user_id = $2 AND (u.uni_id = $1 OR u.secondary_uni_id = $1)
            )
          )
        ORDER BY e.event_date ASC`,
        [uni.uni_id, sessionUserId]
      ),
      req.db.query(
        `SELECT
          ts.trial_session_id AS event_id,
          ts.uni_id,
          COALESCE(g.game_name, 'Unknown') || ' Tryouts' AS title,
          NULL AS description,
          ts.created_at AS event_date,
          NULL AS end_date,
          NULL AS location,
          ts.game_id,
          g.game_name,
          g.image_url AS game_image_url,
          NULL AS banner_image_url,
          'trial' AS event_type,
          NULL AS link_url,
          TRUE AS is_trial,
          LOWER(REPLACE(g.game_name, ' ', '-')) AS game_slug,
          0 AS rsvp_going_count,
          0 AS rsvp_tentative_count,
          NULL AS my_rsvp_status
        FROM trialsession ts
        LEFT JOIN game g ON ts.game_id = g.game_id
        WHERE ts.uni_id = $1 AND ts.status = 'open'
        ORDER BY ts.created_at DESC`,
        [uni.uni_id]
      ),
    ]);

    const allEvents = [...eventsRes.rows, ...trialsRes.rows].sort(
      (a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime()
    );

    res.json({ events: allEvents });
  } catch (error) {
    logger.error('public.events.fetch_failed', ctx(req, { event: 'public.events.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

// ─── RSVP endpoints ───────────────────────────────────────────────────────────

/**
 * GET /api/university/:slug/events/:event_id/rsvp
 * Returns the authenticated user's RSVP status for an event
 */
router.get('/:slug/events/:event_id/rsvp', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { slug, event_id } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const result = await req.db.query(
      `SELECT status FROM event_rsvp
       WHERE event_id = $1 AND user_id = $2`,
      [event_id, req.session.userId]
    );
    res.json({ status: result.rows[0]?.status || null });
  } catch (err) {
    logger.error('public.rsvp.get_failed', ctx(req, { event: 'public.rsvp.get_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to fetch RSVP status' });
  }
});

/**
 * POST /api/university/:slug/events/:event_id/rsvp
 * Upsert the authenticated user's RSVP for an event
 * Body: { status: 'going' | 'tentative' }
 */
router.post('/:slug/events/:event_id/rsvp', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { slug, event_id } = req.params;
  const { status } = req.body;

  if (!['going', 'tentative'].includes(status)) {
    return res.status(400).json({ error: 'status must be "going" or "tentative"' });
  }

  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    // Verify event belongs to this university
    const evRes = await req.db.query(
      `SELECT event_id, title, event_date, location, is_members_only FROM universityevent WHERE event_id = $1 AND uni_id = $2`,
      [event_id, uni.uni_id]
    );
    if (!evRes.rows[0]) return res.status(404).json({ error: 'Event not found' });
    const ev = evRes.rows[0];

    // Enforce members-only restriction
    if (ev.is_members_only) {
      const userRes = await req.db.query(
        `SELECT uni_id, secondary_uni_id FROM "User" WHERE user_id = $1`,
        [req.session.userId]
      );
      const u = userRes.rows[0];
      const isMember = u && (u.uni_id === uni.uni_id || u.secondary_uni_id === uni.uni_id);
      if (!isMember) {
        return res.status(403).json({ error: 'This event is for society members only' });
      }
    }

    await req.db.query(
      `INSERT INTO event_rsvp (event_id, user_id, status, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (event_id, user_id) DO UPDATE
         SET status = EXCLUDED.status, updated_at = NOW()`,
      [event_id, req.session.userId, status]
    );

    // In-app notification
    await req.db.query(
      `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
       VALUES ($1, $2, 'event_rsvp_update', $3, $4, $5)`,
      [req.session.userId, uni.uni_id,
       `RSVP confirmed: ${ev.title}`,
       `You are marked as "${status}" for ${ev.title}.`,
       `/university/${slug}/events`]
    );

    logCommitteeAction(req.db, uni.uni_id, req.session.userId,
      ACTION_TYPES.RSVP_EVENT, TARGET_TYPES.EVENT, parseInt(event_id), { status });

    sendEmailIfPreferred(req.db, req.session.userId, 'event_rsvp_update', () =>
      buildEventRsvpEmail({
        eventTitle: ev.title,
        rsvpStatus: status,
        eventDate: ev.event_date,
        location: ev.location,
        uniName: uni.uni_name,
        uniSlug: slug,
      })
    );
    sendPushToUser(req.db, req.session.userId, {
      title: `RSVP confirmed: ${ev.title}`,
      body: `You are marked as "${status}" for ${ev.title}.`,
      url: `/university/${slug}/events`,
    }, 'event_rsvp_update');

    res.json({ success: true, status });
  } catch (err) {
    logger.error('public.rsvp.save_failed', ctx(req, { event: 'public.rsvp.save_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to save RSVP' });
  }
});

/**
 * DELETE /api/university/:slug/events/:event_id/rsvp
 * Removes the authenticated user's RSVP for an event
 */
router.delete('/:slug/events/:event_id/rsvp', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { slug, event_id } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    await req.db.query(
      `DELETE FROM event_rsvp WHERE event_id = $1 AND user_id = $2`,
      [event_id, req.session.userId]
    );
    res.json({ success: true });
  } catch (err) {
    logger.error('public.rsvp.remove_failed', ctx(req, { event: 'public.rsvp.remove_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to remove RSVP' });
  }
});

/**
 * GET /api/university/:slug/achievements
 * Get visible achievements ordered by display_order
 */
router.get('/:slug/achievements', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const result = await req.db.query(
      `SELECT
        a.achievement_id,
        a.uni_id,
        a.competition,
        a.game_id,
        g.game_name,
        g.image_url AS game_image_url,
        a.season,
        a.placement,
        a.team_name,
        a.team_id,
        a.link_url,
        a.display_order
      FROM universityachievement a
      LEFT JOIN game g ON a.game_id = g.game_id
      WHERE a.uni_id = $1 AND a.is_visible = TRUE
      ORDER BY a.display_order ASC, a.achievement_id DESC`,
      [uni.uni_id]
    );

    res.json({ achievements: result.rows });
  } catch (error) {
    logger.error('public.achievements.fetch_failed', ctx(req, { event: 'public.achievements.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch achievements' });
  }
});

/**
 * GET /api/university/:slug/articles
 * Get published articles (summary only, no content)
 */
router.get('/:slug/articles', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const result = await req.db.query(
      `SELECT
        a.article_id,
        a.uni_id,
        a.title,
        a.slug,
        a.cover_image_url,
        a.author_id,
        u.display_name AS author_name,
        a.is_published,
        a.published_at,
        a.created_at
      FROM universityarticle a
      LEFT JOIN "User" u ON a.author_id = u.user_id
      WHERE a.uni_id = $1 AND a.is_published = TRUE
      ORDER BY a.published_at DESC`,
      [uni.uni_id]
    );

    res.json({ articles: result.rows });
  } catch (error) {
    logger.error('public.articles.fetch_failed', ctx(req, { event: 'public.articles.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch articles' });
  }
});

/**
 * GET /api/university/:slug/articles/:article_slug
 * Get full article with content
 */
router.get('/:slug/articles/:article_slug', async (req, res) => {
  const { slug, article_slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const result = await req.db.query(
      `SELECT
        a.article_id,
        a.uni_id,
        a.title,
        a.slug,
        a.content,
        a.cover_image_url,
        a.author_id,
        u.display_name AS author_name,
        a.is_published,
        a.published_at,
        a.created_at,
        a.updated_at
      FROM universityarticle a
      LEFT JOIN "User" u ON a.author_id = u.user_id
      WHERE a.uni_id = $1 AND a.slug = $2 AND a.is_published = TRUE`,
      [uni.uni_id, article_slug]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Article not found' });
    }

    res.json({ article: result.rows[0] });
  } catch (error) {
    logger.error('public.article.fetch_failed', ctx(req, { event: 'public.article.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch article' });
  }
});

/**
 * GET /api/university/:slug/internal-sections
 * Returns internal (members-only) sections for authenticated uni members
 */
router.get('/:slug/internal-sections', async (req, res) => {
  const { slug } = req.params;
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    // Check that the requesting user belongs to this university (primary or secondary) and is verified
    const userRes = await req.db.query(
      `SELECT uni_id, secondary_uni_id, verified FROM "User" WHERE user_id = $1`,
      [req.session.userId]
    );
    const userUniId = userRes.rows[0]?.uni_id;
    const userSecondaryUniId = userRes.rows[0]?.secondary_uni_id;
    const userVerified = userRes.rows[0]?.verified;
    if (!userUniId || (userUniId !== uni.uni_id && userSecondaryUniId !== uni.uni_id)) {
      return res.status(403).json({ error: 'Not a member of this university' });
    }
    if (!userVerified) {
      return res.status(403).json({ error: 'Email verification required to view member content' });
    }

    const result = await req.db.query(
      `SELECT section_id, uni_id, section_type, position, is_visible, config, created_at
       FROM universitypagesection WHERE uni_id = $1 AND is_visible = TRUE
         AND config->>'audience' = 'internal'
       ORDER BY position ASC`,
      [uni.uni_id]
    );
    res.json({ sections: result.rows });
  } catch (error) {
    logger.error('public.internal_sections.fetch_failed', ctx(req, { event: 'public.internal_sections.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch internal sections' });
  }
});

/**
 * GET /api/university/:slug/announcements
 * Returns recent Discord messages from configured announcement channels,
 * filtered by hidden list.
 */
router.get('/:slug/announcements', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const channelIds = uni.discord_announcement_channel_ids || [];
    if (channelIds.length === 0) return res.json({ channels: [] });

    const announcementFeed = req.app.locals.discordBot?.getFeature?.('announcementFeed');
    if (!announcementFeed) return res.json({ channels: [] });

    const botClient = req.app.locals.discordBot?.client;

    // Fetch hidden message IDs for this uni
    const hiddenRes = await req.db.query(
      'SELECT message_id FROM discord_hidden_message WHERE uni_id = $1',
      [uni.uni_id]
    );
    const hiddenIds = new Set(hiddenRes.rows.map((r) => r.message_id));

    const channels = [];
    for (const channelId of channelIds) {
      const messages = await announcementFeed.getMessages(channelId, 10);
      const visible = messages.filter((m) => !hiddenIds.has(m.id)).slice(0, 5);
      const channel = await botClient?.channels?.fetch(channelId).catch(() => null);
      const channelName = channel?.name || channelId;
      channels.push({ channel_id: channelId, channel_name: channelName, guild_id: uni.discord_guild_id || null, messages: visible });
    }

    res.json({ channels });
  } catch (error) {
    logger.error('public.announcements.fetch_failed', ctx(req, { event: 'public.announcements.fetch_failed', error: error.message }));
    res.json({ channels: [] });
  }
});

/**
 * GET /api/university/:slug/committee
 * Public committee roster.
 * Returns current year label, active committee members (with custom_description),
 * and past year cohorts with their members.
 */
router.get('/:slug/committee', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    // Current year
    const yearResult = await req.db.query(
      `SELECT year_id, year_label FROM committee_year WHERE uni_id = $1 AND is_current = TRUE`,
      [uni.uni_id]
    );
    const currentYear = yearResult.rows[0] ?? null;

    // Active (current) committee members
    const currentResult = await req.db.query(
      `SELECT cr.role_id, cr.role_name, cr.role_order,
              u.user_id, u.username, u.display_name, u.avatar_url,
              ucr.custom_description
       FROM committeerole cr
       JOIN usercommitteerole ucr ON ucr.role_id = cr.role_id AND ucr.is_active = TRUE
       JOIN "User" u ON u.user_id = ucr.user_id AND u.is_deleted = FALSE
       WHERE cr.uni_id = $1
       ORDER BY cr.is_president DESC, cr.role_order ASC, cr.role_name ASC, u.display_name ASC`,
      [uni.uni_id]
    );

    // Past years with their members
    const pastYearsResult = await req.db.query(
      `SELECT cy.year_id, cy.year_label, cy.ended_at,
              cr.role_id, cr.role_name, cr.role_order,
              u.user_id, u.username, u.display_name, u.avatar_url,
              ucr.custom_description
       FROM committee_year cy
       JOIN usercommitteerole ucr ON ucr.year_id = cy.year_id
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       JOIN "User" u ON u.user_id = ucr.user_id AND u.is_deleted = FALSE
       WHERE cy.uni_id = $1 AND cy.is_current = FALSE
       ORDER BY cy.ended_at DESC, cr.role_order ASC, u.display_name ASC`,
      [uni.uni_id]
    );

    // Group past year rows into { year_id, year_label, members[] }
    const pastYearsMap = new Map();
    for (const row of pastYearsResult.rows) {
      if (!pastYearsMap.has(row.year_id)) {
        pastYearsMap.set(row.year_id, { year_id: row.year_id, year_label: row.year_label, ended_at: row.ended_at, members: [] });
      }
      pastYearsMap.get(row.year_id).members.push({
        role_id: row.role_id,
        role_name: row.role_name,
        role_order: row.role_order,
        user_id: row.user_id,
        username: row.username,
        display_name: row.display_name,
        avatar_url: row.avatar_url,
        custom_description: row.custom_description,
      });
    }

    res.json({
      current_year: currentYear,
      committee: currentResult.rows,
      past_years: Array.from(pastYearsMap.values()),
    });
  } catch (error) {
    logger.error('public.committee.fetch_failed', ctx(req, { event: 'public.committee.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch committee' });
  }
});

/**
 * GET /api/university/:slug/members
 * Public: returns public member list for this university.
 * Respects:
 *   - universitypageconfig.show_public_member_list (committee can disable entirely)
 *   - User.hide_from_member_list (individual opt-out)
 */
router.get('/:slug/members', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    // Check if the committee has disabled the public member list
    const configRes = await req.db.query(
      'SELECT show_public_member_list FROM universitypageconfig WHERE uni_id = $1',
      [uni.uni_id]
    );
    const showList = configRes.rows[0]?.show_public_member_list ?? true;

    if (!showList) {
      return res.json({ members: [], disabled: true });
    }

    const result = await req.db.query(
      `SELECT username, display_name, avatar_url
       FROM "User"
       WHERE uni_id = $1
         AND verified = TRUE
         AND is_deleted = FALSE
         AND COALESCE(hide_from_member_list, FALSE) = FALSE
       ORDER BY display_name ASC`,
      [uni.uni_id]
    );

    res.json({ members: result.rows, disabled: false });
  } catch (error) {
    logger.error('public.members.fetch_failed', ctx(req, { event: 'public.members.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch members' });
  }
});

/**
 * POST /api/university/:slug/report-player
 * Auth required. Submit an anonymous or named welfare report about a member.
 * Inserts into welfare_ticket. Identity is stored in anonymous_reporter_id
 * when is_anonymous = TRUE so committee never see the reporter.
 */
router.post('/:slug/report-player', reportLimiter, async (req, res) => {
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const { slug } = req.params;
  const {
    subject_username,
    subject,
    description,
    category = 'mental_health',
    urgency = 'medium',
    is_anonymous = false,
  } = req.body;

  if (!subject || typeof subject !== 'string' || subject.trim().length === 0 || subject.length > 200) {
    return res.status(400).json({ error: 'subject is required and must be 200 characters or fewer' });
  }
  if (!description || typeof description !== 'string' || description.trim().length === 0 || description.length > 3000) {
    return res.status(400).json({ error: 'description is required and must be 3000 characters or fewer' });
  }
  const VALID_CATS = ['mental_health', 'conflict', 'cheating', 'rule_breaking'];
  if (!VALID_CATS.includes(category)) {
    return res.status(400).json({ error: 'Invalid category' });
  }
  const VALID_URGENCY = ['low', 'medium', 'high'];
  if (!VALID_URGENCY.includes(urgency)) {
    return res.status(400).json({ error: 'Invalid urgency' });
  }

  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    // Verify reporter is a member of this university (primary or secondary enrollment)
    const reporterRes = await req.db.query(
      `SELECT uni_id, secondary_uni_id FROM "User" WHERE user_id = $1`, [req.session.userId]
    );
    const reporter = reporterRes.rows[0];
    if (!reporter || (reporter.uni_id !== uni.uni_id && reporter.secondary_uni_id !== uni.uni_id)) {
      return res.status(403).json({ error: 'You must be a member of this university to submit a welfare report' });
    }

    let subjectUserId = null;
    if (subject_username) {
      const subjectRes = await req.db.query(
        `SELECT user_id FROM "User" WHERE username = $1 AND uni_id = $2 AND is_deleted = FALSE LIMIT 1`,
        [subject_username.trim(), uni.uni_id]
      );
      subjectUserId = subjectRes.rows[0]?.user_id || null;
    }

    // Auto-create or find a welfare subject profile for the named subject
    let subjectProfileId = null;
    if (subjectUserId) {
      const existingProfile = await req.db.query(
        `SELECT profile_id FROM welfare_subject_profile WHERE linked_user_id = $1 AND uni_id = $2 LIMIT 1`,
        [subjectUserId, uni.uni_id]
      );
      if (existingProfile.rows[0]) {
        subjectProfileId = existingProfile.rows[0].profile_id;
      } else {
        const userRow = await req.db.query(
          `SELECT display_name FROM "User" WHERE user_id = $1`, [subjectUserId]
        );
        const displayName = userRow.rows[0]?.display_name || subject_username.trim();
        const newProfile = await req.db.query(
          `INSERT INTO welfare_subject_profile (uni_id, display_name, linked_user_id)
           VALUES ($1, $2, $3) RETURNING profile_id`,
          [uni.uni_id, displayName, subjectUserId]
        );
        subjectProfileId = newProfile.rows[0].profile_id;
      }
    }

    // Generate ticket ref
    const year = new Date().getFullYear();
    const seqRes = await req.db.query(`SELECT nextval('welfare_ticket_ref_seq') AS n`);
    const n = String(seqRes.rows[0].n).padStart(3, '0');
    const ticketRef = `WLF-${year}-${n}`;

    const anonFlag = Boolean(is_anonymous);
    const ticketInsert = await req.db.query(
      `INSERT INTO welfare_ticket
         (ticket_ref, uni_id, subject, description, category, urgency,
          subject_user_id, reporter_id, anonymous_reporter_id, is_anonymous)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ticket_id`,
      [
        ticketRef, uni.uni_id, sanitizeText(subject.trim()), sanitizeText(description.trim()), category, urgency,
        subjectUserId,
        anonFlag ? null : req.session.userId,
        anonFlag ? req.session.userId : null,
        anonFlag,
      ]
    );
    if (subjectProfileId) {
      await req.db.query(
        `INSERT INTO welfare_ticket_profile (ticket_id, profile_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [ticketInsert.rows[0].ticket_id, subjectProfileId]
      );
    }
    logger.info('public.welfare.ticket_submitted', ctx(req, { event: 'public.welfare.ticket_submitted', ticketRef, uniId: uni.uni_id, category, urgency, anonymous: anonFlag }));
    res.json({ success: true, ticket_ref: ticketRef });
  } catch (error) {
    logger.error('public.welfare.ticket_submit_failed', ctx(req, { event: 'public.welfare.ticket_submit_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

/**
 * POST /api/university/:slug/report
 * Auth required. Submit a report for a university page.
 */
router.post('/:slug/report', reportLimiter, async (req, res) => {
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const { slug } = req.params;
  const { reason, description } = req.body;

  const VALID_REASONS = ['harassment', 'spam', 'inappropriate_content', 'impersonation', 'other'];
  if (!reason || !VALID_REASONS.includes(reason)) {
    return res.status(400).json({ error: 'Invalid reason' });
  }
  if (description && typeof description === 'string' && description.length > 1000) {
    return res.status(400).json({ error: 'Description must be 1000 characters or fewer' });
  }

  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    await req.db.query(
      `INSERT INTO platform_report (report_type, target_id, reported_by, reason, description)
       VALUES ('uni_page', $1, $2, $3, $4)`,
      [uni.uni_id, req.session.userId, reason, description || null]
    );
    res.json({ success: true });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: "You've already reported this university - we're looking into it!" });
    }
    logger.error('public.report.submit_failed', ctx(req, { event: 'public.report.submit_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

/**
 * GET /api/university/:slug/games-showcase
 * Public: list of active games the university competes in, with team counts.
 */
router.get('/:slug/games-showcase', async (req, res) => {
  const { slug } = req.params;
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const result = await req.db.query(
      `SELECT g.game_id, g.game_name, g.image_url,
              COUNT(DISTINCT t.team_id)::int AS team_count
       FROM team t
       JOIN game g ON g.game_id = t.game_id
       WHERE t.uni_id = $1 AND t.is_active = TRUE
       GROUP BY g.game_id, g.game_name, g.image_url
       ORDER BY team_count DESC, g.game_name ASC`,
      [uni.uni_id]
    );
    res.json({ games: result.rows });
  } catch (error) {
    logger.error('public.games_showcase.fetch_failed', ctx(req, { event: 'public.games_showcase.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch games' });
  }
});

/**
 * GET /api/university/:slug/match-results
 * Public: recent confirmed scrim/exhibition results for all teams in this university.
 */
router.get('/:slug/match-results', async (req, res) => {
  const { slug } = req.params;
  const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);
  try {
    const uni = await resolveUni(req.db, slug);
    if (!uni) return res.status(404).json({ error: 'University not found' });
    if (rejectIfDisabled(uni, res)) return;

    const result = await req.db.query(
      `SELECT sm.match_id, sm.match_type, sm.scheduled_at, sm.status,
              sm.challenger_team_id, sm.challenged_team_id,
              sr.winner_team_id, sr.score, sr.confirmed_at,
              t1.team_name AS challenger_name, t1.logo_url AS challenger_logo,
              t2.team_name AS challenged_name, t2.logo_url AS challenged_logo,
              u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
              g.game_name, g.image_url AS game_image_url
       FROM scrim_match sm
       JOIN scrim_result sr ON sr.match_id = sm.match_id AND sr.result_status = 'confirmed'
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       LEFT JOIN university u1 ON u1.uni_id = t1.uni_id
       LEFT JOIN university u2 ON u2.uni_id = t2.uni_id
       JOIN game g ON g.game_id = sm.game_id
       WHERE sm.status = 'completed'
         AND (t1.uni_id = $1 OR t2.uni_id = $1)
       ORDER BY sr.confirmed_at DESC NULLS LAST, sm.scheduled_at DESC
       LIMIT $2`,
      [uni.uni_id, limit]
    );
    res.json({ results: result.rows });
  } catch (error) {
    logger.error('public.match_results.fetch_failed', ctx(req, { event: 'public.match_results.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch match results' });
  }
});

export default router;
