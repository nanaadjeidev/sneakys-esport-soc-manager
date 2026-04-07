import logger from '../../../utils/logger.js';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function createAnnouncementFeedFeature() {
  return {
    name: 'announcementFeed',
    async init({ client }) {
      // Map<channelId, { messages: [], fetchedAt: number }>
      const cache = new Map();

      const getMessages = async (channelId, limit = 5) => {
        const cached = cache.get(channelId);
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
          return cached.messages.slice(0, limit);
        }

        try {
          const channel = await client.channels.fetch(channelId).catch(() => null);
          if (!channel || !channel.isTextBased()) return [];

          const fetched = await channel.messages.fetch({ limit: Math.min(limit, 50) });

          const messages = [...fetched.values()].map((msg) => ({
            id: msg.id,
            content: msg.content,
            author: {
              username: msg.author.username,
              avatar_url: msg.author.displayAvatarURL({ size: 64 }),
            },
            timestamp: msg.createdAt.toISOString(),
            attachments: msg.attachments
              .map((a) => ({ url: a.url, content_type: a.contentType }))
              .slice(0, 3),
            embeds: msg.embeds.slice(0, 2).map((e) => ({
              title: e.title,
              description: e.description,
              url: e.url,
              image: e.image?.url || null,
              color: e.color,
            })),
          }));

          cache.set(channelId, { messages, fetchedAt: Date.now() });
          return messages.slice(0, limit);
        } catch (err) {
          logger.warn('announcementFeed.fetch_failed', { channelId, error: err.message });
          return [];
        }
      };

      const invalidateCache = (channelId) => {
        cache.delete(channelId);
      };

      return { getMessages, invalidateCache };
    },
  };
}
