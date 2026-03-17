export const TrialSocketEvents = {
  JOIN_TRIAL:           'join-trial',
  LOBBY_UPDATE:         'lobby-update',
  MATCH_STATUS_CHANGE:  'match-status-change',
  ROUND_UPDATE:         'round-update',
  METRIC_SCORES_UPDATE: 'metric-scores-update',
  TRIAL_FINISHED:       'trial-finished',
  CHAT_MESSAGE:         'chat-message',
  REQUEST_LOCK:         'request-lock',
  RELEASE_LOCK:         'release-lock',
  CLAIM_TEAM:           'claim-team',
  RELEASE_TEAM:         'release-team',
  CLAIM_LOBBY:          'claim-lobby',
  RELEASE_LOBBY:        'release-lobby',
} as const;

export { useTrialSocket } from '../hooks/useTrialSocket';
