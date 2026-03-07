import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import type { Lobby, MatchStatus, ConnectedUser, LobbyLockMap, MatchClaimMap, LobbyClaimMap, MetricScores } from '../types';

interface UseTrialSocketOptions {
  uniId: string | undefined;
  trialSessionId: string | undefined;
  onLobbyUpdated: (lobbyIndex: number, lobby: Lobby) => void;
  onMatchStatusChanged: (lobbyIndex: number, matchIndex: number, status: MatchStatus, winner?: 'teamA' | 'teamB') => void;
  onRoundUpdated: (currentRound: number, lobbies: Lobby[]) => void;
  onMetricScoresUpdated?: (scores: MetricScores) => void;
}

interface UseTrialSocketReturn {
  isConnected: boolean;
  connectedUsers: ConnectedUser[];
  lobbyLocks: LobbyLockMap;
  matchClaims: MatchClaimMap;
  lobbyClaims: LobbyClaimMap;
  voicePresenceIds: Set<string>;
  discordError: string | null;
  clearDiscordError: () => void;
  emitLobbyUpdate: (lobbyIndex: number, lobby: Lobby) => void;
  emitMatchStatusChange: (lobbyIndex: number, matchIndex: number, status: MatchStatus, winner?: 'teamA' | 'teamB') => void;
  emitRoundUpdate: (currentRound: number, lobbies: Lobby[]) => void;
  emitMetricScores: (scores: MetricScores) => void;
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
}: UseTrialSocketOptions): UseTrialSocketReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [connectedUsers, setConnectedUsers] = useState<ConnectedUser[]>([]);
  const [lobbyLocks, setLobbyLocks] = useState<LobbyLockMap>({});
  const [matchClaims, setMatchClaims] = useState<MatchClaimMap>({});
  const [lobbyClaims, setLobbyClaims] = useState<LobbyClaimMap>({});
  const [voicePresenceIds, setVoicePresenceIds] = useState<Set<string>>(new Set());
  const [discordError, setDiscordError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // Use refs for callbacks to avoid reconnection on callback changes
  const onLobbyUpdatedRef = useRef(onLobbyUpdated);
  const onMatchStatusChangedRef = useRef(onMatchStatusChanged);
  const onRoundUpdatedRef = useRef(onRoundUpdated);
  const onMetricScoresUpdatedRef = useRef(onMetricScoresUpdated);

  useEffect(() => { onLobbyUpdatedRef.current = onLobbyUpdated; }, [onLobbyUpdated]);
  useEffect(() => { onMatchStatusChangedRef.current = onMatchStatusChanged; }, [onMatchStatusChanged]);
  useEffect(() => { onRoundUpdatedRef.current = onRoundUpdated; }, [onRoundUpdated]);
  useEffect(() => { onMetricScoresUpdatedRef.current = onMetricScoresUpdated; }, [onMetricScoresUpdated]);

  useEffect(() => {
    if (!uniId || !trialSessionId) return;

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
      onRoundUpdatedRef.current(currentRound, lobbies);
    });

    socket.on('presence-update', (users: ConnectedUser[]) => {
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

    socket.on('metric-scores-updated', ({ metricScores }: { metricScores: MetricScores }) => {
      onMetricScoresUpdatedRef.current?.(metricScores);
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

  const emitMetricScores = useCallback((scores: MetricScores) => {
    if (!socketRef.current || !trialSessionId) return;
    socketRef.current.emit('metric-scores-update', {
      trialSessionId: parseInt(trialSessionId),
      metricScores: scores,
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
    voicePresenceIds,
    discordError,
    clearDiscordError,
    emitLobbyUpdate,
    emitMatchStatusChange,
    emitRoundUpdate,
    emitMetricScores,
    requestLobbyLock,
    releaseLobbyLock,
    claimTeam,
    releaseTeam,
    claimLobby,
    releaseLobby,
  };
}
