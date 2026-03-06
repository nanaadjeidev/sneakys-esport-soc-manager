/**
 * Web Push utility
 * Sends push notifications to all subscriptions for a user.
 */

import webpush from 'web-push';
import logger from './logger.js';

if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:no-reply@esportsunihub.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
}

/**
 * Send a push notification to all subscriptions for a user.
 * Silently removes expired/invalid subscriptions (HTTP 410).
 *
 * @param {object} pool  - pg Pool
 * @param {number} userId
 * @param {{ title: string, body: string, url?: string }} payload
 */
export async function sendPushToUser(pool, userId, payload) {
  if (!process.env.VAPID_PUBLIC_KEY) return;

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
