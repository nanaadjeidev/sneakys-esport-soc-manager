/**
 * Voice Presence Feature
 *
 * Tracks which Discord users are in which voice channels across guilds.
 * Exposes APIs for querying voice state and subscribing to changes.
 */

export function createVoicePresenceFeature() {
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
            console.error('[VoicePresence] Listener error:', err.message);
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
      };
    },
  };
}
