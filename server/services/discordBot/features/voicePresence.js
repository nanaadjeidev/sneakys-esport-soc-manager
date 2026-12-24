/**
 * Voice Presence Feature
 *
 * Tracks which Discord users are in which voice channels across guilds.
 * Exposes APIs for querying voice state and subscribing to changes.
 * Also auto-marks meeting attendance when members join a meeting's voice channel.
 */

import logger from '../../../utils/logger.js';

export function createVoicePresenceFeature(pool) {
  return {
    name: 'voicePresence',
    async init({ client }) {
      // Map<guildId, Map<channelId, Set<discordUserId>>>
      const presenceMap = new Map();

      // Subscribers notified on any voice change
      const listeners = new Set();

      function getGuildMap(guildId) {
        if (!presenceMap.has(guildId)) {
          presenceMap.set(guildId, new Map());
        }
        return presenceMap.get(guildId);
      }

      function addUser(guildId, channelId, userId) {
        const gm = getGuildMap(guildId);
        if (!gm.has(channelId)) {
          gm.set(channelId, new Set());
        }
        gm.get(channelId).add(userId);
      }

      function removeUser(guildId, channelId, userId) {
        const gm = presenceMap.get(guildId);
        if (!gm) return;
        const users = gm.get(channelId);
        if (!users) return;
        users.delete(userId);
        if (users.size === 0) {
          gm.delete(channelId);
        }
      }

      function notifyListeners(guildId, channelId, userId, joined) {
        for (const cb of listeners) {
          try {
            cb({ guildId, channelId, userId, joined });
          } catch (err) {
            logger.warn('voicePresence.listener.error', { error: err.message });
          }
        }
      }

      // Seed initial state from cache
      for (const [, guild] of client.guilds.cache) {
        for (const [, vs] of guild.voiceStates.cache) {
          if (vs.channelId && vs.member?.id) {
            addUser(guild.id, vs.channelId, vs.member.id);
          }
        }
      }

      // Subscribers notified when voice-triggered meeting attendance is set
      const meetingAttendanceListeners = new Set();

      // Listen for voice state updates
      client.on('voiceStateUpdate', (oldState, newState) => {
        const guildId = newState.guild.id;
        const userId = newState.member?.id || oldState.member?.id;
        if (!userId) return;

        const oldChannel = oldState.channelId;
        const newChannel = newState.channelId;

        if (oldChannel === newChannel) return; // mute/deafen change, no move

        if (oldChannel) {
          removeUser(guildId, oldChannel, userId);
          notifyListeners(guildId, oldChannel, userId, false);
        }

        if (newChannel) {
          addUser(guildId, newChannel, userId);
          notifyListeners(guildId, newChannel, userId, true);

          // Auto-mark meeting attendance when member joins an active meeting's voice channel
          if (pool) {
            (async () => {
              try {
                const meetingResult = await pool.query(
                  `SELECT m.meeting_id, m.title, m.uni_id
                   FROM meeting m
                   JOIN university u ON u.uni_id = m.uni_id
                   WHERE (u.discord_guild_id = $1 OR u.committee_guild_id = $1)
                     AND m.voice_channel_id = $2
                     AND m.status = 'in_progress'
                   LIMIT 1`,
                  [guildId, newChannel]
                );
                if (!meetingResult.rows[0]) return;

                const { meeting_id: meetingId, title: meetingTitle, uni_id: uniId } = meetingResult.rows[0];
                const userRow = await pool.query(
                  `SELECT user_id FROM "User" WHERE discord_id = $1`,
                  [userId]
                );
                if (!userRow.rows[0]) return;

                const appUserId = userRow.rows[0].user_id;

                const updated = await pool.query(
                  `UPDATE meeting_invitee
                   SET attendance = 'present', updated_at = NOW()
                   WHERE meeting_id = $1 AND user_id = $2 AND attendance = 'pending'
                   RETURNING invitee_id`,
                  [meetingId, appUserId]
                );
                if (updated.rows.length === 0) return; // already marked or not invited

                // In-app notification
                await pool.query(
                  `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
                   VALUES ($1, $2, 'meeting_attendance', $3, $4, '/committee')`,
                  [appUserId, uniId, `Marked as present: ${meetingTitle}`, `You've been auto-marked as present for "${meetingTitle}" after joining the voice channel.`]
                ).catch(() => {});

                // Discord DM
                const dmUser = await client.users.fetch(userId).catch(() => null);
                if (dmUser) {
                  await dmUser.send(`You've been marked as **present** for the meeting **${meetingTitle}**.`).catch(() => {});
                }

                // Notify socket subscribers
                for (const cb of meetingAttendanceListeners) {
                  try { cb({ meetingId, appUserId, attendance: 'present' }); } catch { /* non-fatal */ }
                }
              } catch {
                // Non-fatal - voice presence auto-attendance is best-effort
              }
            })();
          }
        }
      });

      return {
        /**
         * Get all Discord user IDs currently in a specific voice channel
         */
        getUsersInChannel(guildId, channelId) {
          return presenceMap.get(guildId)?.get(channelId) || new Set();
        },

        /**
         * Get all Discord user IDs in any of the given channels
         */
        getUsersInChannels(guildId, channelIds) {
          const gm = presenceMap.get(guildId);
          if (!gm) return new Set();
          const result = new Set();
          for (const cid of channelIds) {
            const users = gm.get(cid);
            if (users) {
              for (const uid of users) result.add(uid);
            }
          }
          return result;
        },

        /**
         * Subscribe to voice changes. Returns an unsubscribe function.
         * Callback receives { guildId, channelId, userId, joined }
         */
        onVoiceChange(callback) {
          listeners.add(callback);
          return () => listeners.delete(callback);
        },

        /**
         * Subscribe to voice-triggered meeting attendance changes.
         * Returns an unsubscribe function.
         * Callback receives { meetingId, appUserId, attendance }
         */
        onMeetingAttendance(callback) {
          meetingAttendanceListeners.add(callback);
          return () => meetingAttendanceListeners.delete(callback);
        },
      };
    },
  };
}
