export async function initDiscordBot({ pool, features = [] }) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) {
    console.log('[DiscordBot] Disabled (DISCORD_BOT_TOKEN not set)');
    return null;
  }

  let discordLib;
  try {
    discordLib = await import('discord.js');
  } catch (error) {
    console.error('[DiscordBot] Disabled (failed to load discord.js):', error.message);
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
    console.log(`[DiscordBot] Logged in as ${client.user?.tag || 'unknown user'}`);
  });

  try {
    await client.login(token);

  } catch (error) {
    console.error('[DiscordBot] Failed to login:', error.message);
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
      console.warn('[DiscordBot] Skipping invalid feature registration');
      continue;
    }

    try {
      const api = await feature.init(context);
      featureMap[feature.name] = api || {};
      console.log(`[DiscordBot] Feature initialized: ${feature.name}`);
    } catch (error) {
      console.error(`[DiscordBot] Feature failed to initialize (${feature.name}):`, error.message);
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
