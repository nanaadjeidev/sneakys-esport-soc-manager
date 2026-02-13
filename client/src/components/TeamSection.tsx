import React, { useMemo } from 'react';
import type { Team, RoleSlot, PlayerNotes, Player, PlayerRatingDelta } from '../types';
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
  voicePresenceSet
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
        </div>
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
