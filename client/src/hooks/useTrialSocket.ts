import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import type { Lobby, MatchStatus, ConnectedUser, LobbyLockMap, MatchClaimMap, LobbyClaimMap, MetricScores, RateModalMap, ChatMessage, ChatMessageIcon } from '../types';

interface TrialFinishedData {
  finalTeams: any[];
  matchHistory: any[];
  updatedPlayers: any[];
  isEarlyEnd?: boolean;
}

interface UseTrialSocketOptions {
  uniId: string | undefined;
  trialSessionId: string | undefined;
  onLobbyUpdated: (lobbyIndex: number, lobby: Lobby) => void;
  onMatchStatusChanged: (lobbyIndex: number, matchIndex: number, status: MatchStatus, winner?: 'teamA' | 'teamB') => void;
  onRoundUpdated: (currentRound: number, lobbies: Lobby[]) => void;
  onMetricScoresUpdated?: (scores: MetricScores) => void;
  onTrialFinished?: (data: TrialFinishedData) => void;
}

interface UseTrialSocketReturn {
  isConnected: boolean;
  connectedUsers: ConnectedUser[];
  lobbyLocks: LobbyLockMap;
  matchClaims: MatchClaimMap;
  lobbyClaims: LobbyClaimMap;
  rateModalUsers: RateModalMap;
  chatMessages: ChatMessage[];
  addSystemMessage: (text: string, icon?: ChatMessageIcon) => void;
  emitChatMessage: (text: string) => void;
  voicePresenceIds: Set<string>;
  discordError: string | null;
  clearDiscordError: () => void;
  emitLobbyUpdate: (lobbyIndex: number, lobby: Lobby) => void;
  emitMatchStatusChange: (lobbyIndex: number, matchIndex: number, status: MatchStatus, winner?: 'teamA' | 'teamB') => void;
  emitRoundUpdate: (currentRound: number, lobbies: Lobby[]) => void;
  emitMetricScores: (scores: MetricScores, isDraft?: boolean) => void;
  emitRateModalOpen: () => void;
  emitRateModalClose: () => void;
  emitTrialFinished: (data: TrialFinishedData) => void;
  requestLobbyLock: (lobbyId: number) => Promise<{ granted: boolean; reason?: string; heldBy?: string }>;
  releaseLobbyLock: (lobbyId: number) => void;
  claimTeam: (lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB') => Promise<{ granted: boolean; reason?: string }>;
  releaseTeam: (lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB') => void;
  claimLobby: (lobbyIndex: number) => Promise<{ granted: boolean; reason?: string }>;
  releaseLobby: (lobbyIndex: number) => void;
}

export function useTrialSocket({
  uniId,
  trialSessionId,
  onLobbyUpdated,
  onMatchStatusChanged,
  onRoundUpdated,
  onMetricScoresUpdated,
  onTrialFinished,
}: UseTrialSocketOptions): UseTrialSocketReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [connectedUsers, setConnectedUsers] = useState<ConnectedUser[]>([]);
  const [lobbyLocks, setLobbyLocks] = useState<LobbyLockMap>({});
  const [matchClaims, setMatchClaims] = useState<MatchClaimMap>({});
  const [lobbyClaims, setLobbyClaims] = useState<LobbyClaimMap>({});
  const [rateModalUsers, setRateModalUsers] = useState<RateModalMap>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [voicePresenceIds, setVoicePresenceIds] = useState<Set<string>>(new Set());
  const [discordError, setDiscordError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  // Presence diffing for join/leave system messages
  const prevConnectedUsersRef = useRef<ConnectedUser[]>([]);
  const hasInitialPresenceRef = useRef(false);

  // Use refs for callbacks to avoid reconnection on callback changes
  const onLobbyUpdatedRef = useRef(onLobbyUpdated);
  const onMatchStatusChangedRef = useRef(onMatchStatusChanged);
  const onRoundUpdatedRef = useRef(onRoundUpdated);
  const onMetricScoresUpdatedRef = useRef(onMetricScoresUpdated);
  const onTrialFinishedRef = useRef(onTrialFinished);

  useEffect(() => { onLobbyUpdatedRef.current = onLobbyUpdated; }, [onLobbyUpdated]);
  useEffect(() => { onMatchStatusChangedRef.current = onMatchStatusChanged; }, [onMatchStatusChanged]);
  useEffect(() => { onRoundUpdatedRef.current = onRoundUpdated; }, [onRoundUpdated]);
  useEffect(() => { onMetricScoresUpdatedRef.current = onMetricScoresUpdated; }, [onMetricScoresUpdated]);
  useEffect(() => { onTrialFinishedRef.current = onTrialFinished; }, [onTrialFinished]);

  useEffect(() => {
    if (!uniId || !trialSessionId) return;

    // Reset per-session state on reconnect
    prevConnectedUsersRef.current = [];
    hasInitialPresenceRef.current = false;
    setChatMessages([]);

    const socket = io('/trials', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    const joinTrial = () => {
      socket.emit('join-trial', {
        trialSessionId: parseInt(trialSessionId),
        uniId: parseInt(uniId),
      }, (response: any) => {
        if (response?.error) {
          console.error('[useTrialSocket] Failed to join trial:', response.error);
        }
      });
    };

    socket.on('connect', () => {
      setIsConnected(true);
      joinTrial();
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('lobby-updated', ({ lobbyIndex, lobby }: { lobbyIndex: number; lobby: Lobby }) => {
      onLobbyUpdatedRef.current(lobbyIndex, lobby);
    });

    socket.on('match-status-changed', ({ lobbyIndex, matchIndex, status, winner }: {
      lobbyIndex: number;
      matchIndex: number;
      status: MatchStatus;
      winner?: 'teamA' | 'teamB';
    }) => {
      onMatchStatusChangedRef.current(lobbyIndex, matchIndex, status, winner);
    });

    socket.on('round-updated', ({ currentRound, lobbies }: { currentRound: number; lobbies: Lobby[] }) => {
      setChatMessages(prev => [...prev, {
        id: `sys_round_${currentRound}_${Date.now()}`,
        type: 'system',
        displayName: 'system',
        text: `Round ${currentRound} started — moving players`,
        timestamp: new Date().toISOString(),
        icon: 'round',
      }]);
      onRoundUpdatedRef.current(currentRound, lobbies);
    });

    socket.on('presence-update', (users: ConnectedUser[]) => {
      if (!hasInitialPresenceRef.current) {
        // First snapshot — don't announce as joins, just set baseline
        hasInitialPresenceRef.current = true;
        prevConnectedUsersRef.current = users;
        setConnectedUsers(users);
        return;
      }
      const prev = prevConnectedUsersRef.current;
      const prevIds = new Set(prev.map(u => u.userId));
      const newIds = new Set(users.map(u => u.userId));
      const now = new Date().toISOString();
      const newMsgs: ChatMessage[] = [];
      for (const u of users) {
        if (!prevIds.has(u.userId)) {
          newMsgs.push({ id: `sys_${Date.now()}_${u.userId}`, type: 'system', displayName: 'system', text: `${u.displayName} joined`, timestamp: now, icon: 'join' });
        }
      }
      for (const u of prev) {
        if (!newIds.has(u.userId)) {
          newMsgs.push({ id: `sys_${Date.now()}_${u.userId}_l`, type: 'system', displayName: 'system', text: `${u.displayName} left`, timestamp: now, icon: 'leave' });
        }
      }
      if (newMsgs.length > 0) setChatMessages(prev => [...prev, ...newMsgs]);
      prevConnectedUsersRef.current = users;
      setConnectedUsers(users);
    });

    socket.on('lock-state', (locks: LobbyLockMap) => {
      setLobbyLocks(locks);
    });

    socket.on('match-claims-update', (claims: MatchClaimMap) => {
      setMatchClaims(claims);
    });

    socket.on('lobby-claims-update', (claims: LobbyClaimMap) => {
      setLobbyClaims(claims);
    });

    socket.on('voice-presence', ({ discordUserIds }: { discordUserIds: string[] }) => {
      setVoicePresenceIds(new Set(discordUserIds));
    });

    socket.on('discord-error', ({ message }: { message: string }) => {
      setDiscordError(message);
    });

    socket.on('metric-scores-updated', ({ metricScores, submittedBy }: { metricScores: MetricScores; submittedBy?: string }) => {
      if (submittedBy) {
        setChatMessages(prev => [...prev, {
          id: `sys_rating_${Date.now()}`,
          type: 'system',
          displayName: 'system',
          text: `${submittedBy} submitted player ratings`,
          timestamp: new Date().toISOString(),
          icon: 'rating',
        }]);
      }
      onMetricScoresUpdatedRef.current?.(metricScores);
    });

    socket.on('rate-modal-state', (users: RateModalMap) => {
      setRateModalUsers(users);
    });

    socket.on('trial-finished', (data: TrialFinishedData) => {
      setChatMessages(prev => [...prev, {
        id: `sys_finish_${Date.now()}`,
        type: 'system',
        displayName: 'system',
        text: 'Trial complete — team recommendations generated',
        timestamp: new Date().toISOString(),
        icon: 'finish',
      }]);
      onTrialFinishedRef.current?.(data);
    });

    socket.on('chat-history', (history: ChatMessage[]) => {
      setChatMessages(history);
    });

    socket.on('chat-message', (message: ChatMessage) => {
      setChatMessages(prev => [...prev, message]);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [uniId, trialSessionId]);

  const emitLobbyUpdate = useCallback((lobbyIndex: number, lobby: Lobby) => {
    if (!socketRef.current || !trialSessionId || !uniId) return;
    socketRef.current.emit('lobby-update', {
      trialSessionId: parseInt(trialSessionId),
      uniId: parseInt(uniId),
      lobbyIndex,
      lobby,
    });
  }, [trialSessionId, uniId]);

  const emitMatchStatusChange = useCallback((lobbyIndex: number, matchIndex: number, status: MatchStatus, winner?: 'teamA' | 'teamB') => {
    if (!socketRef.current || !trialSessionId || !uniId) return;
    socketRef.current.emit('match-status-change', {
      trialSessionId: parseInt(trialSessionId),
      uniId: parseInt(uniId),
      lobbyIndex,
      matchIndex,
      status,
      winner,
    });
  }, [trialSessionId, uniId]);

  const emitRoundUpdate = useCallback((currentRound: number, lobbies: Lobby[]) => {
    if (!socketRef.current || !trialSessionId || !uniId) return;
    socketRef.current.emit('round-update', {
      trialSessionId: parseInt(trialSessionId),
      uniId: parseInt(uniId),
      currentRound,
      lobbies,
    });
  }, [trialSessionId, uniId]);

  const emitMetricScores = useCallback((scores: MetricScores, isDraft = false) => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('metric-scores-update', {
      trialSessionId: parseInt(trialSessionId),
      metricScores: scores,
      isDraft,
    });
  }, [trialSessionId]);

  const addSystemMessage = useCallback((text: string, icon?: ChatMessageIcon) => {
    setChatMessages(prev => [...prev, {
      id: `sys_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'system',
      displayName: 'system',
      text,
      timestamp: new Date().toISOString(),
      icon,
    }]);
  }, []);

  const emitChatMessage = useCallback((text: string) => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('chat-message', {
      trialSessionId: parseInt(trialSessionId),
      text,
    });
  }, [trialSessionId]);

  const emitRateModalOpen = useCallback(() => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('rate-modal-open', { trialSessionId: parseInt(trialSessionId) });
  }, [trialSessionId]);

  const emitRateModalClose = useCallback(() => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('rate-modal-close', { trialSessionId: parseInt(trialSessionId) });
  }, [trialSessionId]);

  const emitTrialFinished = useCallback((data: TrialFinishedData) => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('trial-finished', {
      trialSessionId: parseInt(trialSessionId),
      ...data,
    });
  }, [trialSessionId]);

  const requestLobbyLock = useCallback((lobbyId: number): Promise<{ granted: boolean; reason?: string; heldBy?: string }> => {
    return new Promise((resolve) => {
      if (!socketRef.current || !trialSessionId) {
        resolve({ granted: false, reason: 'Not connected' });
        return;
      }
      socketRef.current.emit('request-lock', {
        trialSessionId: parseInt(trialSessionId),
        lobbyId,
      }, (response: any) => {
        resolve(response || { granted: false, reason: 'No response' });
      });
    });
  }, [trialSessionId]);

  const releaseLobbyLock = useCallback((lobbyId: number) => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('release-lock', {
      trialSessionId: parseInt(trialSessionId),
      lobbyId,
    });
  }, [trialSessionId]);

  const claimTeam = useCallback((lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB'): Promise<{ granted: boolean; reason?: string }> => {
    return new Promise((resolve) => {
      if (!socketRef.current || !trialSessionId) {
        resolve({ granted: false, reason: 'Not connected' });
        return;
      }
      socketRef.current.emit('claim-team', {
        trialSessionId: parseInt(trialSessionId),
        lobbyIndex,
        matchIndex,
        teamId,
      }, (response: any) => {
        resolve(response || { granted: false, reason: 'No response' });
      });
    });
  }, [trialSessionId]);

  const releaseTeam = useCallback((lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB') => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('release-team', {
      trialSessionId: parseInt(trialSessionId),
      lobbyIndex,
      matchIndex,
      teamId,
    });
  }, [trialSessionId]);

  const claimLobby = useCallback((lobbyIndex: number): Promise<{ granted: boolean; reason?: string }> => {
    return new Promise((resolve) => {
      if (!socketRef.current || !trialSessionId) {
        resolve({ granted: false, reason: 'Not connected' });
        return;
      }
      socketRef.current.emit('claim-lobby', {
        trialSessionId: parseInt(trialSessionId),
        lobbyIndex,
      }, (response: any) => {
        resolve(response || { granted: false, reason: 'No response' });
      });
    });
  }, [trialSessionId]);

  const releaseLobby = useCallback((lobbyIndex: number) => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('release-lobby', {
      trialSessionId: parseInt(trialSessionId),
      lobbyIndex,
    });
  }, [trialSessionId]);

  const clearDiscordError = useCallback(() => setDiscordError(null), []);

  return {
    isConnected,
    connectedUsers,
    lobbyLocks,
    matchClaims,
    lobbyClaims,
    rateModalUsers,
    chatMessages,
    addSystemMessage,
    emitChatMessage,
    voicePresenceIds,
    discordError,
    clearDiscordError,
    emitLobbyUpdate,
    emitMatchStatusChange,
    emitRoundUpdate,
    emitMetricScores,
    emitRateModalOpen,
    emitRateModalClose,
    emitTrialFinished,
    requestLobbyLock,
    releaseLobbyLock,
    claimTeam,
    releaseTeam,
    claimLobby,
    releaseLobby,
  };
}
