import React, { useState, useEffect } from 'react';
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
  type Announcements
} from '@dnd-kit/core';
import { TeamSection } from './TeamSection';
import { PlayerCard } from './PlayerCard';
import type { Match, Player, GameConfig, PlayerNotes, RoleSlot } from '../types';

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
  lobbyName
}) => {
  // Local working state - changes don't affect parent until saved
  const [workingMatch, setWorkingMatch] = useState<Match>(match);
  const [workingUnassigned, setWorkingUnassigned] = useState<Player[]>(unassignedPlayers);
  const [activePlayer, setActivePlayer] = useState<Player | null>(null);

  // Update working state when props change
  useEffect(() => {
    setWorkingMatch(match);
    setWorkingUnassigned(unassignedPlayers);
  }, [match, unassignedPlayers, isOpen]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={handleCancel}
    >
      <div
        className="bg-slate-900 rounded-xl shadow-2xl w-[95vw] h-[90vh] flex flex-col border border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <div>
            <h2 className="text-2xl font-bold text-white">Manual Team Adjustment</h2>
            <p className="text-sm text-slate-400 mt-1">
              {lobbyName} - {workingMatch.name}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleCancel}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors font-medium"
            >
              Save Changes
            </button>
          </div>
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
          <div className="flex-1 overflow-auto p-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
              {/* Team A */}
              <div className="bg-slate-800/50 rounded-lg border border-slate-700 overflow-hidden flex flex-col">
                <div className="bg-blue-600/20 border-b border-blue-500/30 px-4 py-3">
                  <h3 className="text-lg font-semibold text-blue-300">Team A</h3>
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
                  />
                </div>
              </div>

              {/* Team B */}
              <div className="bg-slate-800/50 rounded-lg border border-slate-700 overflow-hidden flex flex-col">
                <div className="bg-orange-600/20 border-b border-orange-500/30 px-4 py-3">
                  <h3 className="text-lg font-semibold text-orange-300">Team B</h3>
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
                  />
                </div>
              </div>

              {/* Unassigned Players */}
              <div className="bg-slate-800/50 rounded-lg border border-slate-700 overflow-hidden flex flex-col">
                <div className="bg-purple-600/20 border-b border-purple-500/30 px-4 py-3">
                  <h3 className="text-lg font-semibold text-purple-300">
                    Unassigned Players ({workingUnassigned.length})
                  </h3>
                </div>
                <div className="flex-1 overflow-auto p-4">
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
                        <p className="text-sm">All players assigned</p>
                      </div>
                    )}
                  </div>
                </div>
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
