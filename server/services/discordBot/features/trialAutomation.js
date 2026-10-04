import logger from '../../../utils/logger.js';

const DEFAULT_SYNC_DEBOUNCE_MS = 1500;

function parsePositiveInt(value) {
  if (value == null || value === '') return null;
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseJsonMap(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function sanitizeNamePart(input, fallback) {
  const trimmed = String(input || '').trim().toLowerCase();
  const safe = trimmed.replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return (safe || fallback).slice(0, 60);
}

export function createTrialAutomationFeature() {
  return {
    name: 'trialAutomation',
    async init({ client, pool, discord, env }) {
      const { ChannelType, EmbedBuilder, PermissionFlagsBits } = discord;

      const guildMap = parseJsonMap(env.DISCORD_TRIAL_GUILD_MAP);
      const categoryMap = parseJsonMap(env.DISCORD_TRIAL_CATEGORY_MAP);
      const stagingVoiceMap = parseJsonMap(env.DISCORD_TRIAL_STAGING_VOICE_MAP);

      const globalGuildId = env.DISCORD_GUILD_ID || null;
      const globalCategoryId = env.DISCORD_TRIAL_CATEGORY_ID || null;
      const globalStagingVoiceId = env.DISCORD_TRIAL_STAGING_VOICE_CHANNEL_ID || null;

      const syncDebounceMs = parsePositiveInt(env.DISCORD_TRIAL_SYNC_DEBOUNCE_MS) || DEFAULT_SYNC_DEBOUNCE_MS;

      const pendingByKey = new Map();
      const syncTimerByKey = new Map();
      const syncChainByKey = new Map();
      // Map<trialSessionId, { guildId, managedVoiceIds: Set<string>, stagingVoiceId: string|null }>
      const trialChannelMap = new Map();

      const resolveScoped = (map, globalValue, uniId) => {
        const uniKey = String(uniId);
        return map[uniKey] || globalValue || null;
      };

      const resolveEnvConfig = (uniId) => ({
        guildId: resolveScoped(guildMap, globalGuildId, uniId),
        categoryId: resolveScoped(categoryMap, globalCategoryId, uniId),
        stagingVoiceId: resolveScoped(stagingVoiceMap, globalStagingVoiceId, uniId),
      });

      // DB-first config: query University + TrialSession, fall back to env var maps
      const resolveConfig = async (uniId, trialSessionId) => {
        const envConfig = resolveEnvConfig(uniId);
        try {
          const uniResult = await pool.query(
            `SELECT discord_guild_id, discord_default_guild_id, discord_default_category_id,
                    discord_staging_voice_id, discord_announcements_channel_id
             FROM University WHERE uni_id = $1`,
            [uniId]
          );
          const uni = uniResult.rows[0];
          if (!uni?.discord_guild_id && !envConfig.guildId) {
            return envConfig;
          }

          let trialOverrides = {};
          if (trialSessionId) {
            const tsResult = await pool.query(
              `SELECT discord_guild_id, discord_category_id, discord_staging_voice_id,
                      discord_announcements_channel_id, is_demo
               FROM TrialSession WHERE trial_session_id = $1`,
              [trialSessionId]
            );
            if (tsResult.rows.length > 0) trialOverrides = tsResult.rows[0];
            // Demo sessions must never create, move or delete anything in a real Discord server
            if (trialOverrides.is_demo) return { guildId: null, isDemo: true };
          }

          return {
            // Trial-level guild_id takes priority; fall back to university default guild; then main guild
            guildId: trialOverrides.discord_guild_id || uni?.discord_default_guild_id || uni?.discord_guild_id || envConfig.guildId,
            categoryId: trialOverrides.discord_category_id || uni?.discord_default_category_id || envConfig.categoryId,
            stagingVoiceId: trialOverrides.discord_staging_voice_id || uni?.discord_staging_voice_id || envConfig.stagingVoiceId,
            announcementsChannelId: trialOverrides.discord_announcements_channel_id || uni?.discord_announcements_channel_id || null,
          };
        } catch (err) {
          logger.warn('trialAutomation.config.db_lookup_failed', { category: 'discord', error: err.message });
          return envConfig;
        }
      };

      const findChannelByNameAndType = (guild, name, type) => {
        return guild.channels.cache.find((c) => c.name === name && c.type === type) || null;
      };

      const ensureChannel = async (guild, { name, type, parent }) => {
        const existing = findChannelByNameAndType(guild, name, type);
        if (existing) return existing;

        try {
          return await guild.channels.create({
            name,
            type,
            ...(parent ? { parent } : {}),
          });
        } catch (error) {
          if (!parent) throw error;
          logger.warn('trial.channel.fallback_to_top_level', { category: 'discord', channelName: name, error: error.message });
          return guild.channels.create({ name, type });
        }
      };

      // Create voice channels for a single lobby's match (team A + team B)
      const ensureLobbyVoiceChannels = async (guild, config, trialSessionId, lobbyIndex, lobby) => {
        const lobbyNum = lobbyIndex + 1;
        const lobbySlug = sanitizeNamePart(lobby?.name || `lobby-${lobbyNum}`, `lobby-${lobbyNum}`);

        const teamAChannel = await ensureChannel(guild, {
          name: `trial-${trialSessionId}-l${lobbyNum}-${lobbySlug}-team-a`,
          type: ChannelType.GuildVoice,
          parent: config.categoryId,
        });

        const teamBChannel = await ensureChannel(guild, {
          name: `trial-${trialSessionId}-l${lobbyNum}-${lobbySlug}-team-b`,
          type: ChannelType.GuildVoice,
          parent: config.categoryId,
        });

        const teamVoiceChannels = new Map();
        teamVoiceChannels.set(`${lobbyNum}:teamA`, teamAChannel);
        teamVoiceChannels.set(`${lobbyNum}:teamB`, teamBChannel);

        return { teamVoiceChannels, voiceIds: [teamAChannel.id, teamBChannel.id] };
      };

      // Collect discord assignments for a single match in a lobby
      const collectMatchAssignments = async (lobbyIndex, match) => {
        const lobbyNum = lobbyIndex + 1;
        const signupIds = new Set();

        for (const teamKey of ['teamA', 'teamB']) {
          const slots = match?.[teamKey]?.slots || [];
          for (const slot of slots) {
            const id = Number.parseInt(String(slot?.player?.id), 10);
            if (Number.isFinite(id)) signupIds.add(id);
          }
        }

        if (signupIds.size === 0) return { assignments: [], signupInfoMap: new Map() };

        const result = await pool.query(
          `SELECT ts.signup_id, COALESCE(u.discord_id, ts.discord_user_id) AS discord_id, COALESCE(u.display_name, ts.player_name) as display_name
           FROM TrialSignup ts
           LEFT JOIN "User" u ON ts.user_id = u.user_id
           WHERE ts.signup_id = ANY($1)`,
          [Array.from(signupIds)]
        );

        const signupToDiscord = new Map();
        for (const row of result.rows) {
          signupToDiscord.set(row.signup_id, {
            discordId: row.discord_id || null,
            displayName: row.display_name || `Signup ${row.signup_id}`,
          });
        }

        const assignments = [];
        for (const teamKey of ['teamA', 'teamB']) {
          const slots = match?.[teamKey]?.slots || [];
          for (const slot of slots) {
            const id = Number.parseInt(String(slot?.player?.id), 10);
            if (!Number.isFinite(id)) continue;

            const data = signupToDiscord.get(id);
            if (!data?.discordId) continue;

            assignments.push({
              discordId: data.discordId,
              displayName: data.displayName,
              targetTeamKey: `${lobbyNum}:${teamKey}`,
            });
          }
        }

        return { assignments, signupInfoMap: signupToDiscord };
      };

      const getOrganiserDiscordIds = async (uniId) => {
        try {
          const result = await pool.query(
            `SELECT u.discord_id
             FROM UserCommitteeRole ucr
             JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
             JOIN "User" u ON ucr.user_id = u.user_id
             WHERE cr.uni_id = $1 AND ucr.is_active = TRUE AND u.discord_id IS NOT NULL`,
            [uniId]
          );
          return new Set(result.rows.map(r => r.discord_id));
        } catch {
          return new Set();
        }
      };

      // Set permission overwrites on a team voice channel so only the assigned
      // players and organisers can see and join it. @everyone is denied.
      const setTeamChannelPermissions = async (guild, channel, allowedDiscordIds, organiserDiscordIds) => {
        if (!channel) return;
        try {
          const overwrites = [
            {
              id: guild.roles.everyone.id,
              deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
            },
          ];
          for (const discordId of allowedDiscordIds) {
            overwrites.push({
              id: discordId,
              allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
            });
          }
          for (const discordId of organiserDiscordIds) {
            if (!allowedDiscordIds.has(discordId)) {
              overwrites.push({
                id: discordId,
                allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak, PermissionFlagsBits.MoveMembers],
              });
            }
          }
          await channel.permissionOverwrites.set(overwrites, 'Trial match started');
        } catch (err) {
          logger.warn('trial.channel.permissions_failed', { category: 'discord', channelName: channel?.name, error: err.message });
        }
      };

      const moveAssignedMembers = async ({ guild, config, assignments, teamVoiceChannels, managedVoiceIds, organiserDiscordIds }) => {
        for (const assignment of assignments) {
          const targetChannel = teamVoiceChannels.get(assignment.targetTeamKey);
          if (!targetChannel) continue;

          if (organiserDiscordIds?.has(assignment.discordId)) continue;

          const member = await guild.members.fetch(assignment.discordId).catch(() => null);
          if (!member?.voice?.channelId) continue;

          const currentVoiceId = member.voice.channelId;
          const inTrialFlow = currentVoiceId === config.stagingVoiceId || managedVoiceIds.has(currentVoiceId);
          if (!inTrialFlow || currentVoiceId === targetChannel.id) continue;

          try {
            await member.voice.setChannel(targetChannel.id, 'Moved by trial match start');
          } catch (error) {
            logger.warn('trial.member.move_failed', { category: 'discord', displayName: assignment.displayName, discordId: assignment.discordId, error: error.message });
          }
        }
      };

      const matchStartNow = async ({ trialSessionId, uniId, lobbyIndex, match, lobby, moveOrganisers }) => {
        if (!match) return;

        const trialResult = await pool.query(
          `SELECT ts.uni_id FROM TrialSession ts WHERE ts.trial_session_id = $1`,
          [trialSessionId]
        );
        if (trialResult.rows.length === 0) return;

        const resolvedUniId = uniId || trialResult.rows[0].uni_id;
        const config = await resolveConfig(resolvedUniId, trialSessionId);
        if (!config.guildId) return;

        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) {
          logger.warn('trial.guild.not_found', { category: 'discord', guildId: config.guildId, trialSessionId });
          return;
        }

        await guild.channels.fetch().catch(() => null);

        const { teamVoiceChannels, voiceIds } = await ensureLobbyVoiceChannels(
          guild, config, trialSessionId, lobbyIndex, lobby
        );

        // Update managed voice IDs for voice presence tracking
        const existing = trialChannelMap.get(String(trialSessionId));
        const managedVoiceIds = new Set(existing?.managedVoiceIds || []);
        for (const id of voiceIds) managedVoiceIds.add(id);

        trialChannelMap.set(String(trialSessionId), {
          guildId: config.guildId,
          managedVoiceIds,
          stagingVoiceId: config.stagingVoiceId,
        });

        const { assignments, signupInfoMap } = await collectMatchAssignments(lobbyIndex, match);
        const organiserDiscordIds = moveOrganisers ? new Set() : await getOrganiserDiscordIds(resolvedUniId);

        // Lock down each team channel so only that team + organisers can join
        const lobbyNum = lobbyIndex + 1;
        const teamAIds = new Set();
        const teamBIds = new Set();
        for (const a of assignments) {
          if (a.targetTeamKey === `${lobbyNum}:teamA`) teamAIds.add(a.discordId);
          else if (a.targetTeamKey === `${lobbyNum}:teamB`) teamBIds.add(a.discordId);
        }
        await setTeamChannelPermissions(guild, teamVoiceChannels.get(`${lobbyNum}:teamA`), teamAIds, organiserDiscordIds);
        await setTeamChannelPermissions(guild, teamVoiceChannels.get(`${lobbyNum}:teamB`), teamBIds, organiserDiscordIds);

        await moveAssignedMembers({ guild, config, assignments, teamVoiceChannels, managedVoiceIds, organiserDiscordIds });

        // Move players not assigned to any match this round back to staging
        if (config.stagingVoiceId) {
          try {
            const stateResult = await pool.query(
              `SELECT lobby_state FROM TrialSession WHERE trial_session_id = $1`,
              [trialSessionId]
            );
            const lobbyState = stateResult.rows[0]?.lobby_state;

            if (lobbyState?.lobbies) {
              // Collect every signup_id assigned across all lobbies this round
              const allAssignedSignupIds = new Set();
              for (const lb of lobbyState.lobbies) {
                for (const m of (lb?.matches || [])) {
                  for (const teamKey of ['teamA', 'teamB']) {
                    for (const slot of (m?.[teamKey]?.slots || [])) {
                      const id = Number.parseInt(String(slot?.player?.id), 10);
                      if (Number.isFinite(id)) allAssignedSignupIds.add(id);
                    }
                  }
                }
              }

              // Look up Discord IDs for all assigned signups
              const assignedDiscordIds = new Set();
              if (allAssignedSignupIds.size > 0) {
                const discordResult = await pool.query(
                  `SELECT COALESCE(u.discord_id, ts.discord_user_id) AS discord_id
                   FROM TrialSignup ts
                   LEFT JOIN "User" u ON ts.user_id = u.user_id
                   WHERE ts.signup_id = ANY($1) AND COALESCE(u.discord_id, ts.discord_user_id) IS NOT NULL`,
                  [Array.from(allAssignedSignupIds)]
                );
                for (const row of discordResult.rows) {
                  if (row.discord_id) assignedDiscordIds.add(row.discord_id);
                }
              }

              // Move anyone in a lobby VC who is not assigned this round to staging
              await guild.channels.fetch().catch(() => null);
              for (const vcId of managedVoiceIds) {
                if (vcId === config.stagingVoiceId) continue;
                const channel = guild.channels.cache.get(vcId);
                if (!channel) continue;
                for (const [, member] of channel.members) {
                  if (!assignedDiscordIds.has(member.id) && !organiserDiscordIds.has(member.id)) {
                    await member.voice.setChannel(config.stagingVoiceId, 'Not assigned this round').catch(() => {});
                  }
                }
              }
            }
          } catch (err) {
            logger.warn('trial.staging.move_unassigned_failed', { category: 'discord', trialSessionId, error: err.message });
          }
        }

        // Send match embed to announcements channel
        if (config.announcementsChannelId) {
          try {
            const announcementsChannel = guild.channels.cache.get(config.announcementsChannelId);
            if (announcementsChannel) {
              const lobbyNum = lobbyIndex + 1;
              const lobbyName = lobby?.name || `Lobby ${lobbyNum}`;
              const matchName = match.name || 'Match';

              const teamAVcChannel = teamVoiceChannels.get(`${lobbyNum}:teamA`);
              const teamBVcChannel = teamVoiceChannels.get(`${lobbyNum}:teamB`);

              // Build per-team player lines using Discord mentions where available
              const getTeamLines = (teamData) => {
                if (!teamData?.slots) return [];
                return teamData.slots
                  .filter(s => s.player)
                  .map(s => {
                    const id = Number.parseInt(String(s.player.id), 10);
                    const info = signupInfoMap.get(id);
                    return info?.discordId
                      ? `<@${info.discordId}>`
                      : (info?.displayName || s.player.name || `Player ${id}`);
                  });
              };

              const teamALines = getTeamLines(match.teamA);
              const teamBLines = getTeamLines(match.teamB);

              // content: ping all players + tell them which VC to join if not auto-moved
              const allMentions = [...(match.teamA?.slots || []), ...(match.teamB?.slots || [])]
                .filter(s => s.player)
                .map(s => {
                  const id = Number.parseInt(String(s.player.id), 10);
                  const info = signupInfoMap.get(id);
                  return info?.discordId ? `<@${info.discordId}>` : null;
                })
                .filter(Boolean);

              const vcParts = [
                teamAVcChannel ? `${match.teamA?.name || 'Team A'}: <#${teamAVcChannel.id}>` : null,
                teamBVcChannel ? `${match.teamB?.name || 'Team B'}: <#${teamBVcChannel.id}>` : null,
              ].filter(Boolean);

              const embed = new EmbedBuilder()
                .setTitle(`${matchName} - ${lobbyName}`)
                .setColor(0x7C3AED)
                .setTimestamp();

              if (teamALines.length > 0) {
                embed.addFields({ name: match.teamA?.name || 'Team A', value: teamALines.join('\n'), inline: true });
              }
              if (teamBLines.length > 0) {
                embed.addFields({ name: match.teamB?.name || 'Team B', value: teamBLines.join('\n'), inline: true });
              }
              if (vcParts.length > 0) {
                embed.addFields({ name: 'Voice Channels', value: vcParts.join('\n'), inline: false });
              }

              await announcementsChannel.send({
                content: allMentions.length > 0 ? allMentions.join(' ') : undefined,
                embeds: [embed],
              });
            }
          } catch (embedErr) {
            logger.warn('trial.announcement.embed_failed', { category: 'discord', trialSessionId, error: embedErr.message });
          }
        }
      };

      const requestMatchStart = ({ trialSessionId, uniId, lobbyIndex, matchIndex, match, lobby, moveOrganisers, onError }) => {
        if (!trialSessionId) return;

        const key = `${trialSessionId}:${lobbyIndex}:${matchIndex}`;
        pendingByKey.set(key, { trialSessionId, uniId, lobbyIndex, matchIndex, match, lobby, moveOrganisers, onError });

        if (syncTimerByKey.has(key)) {
          clearTimeout(syncTimerByKey.get(key));
        }

        const timer = setTimeout(() => {
          syncTimerByKey.delete(key);
          const payload = pendingByKey.get(key);
          pendingByKey.delete(key);
          if (!payload) return;

          const chain = syncChainByKey.get(key) || Promise.resolve();
          const nextChain = chain
            .then(() => matchStartNow(payload))
            .catch((error) => {
              logger.error('trial.match.sync_failed', { category: 'discord', trialSessionId: payload.trialSessionId, lobbyIndex: payload.lobbyIndex, error: error.message });
              if (payload.onError) {
                const msg = error.message?.includes('Missing Permissions')
                  ? 'Discord bot is missing permissions. Check the bot role has Manage Channels, Move Members, and Connect permissions in your Discord server.'
                  : `Discord sync failed: ${error.message}`;
                payload.onError(msg);
              }
            });

          syncChainByKey.set(key, nextChain);
        }, syncDebounceMs);

        syncTimerByKey.set(key, timer);
      };

      // Register a trial's staging VC so voice presence works before any match starts
      const registerTrial = async (trialSessionId, uniId) => {
        const key = String(trialSessionId);
        if (trialChannelMap.has(key)) return; // already registered

        try {
          const config = await resolveConfig(uniId, trialSessionId);
          if (!config.guildId) return;

          trialChannelMap.set(key, {
            guildId: config.guildId,
            managedVoiceIds: new Set(),
            stagingVoiceId: config.stagingVoiceId,
          });
        } catch (err) {
          logger.warn('trial.channels.register_failed', { category: 'discord', trialSessionId, error: err.message });
        }
      };

      // Create all lobby voice channels at once (called from HTTP endpoint)
      const createAllChannels = async ({ trialSessionId, uniId, lobbies }) => {
        const config = await resolveConfig(uniId, trialSessionId);
        if (config.isDemo) throw new Error('Discord channels are disabled for demo sessions');
        if (!config.guildId) throw new Error('No Discord guild configured for this university');
        if (!config.categoryId) throw new Error('No Discord category configured for trials');

        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) throw new Error('Discord guild not found or bot has no access');

        await guild.channels.fetch().catch(() => null);

        const allVoiceIds = new Set();
        const createdChannels = [];

        for (let i = 0; i < lobbies.length; i++) {
          const lobby = lobbies[i];
          const { teamVoiceChannels, voiceIds } = await ensureLobbyVoiceChannels(
            guild, config, trialSessionId, i, lobby
          );
          for (const id of voiceIds) allVoiceIds.add(id);
          const lobbyNum = i + 1;
          createdChannels.push({
            lobby: lobby.name || `Lobby ${lobbyNum}`,
            teamAId: teamVoiceChannels.get(`${lobbyNum}:teamA`)?.id || null,
            teamBId: teamVoiceChannels.get(`${lobbyNum}:teamB`)?.id || null,
          });
        }

        // Update managed voice IDs so voice presence tracks them
        const existing = trialChannelMap.get(String(trialSessionId)) || {};
        const managedVoiceIds = new Set([...(existing.managedVoiceIds || []), ...allVoiceIds]);
        trialChannelMap.set(String(trialSessionId), {
          guildId: config.guildId,
          managedVoiceIds,
          stagingVoiceId: config.stagingVoiceId,
        });

        return { channels: createdChannels, categoryId: config.categoryId };
      };

      // Create a new Staging voice channel within the trial's category
      const createStagingChannel = async ({ trialSessionId, uniId }) => {
        const config = await resolveConfig(uniId, trialSessionId);
        if (config.isDemo) throw new Error('Discord channels are disabled for demo sessions');
        if (!config.guildId) throw new Error('No Discord guild configured for this university');
        if (!config.categoryId) throw new Error('No Discord category configured for trials');

        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) throw new Error('Discord guild not found or bot has no access');
        await guild.channels.fetch().catch(() => null);

        const stagingChannel = await guild.channels.create({
          name: 'Staging',
          type: ChannelType.GuildVoice,
          parent: config.categoryId,
        });

        // Register in trialChannelMap so voice presence tracks it immediately
        const existing = trialChannelMap.get(String(trialSessionId)) || {};
        const managedVoiceIds = new Set([...(existing.managedVoiceIds || []), stagingChannel.id]);
        trialChannelMap.set(String(trialSessionId), {
          ...existing,
          guildId: config.guildId,
          managedVoiceIds,
          stagingVoiceId: stagingChannel.id,
        });

        return { stagingVoiceId: stagingChannel.id, channelName: stagingChannel.name };
      };

      // Create a Discord category in the guild (university-level setup)
      const createCategoryInGuild = async ({ uniId, name }) => {
        const config = await resolveConfig(uniId, null);
        if (!config.guildId) throw new Error('No Discord guild configured for this university');
        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) throw new Error('Discord guild not found or bot has no access');
        const category = await guild.channels.create({
          name: name || 'Trials',
          type: ChannelType.GuildCategory,
        });
        return { categoryId: category.id, categoryName: category.name };
      };

      // Create a staging voice channel in the guild (university-level setup)
      const createStagingVoiceInGuild = async ({ uniId, categoryId }) => {
        const config = await resolveConfig(uniId, null);
        if (!config.guildId) throw new Error('No Discord guild configured for this university');
        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) throw new Error('Discord guild not found or bot has no access');
        const resolvedCategoryId = categoryId || config.categoryId;
        const voiceChannel = await guild.channels.create({
          name: 'Staging',
          type: ChannelType.GuildVoice,
          ...(resolvedCategoryId ? { parent: resolvedCategoryId } : {}),
        });
        return { voiceChannelId: voiceChannel.id, channelName: voiceChannel.name };
      };

      // Create a text announcements channel in the guild (university-level setup)
      const createAnnouncementsInGuild = async ({ uniId, categoryId }) => {
        const config = await resolveConfig(uniId, null);
        if (!config.guildId) throw new Error('No Discord guild configured for this university');
        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) throw new Error('Discord guild not found or bot has no access');
        const resolvedCategoryId = categoryId || config.categoryId;
        const textChannel = await guild.channels.create({
          name: 'trial-announcements',
          type: ChannelType.GuildText,
          ...(resolvedCategoryId ? { parent: resolvedCategoryId } : {}),
        });
        return { channelId: textChannel.id, channelName: textChannel.name };
      };

      // Move specific signups (by signup_id) from any managed lobby VC to the staging VC
      const moveSignupsToStaging = async (trialSessionId, signupIds) => {
        if (!signupIds?.length) return;
        const channels = trialChannelMap.get(String(trialSessionId));
        if (!channels?.guildId || !channels?.stagingVoiceId) return;

        const guild = await client.guilds.fetch(channels.guildId).catch(() => null);
        if (!guild) return;

        let discordRows = [];
        try {
          const result = await pool.query(
            `SELECT ts.signup_id, COALESCE(u.discord_id, ts.discord_user_id) AS discord_id
             FROM TrialSignup ts
             LEFT JOIN "User" u ON ts.user_id = u.user_id
             WHERE ts.signup_id = ANY($1) AND COALESCE(u.discord_id, ts.discord_user_id) IS NOT NULL`,
            [signupIds]
          );
          discordRows = result.rows;
        } catch (err) {
          logger.warn('trial.staging.db_error', { category: 'discord', trialSessionId, error: err.message });
          return;
        }

        for (const row of discordRows) {
          const member = await guild.members.fetch(row.discord_id).catch(() => null);
          if (!member?.voice?.channelId) continue;
          if (!channels.managedVoiceIds.has(member.voice.channelId)) continue;
          if (member.voice.channelId === channels.stagingVoiceId) continue;
          await member.voice.setChannel(channels.stagingVoiceId, 'Player unassigned').catch(() => {});
        }
      };

      // Move everyone currently in any managed lobby VC back to staging
      const summonAllToStaging = async (trialSessionId) => {
        const channels = trialChannelMap.get(String(trialSessionId));
        if (!channels?.guildId || !channels?.stagingVoiceId) return;

        const guild = await client.guilds.fetch(channels.guildId).catch(() => null);
        if (!guild) return;

        await guild.channels.fetch().catch(() => null);

        for (const vcId of channels.managedVoiceIds) {
          if (vcId === channels.stagingVoiceId) continue;
          const channel = guild.channels.cache.get(vcId);
          if (!channel) continue;
          for (const [, member] of channel.members) {
            await member.voice.setChannel(channels.stagingVoiceId, 'Summoned to staging').catch(() => {});
          }
        }
      };

      // Delete all managed lobby VCs for a trial (keeps staging VC intact)
      const deleteManagedChannels = async (trialSessionId) => {
        const channels = trialChannelMap.get(String(trialSessionId));
        if (!channels?.guildId) return;

        const guild = await client.guilds.fetch(channels.guildId).catch(() => null);
        if (!guild) return;

        await guild.channels.fetch().catch(() => null);

        for (const vcId of channels.managedVoiceIds) {
          if (vcId === channels.stagingVoiceId) continue; // never delete staging
          const channel = guild.channels.cache.get(vcId);
          if (!channel) continue;
          await channel.delete('Trial finished').catch((err) => {
            logger.warn('trial.channel.delete_failed', { category: 'discord', channelId: vcId, trialSessionId, error: err.message });
          });
        }

        // Keep staging registered but clear lobby VCs from managed set
        trialChannelMap.set(String(trialSessionId), {
          ...channels,
          managedVoiceIds: channels.stagingVoiceId
            ? new Set([channels.stagingVoiceId])
            : new Set(),
        });
      };

      return {
        requestMatchStart,
        registerTrial,
        createAllChannels,
        createStagingChannel,
        createCategoryInGuild,
        createStagingVoiceInGuild,
        createAnnouncementsInGuild,
        moveSignupsToStaging,
        summonAllToStaging,
        deleteManagedChannels,
        getTrialChannels(trialSessionId) {
          return trialChannelMap.get(String(trialSessionId)) || null;
        },
      };
    },
  };
}
