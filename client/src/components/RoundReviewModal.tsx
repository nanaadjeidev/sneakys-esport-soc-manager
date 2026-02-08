import React, { useState, useEffect, useMemo } from 'react';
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
import type {
  Player,
  Lobby,
  GameConfig,
  RoleSlot,
  PlayerNotes,
} from '../types';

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

interface RoundReviewModalProps {
  isOpen: boolean;
  isLoading: boolean;
  error: string | null;
  recommendedLobbies: Lobby[] | null;
  allPlayers: Player[];
  gameConfig: GameConfig;
  currentRound: number;
  onConfirm: (lobbies: Lobby[]) => void;
  onKeepCurrent: () => void;
  onDismiss: () => void;
}

export const RoundReviewModal: React.FC<RoundReviewModalProps> = ({
  isOpen,
  isLoading,
  error,
  recommendedLobbies,
  allPlayers,
  gameConfig,
  currentRound,
  onConfirm,
  onKeepCurrent,
  onDismiss,
}) => {
  const [workingLobbies, setWorkingLobbies] = useState<Lobby[]>([]);
  const [activePlayer, setActivePlayer] = useState<Player | null>(null);
  // Mobile: tabs per lobby + unassigned
  const [mobileTab, setMobileTab] = useState<string>('lobby-0');

  // Initialise working lobbies when recommendations arrive
  useEffect(() => {
    if (recommendedLobbies) {
      setWorkingLobbies(recommendedLobbies.map(l => JSON.parse(JSON.stringify(l))));
      setMobileTab('lobby-0');
    }
  }, [recommendedLobbies]);

  // Derive unassigned players — anyone not in a slot
  const assignedPlayerIds = useMemo(() => {
    const ids = new Set<number>();
    for (const lobby of workingLobbies) {
      for (const match of lobby.matches) {
        for (const slot of [...match.teamA.slots, ...match.teamB.slots]) {
          if (slot.player) ids.add(slot.player.id);
        }
      }
    }
    return ids;
  }, [workingLobbies]);

  const unassignedPlayers = useMemo(
    () => allPlayers.filter(p => !assignedPlayerIds.has(p.id)),
    [allPlayers, assignedPlayerIds]
  );

  // Rating colour helper
  const getRatingColor = (rating: number | null | undefined): string => {
    if (rating == null || typeof rating !== 'number') return 'text-slate-400';
    if (rating >= 9) return 'text-green-400';
    if (rating >= 7.5) return 'text-lime-400';
    if (rating >= 6) return 'text-yellow-400';
    if (rating >= 4) return 'text-orange-400';
    return 'text-red-400';
  };

  // --- dnd-kit setup ---
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor)
  );

  const announcements: Announcements = {
    onDragStart({ active }) {
      const player = active.data.current?.player as Player | undefined;
      return player ? `Picked up ${player.name}.` : '';
    },
    onDragOver({ active, over }) {
      const player = active.data.current?.player as Player | undefined;
      if (!player) return '';
      if (!over) return `${player.name} is not over a droppable area.`;
      return `${player.name} is over a slot.`;
    },
    onDragEnd({ active, over }) {
      const player = active.data.current?.player as Player | undefined;
      if (!player) return '';
      if (!over) return `${player.name} was not moved.`;
      return `${player.name} was placed.`;
    },
    onDragCancel({ active }) {
      const player = active.data.current?.player as Player | undefined;
      return player ? `Dragging ${player.name} was cancelled.` : '';
    },
  };

  const handleDragStart = (event: DragStartEvent) => {
    const player = event.active.data.current?.player as Player | null;
    setActivePlayer(player);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActivePlayer(null);
    if (!over) return;

    const draggedPlayer = active.data.current?.player as Player | null;
    const sourceSlotId = active.data.current?.sourceSlot as string | undefined;
    const targetSlotId = over.data.current?.slotId as string | undefined;
    const sourceIsUnassigned = sourceSlotId?.startsWith('unassigned-');

    if (!draggedPlayer) return;
    if (sourceSlotId === targetSlotId) return;

    let updated = workingLobbies.map(l => JSON.parse(JSON.stringify(l))) as Lobby[];

    // Remove from source
    if (sourceIsUnassigned) {
      // Nothing to remove from lobbies — unassigned is derived
    } else if (sourceSlotId) {
      updated = clearPlayerFromSlot(updated, sourceSlotId);
    }

    // Add to target
    if (targetSlotId) {
      const targetIsUnassigned = targetSlotId === 'unassigned-drop-zone' || targetSlotId.startsWith('unassigned-');
      if (targetIsUnassigned) {
        // Player is going back to unassigned — just remove from source (already done)
        setWorkingLobbies(updated);
        return;
      }

      // Check for displaced player in target slot
      const displacedPlayer = findPlayerInSlot(updated, targetSlotId);

      if (displacedPlayer && sourceSlotId && !sourceIsUnassigned) {
        // Swap: put displaced into source slot
        updated = setPlayerInSlot(updated, targetSlotId, draggedPlayer);
        updated = setPlayerInSlot(updated, sourceSlotId, displacedPlayer);
      } else {
        if (displacedPlayer && sourceIsUnassigned) {
          // Displaced goes to unassigned (will be derived)
        }
        updated = setPlayerInSlot(updated, targetSlotId, draggedPlayer);
      }
    }

    setWorkingLobbies(updated);
  };

  // Unassign player from their team slot via X button
  const handleUnassignPlayer = (player: Player) => {
    setWorkingLobbies(prev => {
      const updated = JSON.parse(JSON.stringify(prev)) as Lobby[];
      for (const lobby of updated) {
        for (const match of lobby.matches) {
          for (const slot of [...match.teamA.slots, ...match.teamB.slots]) {
            if (slot.player?.id === player.id) {
              slot.player = null;
            }
          }
        }
      }
      return updated;
    });
  };

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md"
      onClick={onDismiss}
    >
      <div
        className="bg-gradient-to-br from-slate-800 to-slate-900 shadow-2xl shadow-purple-900/20 w-full h-full sm:w-[95vw] sm:h-[90vh] rounded-none sm:rounded-2xl flex flex-col border border-purple-500/30 backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-purple-500/20 bg-slate-800/50 flex-shrink-0">
          <h2 className="text-lg sm:text-xl font-bold text-white">
            Round {currentRound} — Team Recommendations
          </h2>
          <div className="flex items-center gap-2">
            {!isLoading && !error && recommendedLobbies && (
              <>
                <button
                  onClick={() => onConfirm(workingLobbies)}
                  className="px-3 py-1.5 sm:px-4 sm:py-2 bg-green-600/80 hover:bg-green-500/80 rounded-lg text-sm font-semibold text-white transition-colors"
                >
                  <span className="hidden sm:inline">Apply Recommendations</span>
                  <span className="sm:hidden">Apply</span>
                </button>
                <button
                  onClick={onKeepCurrent}
                  className="px-3 py-1.5 sm:px-4 sm:py-2 bg-amber-600/80 hover:bg-amber-500/80 rounded-lg text-sm font-semibold text-white transition-colors"
                >
                  <span className="hidden sm:inline">Keep Current Teams</span>
                  <span className="sm:hidden">Keep</span>
                </button>
              </>
            )}
            <button
              onClick={onDismiss}
              className="px-3 py-1.5 sm:px-4 sm:py-2 bg-slate-600/80 hover:bg-slate-500/80 rounded-lg text-sm font-semibold text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-4">
              <div className="w-12 h-12 border-4 border-purple-400 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-slate-300 text-lg">Calculating recommendations...</p>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && !isLoading && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-4 max-w-md">
              <div className="text-red-400 text-5xl">!</div>
              <p className="text-red-300 text-lg">{error}</p>
              <button
                onClick={onDismiss}
                className="px-4 py-2 bg-slate-600/80 hover:bg-slate-500/80 rounded-lg text-sm font-semibold text-white transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* Main Content */}
        {!isLoading && !error && recommendedLobbies && (
          <>
            {/* Mobile Tab Bar */}
            <div className="lg:hidden flex border-b border-purple-500/20 bg-slate-800/50 overflow-x-auto">
              {workingLobbies.map((lobby, idx) => (
                <button
                  key={lobby.id}
                  onClick={() => setMobileTab(`lobby-${idx}`)}
                  className={`flex-1 min-w-0 px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    mobileTab === `lobby-${idx}`
                      ? 'text-cyan-300 border-b-2 border-cyan-400 bg-cyan-600/10'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lobby.name}
                </button>
              ))}
              <button
                onClick={() => setMobileTab('unassigned')}
                className={`flex-1 min-w-0 px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  mobileTab === 'unassigned'
                    ? 'text-fuchsia-300 border-b-2 border-fuchsia-400 bg-fuchsia-600/10'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Unassigned ({unassignedPlayers.length})
              </button>
            </div>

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
              <div className="flex-1 overflow-auto p-4 sm:p-6">
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 h-full">
                  {/* Lobbies */}
                  <div className="space-y-6">
                    {workingLobbies.map((lobby, lobbyIdx) => (
                      <div
                        key={lobby.id}
                        className={`${mobileTab !== `lobby-${lobbyIdx}` ? 'hidden lg:block' : 'block'}`}
                      >
                        <h3 className="text-lg font-bold text-white mb-3 hidden lg:block">{lobby.name}</h3>
                        {lobby.matches.map((match) => (
                          <div key={match.id} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Team A */}
                            <div className="bg-slate-700/30 backdrop-blur-sm rounded-xl border border-cyan-500/30 overflow-hidden flex flex-col">
                              <div className="bg-cyan-600/20 border-b border-cyan-500/30 px-4 py-2">
                                <h4 className="text-sm font-semibold text-cyan-300">Team A</h4>
                              </div>
                              <div className="flex-1 overflow-auto">
                                <TeamSection
                                  team={match.teamA}
                                  teamColor="blue"
                                  roleSlots={gameConfig.roleSlots as RoleSlot[]}
                                  lobbyName={lobby.name}
                                  matchName={match.name}
                                  playerNotes={{}}
                                  editingNoteId={null}
                                  onAddNote={() => {}}
                                  onSaveNote={() => {}}
                                  setEditingNoteId={() => {}}
                                  onReportWin={() => {}}
                                  onUnassign={handleUnassignPlayer}
                                />
                              </div>
                            </div>

                            {/* Team B */}
                            <div className="bg-slate-700/30 backdrop-blur-sm rounded-xl border border-purple-500/30 overflow-hidden flex flex-col">
                              <div className="bg-purple-600/20 border-b border-purple-500/30 px-4 py-2">
                                <h4 className="text-sm font-semibold text-purple-300">Team B</h4>
                              </div>
                              <div className="flex-1 overflow-auto">
                                <TeamSection
                                  team={match.teamB}
                                  teamColor="orange"
                                  roleSlots={gameConfig.roleSlots as RoleSlot[]}
                                  lobbyName={lobby.name}
                                  matchName={match.name}
                                  playerNotes={{}}
                                  editingNoteId={null}
                                  onAddNote={() => {}}
                                  onSaveNote={() => {}}
                                  setEditingNoteId={() => {}}
                                  onReportWin={() => {}}
                                  onUnassign={handleUnassignPlayer}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>

                  {/* Unassigned Players (desktop: sidebar, mobile: tab) */}
                  <div className={`bg-slate-700/30 backdrop-blur-sm rounded-xl border border-fuchsia-500/30 overflow-hidden ${mobileTab !== 'unassigned' ? 'hidden lg:flex' : 'flex'} flex-col`}>
                    <div className="bg-fuchsia-600/20 border-b border-fuchsia-500/30 px-4 py-3 hidden lg:block">
                      <h3 className="text-lg font-semibold text-fuchsia-300">
                        Unassigned ({unassignedPlayers.length})
                      </h3>
                    </div>
                    <UnassignedDropZone>
                      <div className="space-y-2">
                        {unassignedPlayers.map((player) => (
                          <div key={player.id}>
                            <PlayerCard
                              player={player}
                              teamColor="fuchsia"
                              slotId={`unassigned-${player.id}`}
                              playerNotes={{}}
                              editingNoteId={null}
                              onAddNote={() => {}}
                              onSaveNote={() => {}}
                              setEditingNoteId={() => {}}
                            />
                          </div>
                        ))}
                        {unassignedPlayers.length === 0 && (
                          <div className="text-center py-8 text-slate-400">
                            <p className="text-sm">All players are assigned</p>
                          </div>
                        )}
                      </div>
                    </UnassignedDropZone>
                  </div>
                </div>
              </div>

              <DragOverlay>
                {activePlayer ? (
                  <PlayerCard player={activePlayer} isDragging teamColor="fuchsia" />
                ) : null}
              </DragOverlay>
            </DndContext>
          </>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

// --- Helper functions for lobby-level slot manipulation ---

function findPlayerInSlot(lobbies: Lobby[], slotId: string): Player | null {
  for (const lobby of lobbies) {
    for (const match of lobby.matches) {
      for (const slot of [...match.teamA.slots, ...match.teamB.slots]) {
        if (slot.slotId === slotId && slot.player) return slot.player;
      }
    }
  }
  return null;
}

function clearPlayerFromSlot(lobbies: Lobby[], slotId: string): Lobby[] {
  for (const lobby of lobbies) {
    for (const match of lobby.matches) {
      for (const slot of [...match.teamA.slots, ...match.teamB.slots]) {
        if (slot.slotId === slotId) {
          slot.player = null;
          return lobbies;
        }
      }
    }
  }
  return lobbies;
}

function setPlayerInSlot(lobbies: Lobby[], slotId: string, player: Player): Lobby[] {
  for (const lobby of lobbies) {
    for (const match of lobby.matches) {
      for (const slot of [...match.teamA.slots, ...match.teamB.slots]) {
        if (slot.slotId === slotId) {
          slot.player = player;
          return lobbies;
        }
      }
    }
  }
  return lobbies;
}
