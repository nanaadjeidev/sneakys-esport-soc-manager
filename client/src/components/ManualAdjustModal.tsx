import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  type Announcements
} from '@dnd-kit/core';
import { TeamSection } from './TeamSection';
import { PlayerCard } from './PlayerCard';

// Droppable zone for the unassigned players area
const UnassignedDropZone: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setNodeRef, isOver } = useDroppable({
    id: 'unassigned-drop-zone',
    data: {
      type: 'slot',
      slotId: 'unassigned-drop-zone',
    }
  });

  return (
    <div
      ref={setNodeRef}
      className={`flex-1 overflow-auto p-4 transition-colors ${isOver ? 'bg-fuchsia-500/10' : ''}`}
    >
      {children}
    </div>
  );
};
import type { Match, Player, GameConfig, PlayerNotes, RoleSlot, PlayerSlot, PlayedCharacter } from '../types';

interface ManualAdjustModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: Match;
  gameConfig: GameConfig;
  onSaveChanges: (updatedMatch: Match, updatedUnassigned: Player[]) => void;
  unassignedPlayers: Player[];
  playerNotes: PlayerNotes;
  editingNoteId: number | null;
  onAddNote: (playerId: number) => void;
  onSaveNote: (playerId: number, note: string) => void;
  setEditingNoteId: (id: number | null) => void;
  lobbyName: string;
  gameCharacters?: Array<{ id: number; name: string; icon: string; icon_main: string; type: string }>;
  lobbyIndex?: number;
  matchIndex?: number;
  matchStatus?: 'pending' | 'in_progress' | 'completed';
  onSetPlayedCharacter?: (lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => void;
}

export const ManualAdjustModal: React.FC<ManualAdjustModalProps> = ({
  isOpen,
  onClose,
  match,
  gameConfig,
  onSaveChanges,
  unassignedPlayers,
  playerNotes,
  editingNoteId,
  onAddNote,
  onSaveNote,
  setEditingNoteId,
  lobbyName,
  gameCharacters,
  lobbyIndex,
  matchIndex,
  matchStatus,
  onSetPlayedCharacter,
}) => {
  // Local working state - changes don't affect parent until saved
  const [workingMatch, setWorkingMatch] = useState<Match>(match);
  const [workingUnassigned, setWorkingUnassigned] = useState<Player[]>(unassignedPlayers);
  const [activePlayer, setActivePlayer] = useState<Player | null>(null);
  const [mobileTab, setMobileTab] = useState<'teamA' | 'teamB' | 'unassigned'>('teamA');

  // Only reset working state when the modal opens fresh - NOT on every prop change,
  // which would wipe out local edits (e.g. auto-assign) when socket events update lobbies
  const prevIsOpen = useRef(false);
  useEffect(() => {
    if (isOpen && !prevIsOpen.current) {
      setWorkingMatch(match);
      setWorkingUnassigned(unassignedPlayers);
    }
    prevIsOpen.current = isOpen;
  }, [isOpen, match, unassignedPlayers]);

  // Normalise game rank_order to 0-100 relative to the highest-ranked player
  // visible in this modal (both teams + unassigned). Using relative normalisation
  // keeps the scale game-agnostic regardless of how many tiers a game has.
  const maxRankOrder = useMemo(() => {
    const allPlayers = [
      ...workingMatch.teamA.slots.map(s => s.player),
      ...workingMatch.teamB.slots.map(s => s.player),
      ...workingUnassigned,
    ].filter(Boolean) as Player[];
    return Math.max(1, ...allPlayers.map(p => p.rankOrder ?? 0));
  }, [workingMatch, workingUnassigned]);

  // Skill value priority: TrueSkill (once match data exists) → game rank → seeding → 50.
  // TrueSkill is only reliable after matches have been played; before that, game rank
  // is a far better signal than the default mu of 50.
  const getPlayerSkillValue = (player: Player): number => {
    const roleRatings = player.roleRatings;
    if (roleRatings) {
      const played = Object.values(roleRatings).filter(rr => rr.matchesInRole > 0);
      if (played.length > 0) return played.reduce((sum, rr) => sum + rr.mu, 0) / played.length;
    }
    if (player.rankOrder != null) return (player.rankOrder / maxRankOrder) * 100;
    if (player.trialRating != null) return player.trialRating * 10;
    return 50;
  };

  // Check if all slots are empty (no players assigned)
  const allSlotsEmpty = useMemo(() => {
    const teamAEmpty = workingMatch.teamA.slots.every(slot => slot.player === null);
    const teamBEmpty = workingMatch.teamB.slots.every(slot => slot.player === null);
    return teamAEmpty && teamBEmpty;
  }, [workingMatch]);

  // Calculate team balance ratings
  const balanceRatings = useMemo(() => {
    const teamAPlayers = workingMatch.teamA.slots.filter(s => s.player).map(s => ({ player: s.player!, role: s.role }));
    const teamBPlayers = workingMatch.teamB.slots.filter(s => s.player).map(s => ({ player: s.player!, role: s.role }));

    // If no players assigned, return null
    if (teamAPlayers.length === 0 && teamBPlayers.length === 0) {
      return null;
    }

    // Calculate average skill (0-100 scale) for each team
    const getAvgRating = (players: Array<{ player: Player; role: string }>) => {
      if (players.length === 0) return 50; // Default to 50 if no players
      const sum = players.reduce((acc, { player }) => {
        return acc + getPlayerSkillValue(player);
      }, 0);
      return sum / players.length;
    };

    // Calculate average comfort for assigned roles
    const getAvgComfort = (players: Array<{ player: Player; role: string }>) => {
      if (players.length === 0) return 5; // Default to 5 if no players
      const sum = players.reduce((acc, { player, role }) => {
        const comfort = player.roleComfort?.[role];
        // Handle undefined or NaN comfort
        return acc + (typeof comfort === 'number' && !isNaN(comfort) ? comfort : 5);
      }, 0);
      return sum / players.length;
    };

    const teamARating = getAvgRating(teamAPlayers);
    const teamBRating = getAvgRating(teamBPlayers);
    const teamAComfort = getAvgComfort(teamAPlayers);
    const teamBComfort = getAvgComfort(teamBPlayers);

    // Calculate balance scores (100 = perfectly balanced, 0 = very unbalanced)
    // Only calculate balance if both teams have players
    let rankBalance = 100;
    let comfortBalance = 100;

    if (teamAPlayers.length > 0 && teamBPlayers.length > 0) {
      // Rating balance: how close the average ratings are (max diff would be ~100)
      const ratingDiff = Math.abs(teamARating - teamBRating);
      rankBalance = Math.max(0, Math.min(100, 100 - ratingDiff)); // 1 point diff = 1% penalty

      // Comfort balance: how close the average comforts are (max diff would be ~10)
      const comfortDiff = Math.abs(teamAComfort - teamBComfort);
      comfortBalance = Math.max(0, Math.min(100, 100 - (comfortDiff * 10)));
    }

    // Total comfort score: average comfort across both teams (scaled to 100)
    const allPlayers = [...teamAPlayers, ...teamBPlayers];
    const totalComfort = allPlayers.length > 0
      ? allPlayers.reduce((acc, { player, role }) => {
          const comfort = player.roleComfort?.[role];
          return acc + (typeof comfort === 'number' && !isNaN(comfort) ? comfort : 5);
        }, 0) / allPlayers.length
      : 5;
    const comfortScore = Math.max(0, Math.min(100, (totalComfort / 10) * 100));

    // Overall balance: weighted combination
    const overallBalance = Math.round((rankBalance * 0.4) + (comfortBalance * 0.3) + (comfortScore * 0.3));

    return {
      teamARating: isNaN(teamARating) ? '50' : Math.round(teamARating).toString(),
      teamBRating: isNaN(teamBRating) ? '50' : Math.round(teamBRating).toString(),
      teamAComfort: isNaN(teamAComfort) ? '5.0' : teamAComfort.toFixed(1),
      teamBComfort: isNaN(teamBComfort) ? '5.0' : teamBComfort.toFixed(1),
      rankBalance: isNaN(rankBalance) ? 100 : Math.round(rankBalance),
      comfortBalance: isNaN(comfortBalance) ? 100 : Math.round(comfortBalance),
      comfortScore: isNaN(comfortScore) ? 50 : Math.round(comfortScore),
      overallBalance: isNaN(overallBalance) ? 50 : overallBalance,
      hasPlayers: teamAPlayers.length > 0 || teamBPlayers.length > 0
    };
  }, [workingMatch]);

  // Auto-assign players to maximise comfort and balance teams
  const handleAutoAssign = () => {
    if (workingUnassigned.length === 0) return;

    // Exclude players marked as not present
    const availablePlayers = workingUnassigned.filter(p => !p.notPresent);
    const teamASlots = workingMatch.teamA.slots.map(s => ({ ...s }));
    const teamBSlots = workingMatch.teamB.slots.map(s => ({ ...s }));

    // Get all unique roles needed
    const roles = [...new Set([...teamASlots, ...teamBSlots].map(s => s.role))];

    // For each role, find players sorted by comfort for that role
    const playersByRoleComfort: Record<string, Player[]> = {};
    for (const role of roles) {
      playersByRoleComfort[role] = [...availablePlayers].sort((a, b) => {
        const comfortA = a.roleComfort?.[role] || 5;
        const comfortB = b.roleComfort?.[role] || 5;
        return comfortB - comfortA; // Higher comfort first
      });
    }

    // Track assigned players
    const assignedPlayerIds = new Set<number>();

    // Assign players to slots, alternating between teams to balance
    // First, collect all slots with their roles
    const allSlots: Array<{ slot: PlayerSlot; team: 'A' | 'B'; index: number }> = [];
    teamASlots.forEach((slot, index) => allSlots.push({ slot, team: 'A', index }));
    teamBSlots.forEach((slot, index) => allSlots.push({ slot, team: 'B', index }));

    // Sort slots by role to fill same roles together (helps with balancing)
    allSlots.sort((a, b) => a.slot.role.localeCompare(b.slot.role));

    // Group slots by role
    const slotsByRole: Record<string, Array<{ slot: PlayerSlot; team: 'A' | 'B'; index: number }>> = {};
    for (const slotInfo of allSlots) {
      const role = slotInfo.slot.role;
      if (!slotsByRole[role]) slotsByRole[role] = [];
      slotsByRole[role].push(slotInfo);
    }

    // For each role, assign best available players while balancing teams
    for (const role of roles) {
      const slotsForRole = slotsByRole[role] || [];
      const playersForRole = playersByRoleComfort[role].filter(p => !assignedPlayerIds.has(p.id));

      // Sort players by comfort desc, then by skill for tiebreaking
      playersForRole.sort((a, b) => {
        const comfortA = a.roleComfort?.[role] || 5;
        const comfortB = b.roleComfort?.[role] || 5;
        if (comfortB !== comfortA) return comfortB - comfortA;
        return getPlayerSkillValue(b) - getPlayerSkillValue(a);
      });

      // Separate slots by team
      const teamASlotsForRole = slotsForRole.filter(s => s.team === 'A');
      const teamBSlotsForRole = slotsForRole.filter(s => s.team === 'B');

      // Assign alternating between teams to balance skill
      let teamAIndex = 0;
      let teamBIndex = 0;
      let assignToA = true;

      for (const player of playersForRole) {
        if (teamAIndex >= teamASlotsForRole.length && teamBIndex >= teamBSlotsForRole.length) break;

        if (assignToA && teamAIndex < teamASlotsForRole.length) {
          const slotInfo = teamASlotsForRole[teamAIndex];
          teamASlots[slotInfo.index] = { ...teamASlots[slotInfo.index], player };
          assignedPlayerIds.add(player.id);
          teamAIndex++;
          assignToA = !assignToA;
        } else if (!assignToA && teamBIndex < teamBSlotsForRole.length) {
          const slotInfo = teamBSlotsForRole[teamBIndex];
          teamBSlots[slotInfo.index] = { ...teamBSlots[slotInfo.index], player };
          assignedPlayerIds.add(player.id);
          teamBIndex++;
          assignToA = !assignToA;
        } else if (teamAIndex < teamASlotsForRole.length) {
          const slotInfo = teamASlotsForRole[teamAIndex];
          teamASlots[slotInfo.index] = { ...teamASlots[slotInfo.index], player };
          assignedPlayerIds.add(player.id);
          teamAIndex++;
        } else if (teamBIndex < teamBSlotsForRole.length) {
          const slotInfo = teamBSlotsForRole[teamBIndex];
          teamBSlots[slotInfo.index] = { ...teamBSlots[slotInfo.index], player };
          assignedPlayerIds.add(player.id);
          teamBIndex++;
        }
      }
    }

    // Update state
    const newUnassigned = availablePlayers.filter(p => !assignedPlayerIds.has(p.id));

    setWorkingMatch({
      ...workingMatch,
      teamA: { ...workingMatch.teamA, slots: teamASlots },
      teamB: { ...workingMatch.teamB, slots: teamBSlots }
    });
    setWorkingUnassigned(newUnassigned);
  };

  // Unassign a player from their team slot (used by X button on player cards)
  const handleUnassignPlayer = (player: Player): void => {
    setWorkingMatch(prev => ({
      ...prev,
      teamA: {
        ...prev.teamA,
        slots: prev.teamA.slots.map(slot =>
          slot.player?.id === player.id ? { ...slot, player: null } : slot
        )
      },
      teamB: {
        ...prev.teamB,
        slots: prev.teamB.slots.map(slot =>
          slot.player?.id === player.id ? { ...slot, player: null } : slot
        )
      }
    }));
    setWorkingUnassigned(prev => [...prev, player]);
  };

  // Configure sensors for drag-and-drop
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor)
  );

  // Custom screen reader announcements
  const announcements: Announcements = {
    onDragStart({ active }) {
      const player = active.data.current?.player as Player | undefined;
      if (!player) return '';
      return `Picked up ${player.name}. Use arrow keys to move, space or enter to drop, escape to cancel.`;
    },
    onDragOver({ active, over }) {
      const player = active.data.current?.player as Player | undefined;
      const targetRole = over?.data.current?.roleSlot as string | undefined;

      if (!player) return '';
      if (!over) return `${player.name} is not over a droppable area.`;

      return `${player.name} is over ${targetRole || 'slot'}. Press space or enter to drop.`;
    },
    onDragEnd({ active, over }) {
      const player = active.data.current?.player as Player | undefined;
      const targetRole = over?.data.current?.roleSlot as string | undefined;

      if (!player) return '';
      if (!over) return `${player.name} was dropped outside a slot and was not moved.`;

      return `${player.name} was placed in ${targetRole || 'slot'}.`;
    },
    onDragCancel({ active }) {
      const player = active.data.current?.player as Player | undefined;
      if (!player) return '';
      return `Dragging ${player.name} was cancelled. Player was not moved.`;
    },
  };

  const handleDragStart = (event: DragStartEvent): void => {
    const { active } = event;
    const player = active.data.current?.player;
    if (player) {
      setActivePlayer(player);
    }
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    const { active, over } = event;
    setActivePlayer(null);

    if (!over) return;

    const draggedPlayer = active.data.current?.player as Player | null;
    const sourceSlotId = active.data.current?.sourceSlot as string | undefined;
    const targetSlotId = over.data.current?.slotId as string | undefined;
    const sourceIsUnassigned = sourceSlotId?.startsWith('unassigned-');

    if (!draggedPlayer) return;
    if (sourceSlotId === targetSlotId) return;

    // Create updated match
    let updatedMatch = { ...workingMatch };
    let updatedUnassigned = [...workingUnassigned];

    // Remove player from source
    if (sourceIsUnassigned) {
      // Remove from unassigned list
      updatedUnassigned = updatedUnassigned.filter(p => p.id !== draggedPlayer.id);
    } else if (sourceSlotId) {
      // Remove from team slot
      updatedMatch = {
        ...updatedMatch,
        teamA: {
          ...updatedMatch.teamA,
          slots: updatedMatch.teamA.slots.map(slot =>
            slot.slotId === sourceSlotId ? { ...slot, player: null } : slot
          )
        },
        teamB: {
          ...updatedMatch.teamB,
          slots: updatedMatch.teamB.slots.map(slot =>
            slot.slotId === sourceSlotId ? { ...slot, player: null } : slot
          )
        }
      };
    }

    // Add player to target
    if (targetSlotId) {
      // Check if target is the unassigned drop zone or an unassigned player card
      const targetIsUnassigned = targetSlotId === 'unassigned-drop-zone' || targetSlotId.startsWith('unassigned-');
      if (targetIsUnassigned) {
        // Player is being moved to unassigned
        if (!sourceIsUnassigned) {
          updatedUnassigned.push(draggedPlayer);
        }
        setWorkingMatch(updatedMatch);
        setWorkingUnassigned(updatedUnassigned);
        return;
      }

      // Check if target slot already has a player
      const targetSlotA = updatedMatch.teamA.slots.find(s => s.slotId === targetSlotId);
      const targetSlotB = updatedMatch.teamB.slots.find(s => s.slotId === targetSlotId);
      const displacedPlayer = targetSlotA?.player || targetSlotB?.player;

      // If there's a displaced player and source is from a team slot, SWAP them
      if (displacedPlayer && sourceSlotId && !sourceIsUnassigned) {
        // Swap: dragged player goes to target, displaced player goes to source
        updatedMatch = {
          ...updatedMatch,
          teamA: {
            ...updatedMatch.teamA,
            slots: updatedMatch.teamA.slots.map(slot => {
              if (slot.slotId === targetSlotId) return { ...slot, player: draggedPlayer };
              if (slot.slotId === sourceSlotId) return { ...slot, player: displacedPlayer };
              return slot;
            })
          },
          teamB: {
            ...updatedMatch.teamB,
            slots: updatedMatch.teamB.slots.map(slot => {
              if (slot.slotId === targetSlotId) return { ...slot, player: draggedPlayer };
              if (slot.slotId === sourceSlotId) return { ...slot, player: displacedPlayer };
              return slot;
            })
          }
        };
      } else {
        // No swap: if displaced player exists and source is unassigned, send displaced to unassigned
        if (displacedPlayer && sourceIsUnassigned) {
          updatedUnassigned.push(displacedPlayer);
        }

        // Place player in target slot
        updatedMatch = {
          ...updatedMatch,
          teamA: {
            ...updatedMatch.teamA,
            slots: updatedMatch.teamA.slots.map(slot =>
              slot.slotId === targetSlotId ? { ...slot, player: draggedPlayer } : slot
            )
          },
          teamB: {
            ...updatedMatch.teamB,
            slots: updatedMatch.teamB.slots.map(slot =>
              slot.slotId === targetSlotId ? { ...slot, player: draggedPlayer } : slot
            )
          }
        };
      }
    }

    setWorkingMatch(updatedMatch);
    setWorkingUnassigned(updatedUnassigned);
  };

  const handleSave = (): void => {
    onSaveChanges(workingMatch, workingUnassigned);
    onClose();
  };

  const handleCancel = (): void => {
    // Reset to original state
    setWorkingMatch(match);
    setWorkingUnassigned(unassignedPlayers);
    onClose();
  };

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleCancel();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, match, unassignedPlayers]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md"
      onClick={handleCancel}
    >
      <div
        className="bg-gradient-to-br from-slate-800 to-slate-900 shadow-2xl shadow-purple-900/20 w-full h-full sm:w-[95vw] sm:h-[90vh] rounded-none sm:rounded-2xl flex flex-col border border-purple-500/30 backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-purple-500/20 bg-gradient-to-r from-purple-900/30 to-cyan-900/30 gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">Manual Team Adjustment</h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {lobbyName} - {workingMatch.name}
              </p>
            </div>

            {/* Balance Ratings */}
            {balanceRatings && balanceRatings.hasPlayers && (
              <div className="flex items-center gap-4 px-4 py-2 bg-slate-800/50 rounded-xl border border-slate-600/50 overflow-x-auto">
                {/* Rank Balance */}
                <div className="text-center" title={`How evenly matched the teams are by skill rank.\nTeam A avg rank score: ${balanceRatings.teamARating} / 100\nTeam B avg rank score: ${balanceRatings.teamBRating} / 100\nEach point of difference costs 1 %. 100 % = perfectly even.`}>
                  <div className="text-xs text-slate-400 mb-0.5">Rank</div>
                  <div className={`text-lg font-bold ${
                    balanceRatings.rankBalance >= 80 ? 'text-emerald-400' :
                    balanceRatings.rankBalance >= 60 ? 'text-yellow-400' :
                    'text-red-400'
                  }`}>
                    {balanceRatings.rankBalance}%
                  </div>
                </div>

                <div className="w-px h-8 bg-slate-600" />

                {/* Comfort — absolute average comfort across all assigned players */}
                <div className="text-center" title={`Average role-comfort across all assigned players (0–10 per player, scaled to 100 %).\nTeam A avg: ${balanceRatings.teamAComfort} / 10\nTeam B avg: ${balanceRatings.teamBComfort} / 10\nLow = players are out of their preferred roles.`}>
                  <div className="text-xs text-slate-400 mb-0.5">Comfort</div>
                  <div className={`text-lg font-bold ${
                    balanceRatings.comfortScore >= 80 ? 'text-emerald-400' :
                    balanceRatings.comfortScore >= 60 ? 'text-yellow-400' :
                    'text-red-400'
                  }`}>
                    {balanceRatings.comfortScore}%
                  </div>
                </div>

                <div className="w-px h-8 bg-slate-600" />

                {/* Comfort Fairness — how evenly comfort is distributed between teams */}
                <div className="text-center" title={`How evenly role-comfort is split between the two teams.\nTeam A avg: ${balanceRatings.teamAComfort} / 10\nTeam B avg: ${balanceRatings.teamBComfort} / 10\n100 % = both teams are equally comfortable. Each 0.1 difference costs 1 %.`}>
                  <div className="text-xs text-slate-400 mb-0.5">Comfort Fairness</div>
                  <div className={`text-lg font-bold ${
                    balanceRatings.comfortBalance >= 80 ? 'text-emerald-400' :
                    balanceRatings.comfortBalance >= 60 ? 'text-yellow-400' :
                    'text-red-400'
                  }`}>
                    {balanceRatings.comfortBalance}%
                  </div>
                </div>

                <div className="w-px h-8 bg-slate-600" />

                {/* Overall Balance */}
                <div className="text-center" title={`Weighted overall score: 40 % Rank + 30 % Comfort Fairness + 30 % Comfort.\nRank: ${balanceRatings.rankBalance} % | Fairness: ${balanceRatings.comfortBalance} % | Comfort: ${balanceRatings.comfortScore} %`}>
                  <div className="text-xs text-slate-400 mb-0.5">Overall</div>
                  <div className={`text-lg font-bold ${
                    balanceRatings.overallBalance >= 80 ? 'text-emerald-400' :
                    balanceRatings.overallBalance >= 60 ? 'text-yellow-400' :
                    'text-red-400'
                  }`}>
                    {balanceRatings.overallBalance}%
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            {allSlotsEmpty && workingUnassigned.length > 0 && (
              <button
                data-demo="demo-auto-assign"
                onClick={handleAutoAssign}
                className="px-3 sm:px-4 py-1.5 sm:py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl transition-all font-medium shadow-lg shadow-emerald-500/20 flex items-center gap-2 text-sm sm:text-base"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <span className="hidden sm:inline">Auto Assign</span>
                <span className="sm:hidden">Auto</span>
              </button>
            )}
            <button
              onClick={handleCancel}
              className="px-3 sm:px-4 py-1.5 sm:py-2 bg-slate-700/80 hover:bg-slate-600/80 text-white rounded-xl transition-colors backdrop-blur-sm border border-slate-600/50 text-sm sm:text-base"
            >
              Cancel
            </button>
            <button
              data-demo="demo-modal-save"
              onClick={handleSave}
              className="px-3 sm:px-4 py-1.5 sm:py-2 bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white rounded-xl transition-all font-medium shadow-lg shadow-purple-500/20 text-sm sm:text-base"
            >
              Save
            </button>
          </div>
        </div>

        {/* Mobile Tab Bar */}
        <div className="lg:hidden flex border-b border-purple-500/20 bg-slate-800/50">
          <button
            onClick={() => setMobileTab('teamA')}
            className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors ${
              mobileTab === 'teamA'
                ? 'text-cyan-300 border-b-2 border-cyan-400 bg-cyan-600/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Team A
          </button>
          <button
            onClick={() => setMobileTab('teamB')}
            className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors ${
              mobileTab === 'teamB'
                ? 'text-purple-300 border-b-2 border-purple-400 bg-purple-600/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Team B
          </button>
          <button
            onClick={() => setMobileTab('unassigned')}
            className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors ${
              mobileTab === 'unassigned'
                ? 'text-fuchsia-300 border-b-2 border-fuchsia-400 bg-fuchsia-600/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Unassigned ({workingUnassigned.length})
          </button>
        </div>

        {/* Content */}
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable: 'To pick up a player, press space or enter. While dragging, use arrow keys to move, space or enter to drop, escape to cancel.',
            },
          }}
        >
          <div className="flex-1 overflow-auto p-3 sm:p-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
              {/* Team A */}
              <div className={`bg-slate-700/30 backdrop-blur-sm rounded-xl border border-cyan-500/30 overflow-hidden ${mobileTab !== 'teamA' ? 'hidden lg:flex' : 'flex'} flex-col`}>
                <div className="bg-cyan-600/20 border-b border-cyan-500/30 px-4 py-3 hidden lg:block">
                  <h3 className="text-lg font-semibold text-cyan-300">Team A</h3>
                </div>
                <div className="flex-1 overflow-auto">
                  <TeamSection
                    team={workingMatch.teamA}
                    teamColor="blue"
                    roleSlots={gameConfig.roleSlots as RoleSlot[]}
                    lobbyName={lobbyName}
                    matchName={workingMatch.name}
                    playerNotes={playerNotes}
                    editingNoteId={editingNoteId}
                    onAddNote={onAddNote}
                    onSaveNote={onSaveNote}
                    setEditingNoteId={setEditingNoteId}
                    onReportWin={() => {}}
                    onUnassign={handleUnassignPlayer}
                    gameCharacters={gameCharacters}
                    lobbyIndex={lobbyIndex}
                    matchIndex={matchIndex}
                    matchStatus={matchStatus}
                    onSetPlayedCharacter={onSetPlayedCharacter}
                  />
                </div>
              </div>

              {/* Team B */}
              <div className={`bg-slate-700/30 backdrop-blur-sm rounded-xl border border-purple-500/30 overflow-hidden ${mobileTab !== 'teamB' ? 'hidden lg:flex' : 'flex'} flex-col`}>
                <div className="bg-purple-600/20 border-b border-purple-500/30 px-4 py-3 hidden lg:block">
                  <h3 className="text-lg font-semibold text-purple-300">Team B</h3>
                </div>
                <div className="flex-1 overflow-auto">
                  <TeamSection
                    team={workingMatch.teamB}
                    teamColor="orange"
                    roleSlots={gameConfig.roleSlots as RoleSlot[]}
                    lobbyName={lobbyName}
                    matchName={workingMatch.name}
                    playerNotes={playerNotes}
                    editingNoteId={editingNoteId}
                    onAddNote={onAddNote}
                    onSaveNote={onSaveNote}
                    setEditingNoteId={setEditingNoteId}
                    onReportWin={() => {}}
                    onUnassign={handleUnassignPlayer}
                    gameCharacters={gameCharacters}
                    lobbyIndex={lobbyIndex}
                    matchIndex={matchIndex}
                    matchStatus={matchStatus}
                    onSetPlayedCharacter={onSetPlayedCharacter}
                  />
                </div>
              </div>

              {/* Unassigned Players */}
              <div className={`bg-slate-700/30 backdrop-blur-sm rounded-xl border border-fuchsia-500/30 overflow-hidden ${mobileTab !== 'unassigned' ? 'hidden lg:flex' : 'flex'} flex-col`}>
                <div className="bg-fuchsia-600/20 border-b border-fuchsia-500/30 px-4 py-3 hidden lg:block">
                  <h3 className="text-lg font-semibold text-fuchsia-300">
                    Unassigned Players ({workingUnassigned.length})
                  </h3>
                </div>
                <UnassignedDropZone>
                  <div className="space-y-2">
                    {workingUnassigned.map((player) => (
                      <div key={player.id} id={`unassigned-${player.id}`}>
                        <PlayerCard
                          player={player}
                          teamColor="purple"
                          slotId={`unassigned-${player.id}`}
                          playerNotes={playerNotes}
                          editingNoteId={editingNoteId}
                          onAddNote={onAddNote}
                          onSaveNote={onSaveNote}
                          setEditingNoteId={setEditingNoteId}
                        />
                      </div>
                    ))}
                    {workingUnassigned.length === 0 && (
                      <div className="text-center py-8 text-slate-400">
                        <p className="text-sm">Drop players here to unassign</p>
                      </div>
                    )}
                  </div>
                </UnassignedDropZone>
              </div>
            </div>
          </div>

          <DragOverlay>
            {activePlayer ? (
              <PlayerCard player={activePlayer} isDragging teamColor="purple" />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
