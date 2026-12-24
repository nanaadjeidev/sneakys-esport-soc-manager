import { hasPermission } from '../middleware/permissions.js';
import logger from '../utils/logger.js';

// In-memory state
// Map<trialSessionId, Map<lobbyId, { userId, displayName, socketId, timestamp }>>
const lobbyLocks = new Map();
// Map<trialSessionId, Map<socketId, { userId, displayName, avatarUrl }>>
const sessionPresence = new Map();
// Map<trialSessionId, Map<matchKey, { teamA?: claim, teamB?: claim }>>
// matchKey = "lobbyIndex_matchIndex"
const matchClaims = new Map();
// Map<trialSessionId, Map<lobbyIndex, { userId, displayName, avatarUrl, socketId }>>
// Used in lobby mode: one operator claims an entire lobby
const lobbyClaims = new Map();
// Map<trialSessionId, Map<socketId, { displayName }>>
// Tracks which operators currently have the rate modal open
const rateModalState = new Map();
// Map<trialSessionId, Array<ChatMessage>> - limited to 100 messages per session
const chatHistory = new Map();

const CHAT_HISTORY_LIMIT = 100;

function addChatMessage(trialSessionId, message) {
  if (!chatHistory.has(trialSessionId)) {
    chatHistory.set(trialSessionId, []);
  }
  const history = chatHistory.get(trialSessionId);
  history.push(message);
  if (history.length > CHAT_HISTORY_LIMIT) history.shift();
}

function getChatHistory(trialSessionId) {
  return chatHistory.get(trialSessionId) || [];
}

const LOCK_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes

function getLockState(trialSessionId) {
  const locks = lobbyLocks.get(trialSessionId);
  if (!locks) return {};
  const now = Date.now();
  const result = {};
  for (const [lobbyId, lock] of locks.entries()) {
    // Skip expired locks
    if (now - lock.timestamp > LOCK_EXPIRY_MS) {
      locks.delete(lobbyId);
      continue;
    }
    result[lobbyId] = lock;
  }
  return result;
}

function getPresenceList(trialSessionId) {
  const presence = sessionPresence.get(trialSessionId);
  if (!presence) return [];
  return Array.from(presence.values());
}

function releaseLocksForSocket(trialSessionId, socketId) {
  const locks = lobbyLocks.get(trialSessionId);
  if (!locks) return false;
  let released = false;
  for (const [lobbyId, lock] of locks.entries()) {
    if (lock.socketId === socketId) {
      locks.delete(lobbyId);
      released = true;
    }
  }
  return released;
}

function getMatchClaimState(trialSessionId) {
  const claims = matchClaims.get(trialSessionId);
  if (!claims) return {};
  const result = {};
  for (const [matchKey, claim] of claims.entries()) {
    if (claim.teamA || claim.teamB) {
      result[matchKey] = claim;
    }
  }
  return result;
}

function getLobbyClaimState(trialSessionId) {
  const claims = lobbyClaims.get(trialSessionId);
  if (!claims) return {};
  const result = {};
  for (const [lobbyIndex, claim] of claims.entries()) {
    result[lobbyIndex] = claim;
  }
  return result;
}

function releaseLobbyClainsForSocket(trialSessionId, socketId) {
  const claims = lobbyClaims.get(trialSessionId);
  if (!claims) return false;
  let released = false;
  for (const [lobbyIndex, claim] of claims.entries()) {
    if (claim.socketId === socketId) {
      claims.delete(lobbyIndex);
      released = true;
    }
  }
  return released;
}

function releaseMatchClaimsForSocket(trialSessionId, socketId) {
  const claims = matchClaims.get(trialSessionId);
  if (!claims) return false;
  let released = false;
  for (const [matchKey, claim] of claims.entries()) {
    if (claim.teamA?.socketId === socketId) {
      delete claim.teamA;
      released = true;
    }
    if (claim.teamB?.socketId === socketId) {
      delete claim.teamB;
      released = true;
    }
    if (!claim.teamA && !claim.teamB) {
      claims.delete(matchKey);
    }
  }
  return released;
}

function getRateModalUsers(trialSessionId) {
  const state = rateModalState.get(trialSessionId);
  if (!state) return {};
  const result = {};
  for (const [socketId, info] of state.entries()) {
    result[socketId] = info;
  }
  return result;
}

function clearRateModalForSocket(trialSessionId, socketId) {
  const state = rateModalState.get(trialSessionId);
  if (!state) return false;
  if (!state.has(socketId)) return false;
  state.delete(socketId);
  if (state.size === 0) rateModalState.delete(trialSessionId);
  return true;
}

function removePresence(trialSessionId, socketId) {
  const presence = sessionPresence.get(trialSessionId);
  if (!presence) return;
  presence.delete(socketId);
  if (presence.size === 0) {
    sessionPresence.delete(trialSessionId);
  }
}

// Compute which discord user IDs are in voice for a trial's channels
function computeVoicePresence(discordTrialBot, trialSessionId) {
  const voicePresence = discordTrialBot?.voicePresence;
  const trialChannels = discordTrialBot?.getTrialChannels?.(trialSessionId);
  if (!voicePresence || !trialChannels) return [];

  const { guildId, managedVoiceIds, stagingVoiceId } = trialChannels;
  const channelIds = [...managedVoiceIds];
  if (stagingVoiceId) channelIds.push(stagingVoiceId);

  const users = voicePresence.getUsersInChannels(guildId, channelIds);
  return Array.from(users);
}

export function setupTrialSockets(io, pool, discordTrialBot = null) {
  const trialsNsp = io.of('/trials');

  // Subscribe to voice changes and relay to trial rooms
  if (discordTrialBot?.voicePresence) {
    discordTrialBot.voicePresence.onVoiceChange(({ guildId, channelId }) => {
      // Check each active trial room to see if this channel belongs to it
      for (const [roomKey] of trialsNsp.adapter.rooms) {
        if (!roomKey.startsWith('trial:')) continue;
        const trialSessionId = roomKey.slice(6);
        const trialChannels = discordTrialBot.getTrialChannels?.(trialSessionId);
        if (!trialChannels || trialChannels.guildId !== guildId) continue;

        const isRelevant = trialChannels.managedVoiceIds.has(channelId) ||
                           trialChannels.stagingVoiceId === channelId;
        if (!isRelevant) continue;

        const discordUserIds = computeVoicePresence(discordTrialBot, trialSessionId);
        trialsNsp.to(roomKey).emit('voice-presence', { discordUserIds });
      }
    });
  }

  // Auth middleware - check session exists
  trialsNsp.use((socket, next) => {
    const session = socket.request.session;
    if (!session || !session.userId) {
      return next(new Error('Not authenticated'));
    }
    next();
  });

  trialsNsp.on('connection', (socket) => {
    const userId = socket.request.session.userId;
    let currentTrialSessionId = null;

    socket.on('join-trial', async ({ trialSessionId, uniId }, callback) => {
      try {
        // Verify permission
        const trialResult = await pool.query(
          'SELECT game_id, status FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
          [trialSessionId, uniId]
        );

        if (trialResult.rows.length === 0) {
          return callback?.({ error: 'Trial not found' });
        }

        const trial = trialResult.rows[0];
        const canManage = await hasPermission(pool, userId, uniId, 'manage_teams', trial.game_id);

        if (!canManage) {
          return callback?.({ error: 'Insufficient permissions' });
        }

        // Fetch user info
        const userResult = await pool.query(
          'SELECT display_name, avatar_url FROM "User" WHERE user_id = $1',
          [userId]
        );

        const user = userResult.rows[0] || {};
        const displayName = user.display_name || `User ${userId}`;
        const avatarUrl = user.avatar_url || null;

        // Leave previous room if any
        if (currentTrialSessionId) {
          socket.leave(`trial:${currentTrialSessionId}`);
          removePresence(currentTrialSessionId, socket.id);
          releaseLocksForSocket(currentTrialSessionId, socket.id);
          const rateModalCleared = clearRateModalForSocket(currentTrialSessionId, socket.id);
          trialsNsp.to(`trial:${currentTrialSessionId}`).emit('presence-update', getPresenceList(currentTrialSessionId));
          trialsNsp.to(`trial:${currentTrialSessionId}`).emit('lock-state', getLockState(currentTrialSessionId));
          if (rateModalCleared) {
            trialsNsp.to(`trial:${currentTrialSessionId}`).emit('rate-modal-state', getRateModalUsers(currentTrialSessionId));
          }
        }

        // Join room
        const roomName = `trial:${trialSessionId}`;
        socket.join(roomName);
        currentTrialSessionId = trialSessionId;

        // Add to presence
        if (!sessionPresence.has(trialSessionId)) {
          sessionPresence.set(trialSessionId, new Map());
        }
        sessionPresence.get(trialSessionId).set(socket.id, {
          userId,
          displayName,
          avatarUrl
        });

        // Broadcast presence and send lock state + claims
        trialsNsp.to(roomName).emit('presence-update', getPresenceList(trialSessionId));
        socket.emit('lock-state', getLockState(trialSessionId));
        socket.emit('match-claims-update', getMatchClaimState(trialSessionId));
        socket.emit('lobby-claims-update', getLobbyClaimState(trialSessionId));

        // Register trial's staging VC for voice presence tracking, then send snapshot
        await discordTrialBot?.registerTrial?.(trialSessionId, uniId);
        const discordUserIds = computeVoicePresence(discordTrialBot, trialSessionId);
        socket.emit('voice-presence', { discordUserIds });

        // Send current rate modal state so reconnecting clients get accurate data
        socket.emit('rate-modal-state', getRateModalUsers(trialSessionId));

        // Send recent chat history to newly joined operator
        socket.emit('chat-history', getChatHistory(trialSessionId));

        callback?.({ success: true });
      } catch (error) {
        logger.error('socket.trial.join_failed', { event: 'socket.trial.join_failed', error: error.message });
        callback?.({ error: 'Failed to join trial' });
      }
    });

    socket.on('lobby-update', async ({ trialSessionId, lobbyIndex, lobby }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;

      try {
        const presence = sessionPresence.get(trialSessionId);
        const userInfo = presence?.get(socket.id);

        // Update DB - use jsonb_set for granular lobby update
        await pool.query(
          `UPDATE TrialSession
           SET lobby_state = jsonb_set(
             COALESCE(lobby_state, '{"lobbies":[],"currentRound":1}'),
             $1::text[],
             $2::jsonb
           )
           WHERE trial_session_id = $3`,
          [
            `{lobbies,${lobbyIndex}}`,
            JSON.stringify(lobby),
            trialSessionId
          ]
        );

        // Broadcast to others in the room
        socket.to(`trial:${trialSessionId}`).emit('lobby-updated', {
          lobbyIndex,
          lobby,
          updatedBy: userInfo?.displayName || `User ${userId}`
        });
      } catch (error) {
        logger.error('socket.trial.lobby_update_failed', { event: 'socket.trial.lobby_update_failed', error: error.message });
      }
    });

    socket.on('match-status-change', async ({ trialSessionId, uniId, lobbyIndex, matchIndex, status, winner }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;

      try {
        const presence = sessionPresence.get(trialSessionId);
        const userInfo = presence?.get(socket.id);

        // Read current lobby state, update match, write back
        const result = await pool.query(
          'SELECT lobby_state FROM TrialSession WHERE trial_session_id = $1',
          [trialSessionId]
        );

        let lobbyState = null;
        if (result.rows.length > 0 && result.rows[0].lobby_state) {
          lobbyState = result.rows[0].lobby_state;
          if (lobbyState.lobbies && lobbyState.lobbies[lobbyIndex]) {
            const match = lobbyState.lobbies[lobbyIndex].matches?.[matchIndex];
            if (match) {
              match.status = status;
              if (winner !== undefined) {
                match.winner = winner;
              }

              await pool.query(
                `UPDATE TrialSession SET lobby_state = $1 WHERE trial_session_id = $2`,
                [JSON.stringify(lobbyState), trialSessionId]
              );
            }
          }
        }

        socket.to(`trial:${trialSessionId}`).emit('match-status-changed', {
          lobbyIndex,
          matchIndex,
          status,
          winner,
          updatedBy: userInfo?.displayName || `User ${userId}`
        });

        // Trigger Discord voice channel creation + member moves on match start
        if (status === 'in_progress' && lobbyState?.lobbies?.[lobbyIndex]) {
          const lobby = lobbyState.lobbies[lobbyIndex];
          const match = lobby.matches?.[matchIndex];
          discordTrialBot?.requestMatchStart?.({
            trialSessionId,
            uniId,
            lobbyIndex,
            matchIndex,
            match,
            lobby,
            moveOrganisers: lobbyState?.moveOrganisers ?? false,
            onError(message) {
              trialsNsp.to(`trial:${trialSessionId}`).emit('discord-error', { message });
            },
          });
        }
      } catch (error) {
        logger.error('socket.trial.match_status_change_failed', { event: 'socket.trial.match_status_change_failed', error: error.message });
      }
    });

    socket.on('round-update', async ({ trialSessionId, uniId, currentRound, lobbies }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;

      try {
        // Read existing state to preserve matchHistory, metricsConfig, metricScores, etc.
        const existing = await pool.query(
          'SELECT lobby_state FROM TrialSession WHERE trial_session_id = $1',
          [trialSessionId]
        );
        const existingState = existing.rows[0]?.lobby_state || {};

        const lobbyState = {
          ...existingState,
          lobbies,
          currentRound,
          lastUpdated: new Date().toISOString(),
          updatedBy: userId
        };

        await pool.query(
          `UPDATE TrialSession SET lobby_state = $1 WHERE trial_session_id = $2`,
          [JSON.stringify(lobbyState), trialSessionId]
        );

        socket.to(`trial:${trialSessionId}`).emit('round-updated', {
          currentRound,
          lobbies
        });
      } catch (error) {
        logger.error('socket.trial.round_update_failed', { event: 'socket.trial.round_update_failed', error: error.message });
      }
    });

    socket.on('request-lock', ({ trialSessionId, lobbyId }, callback) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) {
        return callback?.({ granted: false, reason: 'Not in this trial session' });
      }

      if (!lobbyLocks.has(trialSessionId)) {
        lobbyLocks.set(trialSessionId, new Map());
      }

      const locks = lobbyLocks.get(trialSessionId);
      const existing = locks.get(lobbyId);
      const now = Date.now();

      // Check if lock exists and hasn't expired
      if (existing && existing.socketId !== socket.id && (now - existing.timestamp) < LOCK_EXPIRY_MS) {
        return callback?.({
          granted: false,
          reason: `Lobby is being edited by ${existing.displayName}`,
          heldBy: existing.displayName
        });
      }

      // Grant lock
      const presence = sessionPresence.get(trialSessionId);
      const userInfo = presence?.get(socket.id);

      locks.set(lobbyId, {
        userId,
        displayName: userInfo?.displayName || `User ${userId}`,
        avatarUrl: userInfo?.avatarUrl || null,
        socketId: socket.id,
        timestamp: now
      });

      callback?.({ granted: true });

      // Broadcast updated lock state
      trialsNsp.to(`trial:${trialSessionId}`).emit('lock-state', getLockState(trialSessionId));
    });

    socket.on('release-lock', ({ trialSessionId, lobbyId }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;

      const locks = lobbyLocks.get(trialSessionId);
      if (!locks) return;

      const existing = locks.get(lobbyId);
      if (existing && existing.socketId === socket.id) {
        locks.delete(lobbyId);
        trialsNsp.to(`trial:${trialSessionId}`).emit('lock-state', getLockState(trialSessionId));
      }
    });

    socket.on('claim-team', ({ trialSessionId, lobbyIndex, matchIndex, teamId }, callback) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) {
        return callback?.({ granted: false, reason: 'Not in this trial session' });
      }
      if (teamId !== 'teamA' && teamId !== 'teamB') {
        return callback?.({ granted: false, reason: 'Invalid team' });
      }

      const matchKey = `${lobbyIndex}_${matchIndex}`;

      if (!matchClaims.has(trialSessionId)) {
        matchClaims.set(trialSessionId, new Map());
      }

      const claims = matchClaims.get(trialSessionId);
      if (!claims.has(matchKey)) {
        claims.set(matchKey, {});
      }

      const matchClaim = claims.get(matchKey);
      const existing = matchClaim[teamId];

      // Check if already claimed by someone else
      if (existing && existing.socketId !== socket.id) {
        return callback?.({
          granted: false,
          reason: `Already claimed by ${existing.displayName}`,
          claimedBy: existing.displayName
        });
      }

      // Grant claim
      const presence = sessionPresence.get(trialSessionId);
      const userInfo = presence?.get(socket.id);

      matchClaim[teamId] = {
        userId,
        displayName: userInfo?.displayName || `User ${userId}`,
        avatarUrl: userInfo?.avatarUrl || null,
        socketId: socket.id,
      };

      callback?.({ granted: true });
      trialsNsp.to(`trial:${trialSessionId}`).emit('match-claims-update', getMatchClaimState(trialSessionId));
    });

    socket.on('release-team', ({ trialSessionId, lobbyIndex, matchIndex, teamId }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;

      const matchKey = `${lobbyIndex}_${matchIndex}`;
      const claims = matchClaims.get(trialSessionId);
      if (!claims) return;

      const matchClaim = claims.get(matchKey);
      if (!matchClaim) return;

      const existing = matchClaim[teamId];
      if (existing && existing.socketId === socket.id) {
        delete matchClaim[teamId];
        if (!matchClaim.teamA && !matchClaim.teamB) {
          claims.delete(matchKey);
        }
        trialsNsp.to(`trial:${trialSessionId}`).emit('match-claims-update', getMatchClaimState(trialSessionId));
      }
    });

    socket.on('claim-lobby', ({ trialSessionId, lobbyIndex }, callback) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) {
        return callback?.({ granted: false, reason: 'Not in this trial session' });
      }

      if (!lobbyClaims.has(trialSessionId)) {
        lobbyClaims.set(trialSessionId, new Map());
      }

      const claims = lobbyClaims.get(trialSessionId);
      const existing = claims.get(lobbyIndex);

      if (existing && existing.socketId !== socket.id) {
        return callback?.({
          granted: false,
          reason: `Already claimed by ${existing.displayName}`,
          claimedBy: existing.displayName,
        });
      }

      const presence = sessionPresence.get(trialSessionId);
      const userInfo = presence?.get(socket.id);

      claims.set(lobbyIndex, {
        userId,
        displayName: userInfo?.displayName || `User ${userId}`,
        avatarUrl: userInfo?.avatarUrl || null,
        socketId: socket.id,
      });

      callback?.({ granted: true });
      trialsNsp.to(`trial:${trialSessionId}`).emit('lobby-claims-update', getLobbyClaimState(trialSessionId));
    });

    socket.on('release-lobby', ({ trialSessionId, lobbyIndex }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;

      const claims = lobbyClaims.get(trialSessionId);
      if (!claims) return;

      const existing = claims.get(lobbyIndex);
      if (existing && existing.socketId === socket.id) {
        claims.delete(lobbyIndex);
        trialsNsp.to(`trial:${trialSessionId}`).emit('lobby-claims-update', getLobbyClaimState(trialSessionId));
      }
    });

    socket.on('rate-modal-open', ({ trialSessionId }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;
      if (!rateModalState.has(trialSessionId)) {
        rateModalState.set(trialSessionId, new Map());
      }
      const presence = sessionPresence.get(trialSessionId);
      const userInfo = presence?.get(socket.id);
      rateModalState.get(trialSessionId).set(socket.id, {
        displayName: userInfo?.displayName || `User ${userId}`,
      });
      // Broadcast only to other operators in the room
      socket.to(`trial:${trialSessionId}`).emit('rate-modal-state', getRateModalUsers(trialSessionId));
    });

    socket.on('rate-modal-close', ({ trialSessionId }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;
      clearRateModalForSocket(trialSessionId, socket.id);
      // Broadcast to the full room including the sender so their own UI clears the ghost indicator
      trialsNsp.to(`trial:${trialSessionId}`).emit('rate-modal-state', getRateModalUsers(trialSessionId));
    });

    socket.on('trial-finished', ({ trialSessionId, finalTeams, matchHistory, updatedPlayers, isEarlyEnd }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;
      // Broadcast to all OTHER operators so they see the finished state
      socket.to(`trial:${trialSessionId}`).emit('trial-finished', { finalTeams, matchHistory, updatedPlayers, isEarlyEnd });
    });

    socket.on('metric-scores-update', async ({ trialSessionId, metricScores, isDraft }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;
      if (!metricScores || typeof metricScores !== 'object') return;

      try {
        const presenceForMetric = sessionPresence.get(trialSessionId);
        const metricUserInfo = presenceForMetric?.get(socket.id);

        if (!isDraft) {
          // Final submit: persist to DB
          await pool.query(
            `UPDATE TrialSession
             SET lobby_state = jsonb_set(
               COALESCE(lobby_state, '{}'),
               '{metricScores}',
               $1::jsonb
             )
             WHERE trial_session_id = $2`,
            [JSON.stringify(metricScores), trialSessionId]
          );
          // Broadcast with submittedBy to trigger chat message on receivers
          socket.to(`trial:${trialSessionId}`).emit('metric-scores-updated', {
            metricScores,
            submittedBy: metricUserInfo?.displayName || `User ${userId}`,
          });
        } else {
          // Draft/live update: broadcast scores without submittedBy (no chat message)
          socket.to(`trial:${trialSessionId}`).emit('metric-scores-updated', {
            metricScores,
          });
        }
      } catch (error) {
        logger.error('socket.trial.metric_scores_update_failed', { event: 'socket.trial.metric_scores_update_failed', error: error.message });
      }
    });

    socket.on('chat-message', ({ trialSessionId, text }) => {
      if (!currentTrialSessionId || currentTrialSessionId !== trialSessionId) return;
      if (!text || typeof text !== 'string') return;
      const sanitized = text.trim().slice(0, 500);
      if (!sanitized) return;

      const presence = sessionPresence.get(trialSessionId);
      const userInfo = presence?.get(socket.id);

      const message = {
        id: `${Date.now()}_${socket.id.slice(0, 6)}`,
        type: 'chat',
        userId,
        displayName: userInfo?.displayName || `User ${userId}`,
        avatarUrl: userInfo?.avatarUrl || null,
        text: sanitized,
        timestamp: new Date().toISOString(),
      };

      addChatMessage(trialSessionId, message);
      // Broadcast to ALL in room including sender
      trialsNsp.to(`trial:${trialSessionId}`).emit('chat-message', message);
    });

    socket.on('disconnect', () => {
      if (currentTrialSessionId) {
        releaseLocksForSocket(currentTrialSessionId, socket.id);
        const claimsReleased = releaseMatchClaimsForSocket(currentTrialSessionId, socket.id);
        const lobbyClaimsReleased = releaseLobbyClainsForSocket(currentTrialSessionId, socket.id);
        const rateModalCleared = clearRateModalForSocket(currentTrialSessionId, socket.id);
        removePresence(currentTrialSessionId, socket.id);

        trialsNsp.to(`trial:${currentTrialSessionId}`).emit('presence-update', getPresenceList(currentTrialSessionId));
        trialsNsp.to(`trial:${currentTrialSessionId}`).emit('lock-state', getLockState(currentTrialSessionId));
        if (claimsReleased) {
          trialsNsp.to(`trial:${currentTrialSessionId}`).emit('match-claims-update', getMatchClaimState(currentTrialSessionId));
        }
        if (lobbyClaimsReleased) {
          trialsNsp.to(`trial:${currentTrialSessionId}`).emit('lobby-claims-update', getLobbyClaimState(currentTrialSessionId));
        }
        if (rateModalCleared) {
          trialsNsp.to(`trial:${currentTrialSessionId}`).emit('rate-modal-state', getRateModalUsers(currentTrialSessionId));
        }
      }
    });
  });
}
