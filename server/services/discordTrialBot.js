import { initDiscordBot } from './discordBot/index.js';
import { createTrialAutomationFeature } from './discordBot/features/trialAutomation.js';
import { createVoicePresenceFeature } from './discordBot/features/voicePresence.js';

export async function initDiscordTrialBot(pool) {
  const bot = await initDiscordBot({
    pool,
    features: [createTrialAutomationFeature(), createVoicePresenceFeature()],
  });

  if (!bot) return null;

  const trialAutomation = bot.getFeature('trialAutomation');
  const voicePresence = bot.getFeature('voicePresence');

  return {
    bot,
    voicePresence,
    requestMatchStart(payload) {
      return trialAutomation?.requestMatchStart?.(payload);
    },
    registerTrial(trialSessionId, uniId) {
      return trialAutomation?.registerTrial?.(trialSessionId, uniId);
    },
    getTrialChannels(trialSessionId) {
      return trialAutomation?.getTrialChannels?.(trialSessionId) || null;
    },
  };
}
