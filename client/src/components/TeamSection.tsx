import React, { useMemo } from 'react';
import type { Team, RoleSlot, PlayerNotes, Player, PlayerRatingDelta, PlayedCharacter } from '../types';
import { PlayerCard } from './PlayerCard';

interface TeamSectionProps {
  team: Team;
  teamColor: 'blue' | 'orange';
  roleSlots: RoleSlot[];
  lobbyName: string;
  matchName: string;
  playerNotes: PlayerNotes;
  editingNoteId: number | null;
  onAddNote: (playerId: number) => void;
  onSaveNote: (playerId: number, note: string) => void;
  setEditingNoteId: (id: number | null) => void;
  onReportWin: (winningTeam: 'teamA' | 'teamB') => void;
  onContextMenu?: (e: React.MouseEvent, player: Player) => void;
  onOpenActions?: (player: Player, anchorRect?: DOMRect) => void;
  onUnassign?: (player: Player) => void;
  onPlayerClick?: (player: Player) => void;
  showRoleComfort?: boolean;
  showMains?: boolean;
  currentGame?: string;
  matchStatus?: 'pending' | 'in_progress' | 'completed';
  matchWinner?: 'teamA' | 'teamB';
  ratingDeltas?: Record<number, PlayerRatingDelta>;
  voicePresenceSet?: Set<number>;
  gameCharacters?: Array<{ id: number; name: string; icon: string; icon_main: string; type: string }>;
  lobbyIndex?: number;
  matchIndex?: number;
  onSetPlayedCharacter?: (lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => void;
  claimedBy?: { displayName: string; avatarUrl: string | null } | null;
  isClaimedByMe?: boolean;
  onClaimTeam?: () => void;
  onReleaseTeam?: () => void;
  hasMetrics?: boolean;
  hasTeamRatings?: boolean;
  onRateTeam?: () => void;
  onRateInProgress?: () => void;
  onViewTeamRatings?: () => void;
  hasNewRatings?: boolean;
}

export const TeamSection: React.FC<TeamSectionProps> = ({
  team,
  teamColor,
  roleSlots,
  lobbyName,
  matchName,
  playerNotes,
  editingNoteId,
  onAddNote,
  onSaveNote,
  setEditingNoteId,
  onReportWin,
  onContextMenu,
  onOpenActions,
  onUnassign,
  onPlayerClick,
  showRoleComfort = true,
  showMains = true,
  currentGame = 'splatoon',
  matchStatus = 'pending',
  matchWinner,
  ratingDeltas,
  voicePresenceSet,
  gameCharacters = [],
  lobbyIndex,
  matchIndex,
  onSetPlayedCharacter,
  claimedBy,
  isClaimedByMe,
  onClaimTeam,
  onReleaseTeam,
  hasMetrics,
  hasTeamRatings,
  onRateTeam,
  onRateInProgress,
  onViewTeamRatings,
  hasNewRatings,
}) => {
  // Group slots by role
  const slotsByRole = useMemo(() => {
    const grouped: { [role: string]: typeof team.slots } = {};

    team.slots.forEach(slot => {
      if (!grouped[slot.role]) {
        grouped[slot.role] = [];
      }
      grouped[slot.role].push(slot);
    });

    return grouped;
  }, [team.slots]);

  const teamLabel = team.id === 'teamA' ? 'A' : 'B';
  const teamName = team.id === 'teamA' ? 'Team A' : 'Team B';

  const bgColor = teamColor === 'blue' ? 'bg-blue-600' : 'bg-orange-600';
  const hoverColor = teamColor === 'blue' ? 'hover:bg-blue-500' : 'hover:bg-orange-500';
  const textColor = teamColor === 'blue' ? 'text-blue-400' : 'text-orange-400';
  const dotColor = teamColor === 'blue' ? 'bg-blue-500' : 'bg-orange-500';

  // Count filled slots
  const filledSlots = team.slots.filter(slot => slot.player !== null).length;

  return (
    <div className="p-3">
      {/* Team Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded-full ${dotColor}`}></div>
          <h5 className={`font-semibold ${textColor} text-sm`}>{teamName}</h5>
          {matchStatus === 'completed' && matchWinner === team.id && (
            <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z" />
              <path d="M19 19H5v-2h14v2z" />
            </svg>
          )}
          <span className="text-xs text-slate-500">
            ({filledSlots}/{team.slots.length})
          </span>
          {/* Claim badge */}
          {claimedBy && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
              isClaimedByMe
                ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                : 'bg-slate-600/50 text-slate-400 border border-slate-500/30'
            }`}>
              {isClaimedByMe ? 'You' : claimedBy.displayName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {/* Claim - closed lock with label */}
          {matchStatus === 'in_progress' && onClaimTeam && !claimedBy && (
            <button
              onClick={(e) => { e.stopPropagation(); onClaimTeam(); }}
              title="Lock this team to yourself so others can't rate it simultaneously"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-colors border border-red-500/40 hover:border-red-500/60 text-[11px] font-medium"
            >
              <svg className="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              Lock
            </button>
          )}
          {/* Release - open lock with label */}
          {matchStatus === 'in_progress' && onReleaseTeam && isClaimedByMe && (
            <button
              onClick={(e) => { e.stopPropagation(); onReleaseTeam(); }}
              title="Release your lock so others can rate this team"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-green-500/10 hover:bg-green-500/20 text-green-400 hover:text-green-300 transition-colors border border-green-500/40 hover:border-green-500/60 text-[11px] font-medium"
            >
              <svg className="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
              </svg>
              Unlock
            </button>
          )}
          {/* Rate (in progress) - labelled button */}
          {matchStatus === 'in_progress' && (isClaimedByMe || !claimedBy) && onRateInProgress && (
            <button
              data-demo="demo-rate"
              onClick={(e) => { e.stopPropagation(); onRateInProgress(); }}
              title="Open rating panel for this team's players"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 hover:text-amber-300 transition-colors border border-amber-500/30 text-[11px] font-medium"
            >
              <svg className="w-3 h-3 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
              Rate
            </button>
          )}
          {/* Rate / Re-rate (completed) - labelled button.
              Hidden if another operator holds the team claim (they're likely rating it).
              The auto-lock in TrialsPage.handleOpenLiveRatingPanel ensures claims are
              released when the panel closes, keeping this gate accurate. */}
          {matchStatus === 'completed' && hasMetrics && (isClaimedByMe || !claimedBy) && onRateTeam && (
            <button
              onClick={(e) => { e.stopPropagation(); onRateTeam(); }}
              title={hasTeamRatings ? 'Update ratings for this team' : 'Rate players in this team'}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 hover:text-amber-300 transition-colors border border-amber-500/30 text-[11px] font-medium"
            >
              <svg className="w-3 h-3 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
              {hasTeamRatings ? 'Re-rate' : 'Rate'}
            </button>
          )}
          {/* View Ratings - icon button with new-ratings dot */}
          {hasMetrics && hasTeamRatings && onViewTeamRatings && (
            <button
              onClick={(e) => { e.stopPropagation(); onViewTeamRatings(); }}
              title={hasNewRatings ? 'View ratings (updated)' : 'View ratings'}
              className="relative w-7 h-7 rounded-lg flex items-center justify-center bg-slate-700/60 hover:bg-slate-600/60 text-slate-400 hover:text-slate-200 transition-colors border border-slate-600/40"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              {hasNewRatings && (
                <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              )}
            </button>
          )}
          {/* Report Win - primary labeled button */}
          {matchStatus === 'in_progress' && (
            <button
              onClick={(e) => { e.stopPropagation(); onReportWin(team.id as 'teamA' | 'teamB'); }}
              className={`flex items-center gap-1 ${bgColor} ${hoverColor} pl-1.5 pr-2.5 py-1 rounded-lg text-xs font-semibold transition-colors`}
            >
              <svg className="w-3 h-3 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
                <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z" />
                <path d="M19 19H5v-2h14v2z" />
              </svg>
              Win
            </button>
          )}
        </div>
      </div>

      {/* Render slots grouped by role */}
      <div className="space-y-3">
        {roleSlots.map(roleSlot => {
          const slots = slotsByRole[roleSlot.role] || [];
          const displayName = roleSlot.displayName || roleSlot.role;

          if (slots.length === 0) return null;

          return (
            <div key={roleSlot.role}>
              {/* Role Header */}
              <div className="flex items-center gap-2 mb-2">
                <h6 className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                  {displayName}
                </h6>
                <div className="flex-1 h-px bg-slate-700"></div>
                <span className="text-xs text-slate-500">
                  {slots.filter(s => s.player !== null).length}/{roleSlot.count}
                </span>
              </div>

              {/* Role Slots */}
              <div className="space-y-2">
                {slots.map(slot => (
                  <PlayerCard
                    key={slot.slotId}
                    player={slot.player}
                    teamColor={teamColor}
                    roleSlot={slot.role}
                    slotId={slot.slotId}
                    playerNotes={playerNotes}
                    editingNoteId={editingNoteId}
                    onAddNote={onAddNote}
                    onSaveNote={onSaveNote}
                    setEditingNoteId={setEditingNoteId}
                    onContextMenu={onContextMenu}
                    onOpenActions={onOpenActions}
                    onUnassign={slot.player ? onUnassign : undefined}
                    onClick={slot.player ? onPlayerClick : undefined}
                    showRoleComfort={showRoleComfort}
                    showMains={showMains}
                    currentGame={currentGame}
                    ratingDelta={ratingDeltas?.[slot.player?.id ?? -1]}
                    isInVoice={slot.player ? voicePresenceSet?.has(slot.player.id) : false}
                    playedCharacter={slot.playedCharacter}
                    gameCharacters={gameCharacters}
                    matchStatus={matchStatus}
                    onSelectCharacter={onSetPlayedCharacter && lobbyIndex != null && matchIndex != null ? (character) => {
                      onSetPlayedCharacter(lobbyIndex!, matchIndex!, team.id as 'teamA' | 'teamB', slot.slotId, character);
                    } : undefined}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
