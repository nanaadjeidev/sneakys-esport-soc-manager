/**
 * Web Push utility
 * Sends push notifications to all subscriptions for a user.
 *
 * VAPID is configured lazily on the first send so that this module can be
 * imported before dotenv has run (ESM hoisting) without silently failing.
 */

import webpush from 'web-push';
import logger from './logger.js';

let vapidReady = false;

function ensureVapid() {
  if (vapidReady) return true;
  const pub  = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:no-reply@esportsunihub.com',
    pub,
    priv
  );
  vapidReady = true;
  return true;
}

/**
 * Send a push notification to all subscriptions for a user.
 * Silently removes expired/invalid subscriptions (HTTP 410/404).
 *
 * @param {object} pool         - pg Pool
 * @param {number} userId
 * @param {{ title: string, body: string, url?: string }} payload
 * @param {string|null} notifType - notification_type key to check push_preferences
 */
export async function sendPushToUser(pool, userId, payload, notifType = null) {
  if (!ensureVapid()) return;

  // Check user's push preference for this notification type
  if (notifType) {
    try {
      const prefRes = await pool.query(
        `SELECT push_preferences->$1 AS pref FROM "User" WHERE user_id = $2`,
        [notifType, userId]
      );
      // null means not set (default enabled); false means explicitly disabled
      if (prefRes.rows[0]?.pref === false) return;
    } catch {
      // If preference check fails, proceed with sending
    }
  }

  let subs;
  try {
    const result = await pool.query(
      `SELECT subscription_id, endpoint, p256dh, auth FROM push_subscription WHERE user_id = $1`,
      [userId]
    );
    subs = result.rows;
  } catch (err) {
    logger.warn('push.fetch_subs_failed', { event: 'push.fetch_subs_failed', userId, error: err.message });
    return;
  }

  if (!subs.length) return;

  const message = JSON.stringify({
    title: payload.title,
    body:  payload.body,
    url:   payload.url || '/',
  });

  const expiredIds = [];
  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          message
        );
      } catch (err) {
        if (err.statusCode === 410 || err.statusCode === 404) {
          expiredIds.push(sub.subscription_id);
        } else {
          logger.warn('push.send_failed', { event: 'push.send_failed', userId, error: err.message });
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await pool.query(
      `DELETE FROM push_subscription WHERE subscription_id = ANY($1::int[])`,
      [expiredIds]
    ).catch(() => {});
  }
}
