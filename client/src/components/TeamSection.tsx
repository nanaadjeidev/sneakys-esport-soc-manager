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
        <div className="flex items-center gap-1.5">
          {/* Claim/Release buttons */}
          {matchStatus === 'in_progress' && onClaimTeam && !claimedBy && (
            <button
              onClick={(e) => { e.stopPropagation(); onClaimTeam(); }}
              className="px-2 py-1 rounded text-[10px] font-medium bg-slate-600/60 hover:bg-slate-500/60 text-slate-300 transition-colors border border-slate-500/30"
            >
              Claim
            </button>
          )}
          {matchStatus === 'in_progress' && onReleaseTeam && isClaimedByMe && (
            <button
              onClick={(e) => { e.stopPropagation(); onReleaseTeam(); }}
              className="px-2 py-1 rounded text-[10px] font-medium bg-slate-700/60 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors"
            >
              Release
            </button>
          )}
          {/* Report Win - available to everyone regardless of claims */}
          {matchStatus === 'in_progress' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onReportWin(team.id as 'teamA' | 'teamB');
              }}
              className={`${bgColor} ${hoverColor} px-2 py-1 rounded text-xs font-medium transition-colors`}
            >
              Report Win
            </button>
          )}
          {/* Rate during match - for claimed team (or anyone if unclaimed) in non-lobby mode */}
          {matchStatus === 'in_progress' && (isClaimedByMe || !claimedBy) && onRateInProgress && (
            <button
              onClick={(e) => { e.stopPropagation(); onRateInProgress(); }}
              className="px-2 py-1 rounded text-[10px] font-medium bg-amber-600/80 hover:bg-amber-500/80 text-white transition-colors"
            >
              Rate
            </button>
          )}
          {/* Rate after match - only for this team's claimer (or anyone if unclaimed) */}
          {matchStatus === 'completed' && hasMetrics && (isClaimedByMe || !claimedBy) && onRateTeam && (
            <button
              onClick={(e) => { e.stopPropagation(); onRateTeam(); }}
              className="px-2 py-1 rounded text-[10px] font-medium bg-amber-600/80 hover:bg-amber-500/80 text-white transition-colors"
            >
              {hasTeamRatings ? 'Re-rate' : 'Rate'}
            </button>
          )}
          {/* View Ratings - for non-claimers when team has been rated */}
          {matchStatus === 'completed' && hasMetrics && hasTeamRatings && !isClaimedByMe && claimedBy && onViewTeamRatings && (
            <div className="flex items-center gap-1">
              <button
                onClick={(e) => { e.stopPropagation(); onViewTeamRatings(); }}
                className="px-2 py-1 rounded text-[10px] font-medium bg-slate-600/60 hover:bg-slate-500/60 text-slate-300 transition-colors border border-slate-500/30"
              >
                View Ratings
              </button>
              {hasNewRatings && (
                <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" title="New ratings submitted" />
              )}
            </div>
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
