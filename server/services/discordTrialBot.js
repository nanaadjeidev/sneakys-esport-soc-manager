import { initDiscordBot } from './discordBot/index.js';
import { createTrialAutomationFeature } from './discordBot/features/trialAutomation.js';
import { createVoicePresenceFeature } from './discordBot/features/voicePresence.js';
import { createMemberSyncFeature } from './discordBot/features/memberSync.js';
import { createAnnouncementFeedFeature } from './discordBot/features/announcementFeed.js';
import { createWelfareCommandsFeature } from './discordBot/features/welfareCommands.js';
import { createCommitteeCommandsFeature } from './discordBot/features/committeeCommands.js';
import { createSupportServerSyncFeature } from './discordBot/features/supportServerSync.js';
import { createScrimAutomationFeature } from './discordBot/features/scrimAutomation.js';
import { createScrimRolesFeature } from './discordBot/features/scrimRoles.js';

export async function initDiscordTrialBot(pool) {
  const bot = await initDiscordBot({
    pool,
    features: [
      createTrialAutomationFeature(),
      createVoicePresenceFeature(pool),
      createMemberSyncFeature(),
      createAnnouncementFeedFeature(),
      createWelfareCommandsFeature(),
      createCommitteeCommandsFeature(),
      createSupportServerSyncFeature(),
      createScrimAutomationFeature(),
      createScrimRolesFeature(),
    ],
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
    createAllChannels(payload) {
      return trialAutomation?.createAllChannels?.(payload);
    },
    createStagingChannel(payload) {
      return trialAutomation?.createStagingChannel?.(payload);
    },
    createCategoryInGuild(payload) {
      return trialAutomation?.createCategoryInGuild?.(payload);
    },
    createStagingVoiceInGuild(payload) {
      return trialAutomation?.createStagingVoiceInGuild?.(payload);
    },
    createAnnouncementsInGuild(payload) {
      return trialAutomation?.createAnnouncementsInGuild?.(payload);
    },
    getTrialChannels(trialSessionId) {
      return trialAutomation?.getTrialChannels?.(trialSessionId) || null;
    },
    deleteManagedChannels(trialSessionId) {
      return trialAutomation?.deleteManagedChannels?.(trialSessionId);
    },
  };
}
