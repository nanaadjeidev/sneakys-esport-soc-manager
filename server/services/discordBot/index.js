import logger from '../../utils/logger.js';

export async function initDiscordBot({ pool, features = [] }) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) {
    logger.info('discord.bot.disabled', { event: 'discord.bot.disabled', reason: 'DISCORD_BOT_TOKEN not set' });
    return null;
  }

  let discordLib;
  try {
    discordLib = await import('discord.js');
  } catch (error) {
    logger.error('discord.bot.load_failed', { event: 'discord.bot.load_failed', error: error.message });
    return null;
  }

  const { Client, GatewayIntentBits } = discordLib;

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildScheduledEvents,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMessages,
    ],
  });

  client.once('ready', () => {
    logger.info('discord.bot.ready', { event: 'discord.bot.ready', tag: client.user?.tag });
  });

  try {
    await client.login(token);

  } catch (error) {
    logger.error('discord.bot.login_failed', { event: 'discord.bot.login_failed', error: error.message });
    return null;
  }

  const context = {
    client,
    pool,
    discord: discordLib,
    env: process.env,
  };

  const featureMap = {};

  for (const feature of features) {
    if (!feature?.name || typeof feature.init !== 'function') {
      logger.warn('discord.bot.feature_skip', { event: 'discord.bot.feature_skip', reason: 'invalid feature registration' });
      continue;
    }

    try {
      const api = await feature.init(context);
      featureMap[feature.name] = api || {};
      logger.info('discord.bot.feature_init', { event: 'discord.bot.feature_init', feature: feature.name });
    } catch (error) {
      logger.error('discord.bot.feature_failed', { event: 'discord.bot.feature_failed', feature: feature.name, error: error.message });
    }
  }

  return {
    client,
    features: featureMap,
    getFeature(name) {
      return featureMap[name] || null;
    },
  };
}

