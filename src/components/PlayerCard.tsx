import React from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import type { Player } from '../types';
import { getPlayerComfortForRole } from '../utils/matchUtils';

interface PlayerCardProps {
  player: Player | null;
  teamColor?: 'blue' | 'orange' | 'purple';
  roleSlot?: string;
  slotId?: string;
  playerNotes?: { [playerId: number]: string };
  editingNoteId?: number | null;
  onAddNote?: (playerId: number) => void;
  onSaveNote?: (playerId: number, note: string) => void;
  setEditingNoteId?: (id: number | null) => void;
  onContextMenu?: (e: React.MouseEvent, player: Player) => void;
  isDragging?: boolean;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  teamColor = 'blue',
  roleSlot,
  slotId,
  playerNotes = {},
  editingNoteId = null,
  onAddNote,
  onSaveNote,
  setEditingNoteId,
  onContextMenu,
  isDragging = false
}) => {
  // Set up draggable (only for filled slots)
  const draggableId = player ? `player-${player.id}` : `empty-${slotId || 'unknown'}`;
  const { attributes, listeners, setNodeRef: setDragRef, transform, isDragging: isDraggingThis } = useDraggable({
    id: draggableId,
    data: {
      type: 'player',
      player,
      sourceSlot: slotId,
      roleSlot
    },
    disabled: !player, // Don't allow dragging empty slots
  });

  // Set up droppable (all slots can receive drops)
  const droppableId = slotId || `drop-${player?.id || 'unknown'}`;
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: droppableId,
    data: {
      type: 'slot',
      roleSlot,
      slotId,
      currentPlayer: player
    }
  });

  // Combine refs
  const setRefs = (element: HTMLDivElement | null) => {
    setDragRef(element);
    setDropRef(element);
  };

  // Apply transform for dragging
  const style = transform ? {
    transform: CSS.Transform.toString(transform),
  } : undefined;

  // Handle empty slot
  if (!player) {
    return (
      <div
        ref={setDropRef}
        className={`bg-slate-800/50 rounded-lg p-2 sm:p-2.5 border border-dashed transition-colors min-h-[100px] flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 focus:ring-offset-slate-900 ${
          isOver ? 'border-green-500 bg-green-500/10' : 'border-slate-600 hover:border-slate-500'
        }`}
        role="button"
        aria-label={`Empty ${roleSlot || ''} slot. Drop a player here to assign.`}
        tabIndex={0}
      >
        <div className="text-center">
          <p className="text-xs text-slate-500">Empty Slot</p>
          {roleSlot && (
            <p className="text-xs text-slate-400 mt-1">{roleSlot}</p>
          )}
        </div>
      </div>
    );
  }

  // Calculate comfort for the assigned role (1-10 scale)
  const displayComfort = roleSlot
    ? getPlayerComfortForRole(player, roleSlot)
    : (player.comfort ? player.comfort * 2 : 5);

  // Get comfort color based on 1-10 scale
  const getComfortColor = (level: number): string => {
    if (level <= 3) return 'bg-red-500';
    if (level <= 5) return 'bg-orange-500';
    if (level <= 7) return 'bg-yellow-500';
    if (level <= 9) return 'bg-lime-500';
    return 'bg-green-500';
  };

  // Get rating color
  const getRatingColor = (rating: number | null): string => {
    if (rating === null) return 'text-slate-400';
    if (rating >= 9) return 'text-green-400';
    if (rating >= 7.5) return 'text-lime-400';
    if (rating >= 6) return 'text-yellow-400';
    if (rating >= 4) return 'text-orange-400';
    return 'text-red-400';
  };

  // Get player's best roles based on comfort levels
  const getBestRoles = (): string[] => {
    if (!player.roleComfort || Object.keys(player.roleComfort).length === 0) {
      // Fallback to player.roles if no roleComfort data
      return player.roles;
    }

    // Get all roles with their comfort levels
    const roleEntries = Object.entries(player.roleComfort);

    if (roleEntries.length === 0) {
      return player.roles;
    }

    // Find the maximum comfort level
    const maxComfort = Math.max(...roleEntries.map(([_, comfort]) => comfort));

    // Get all roles that have the maximum comfort level
    const bestRoles = roleEntries
      .filter(([_, comfort]) => comfort === maxComfort)
      .map(([role, _]) => role);

    return bestRoles.length > 0 ? bestRoles : player.roles;
  };

  const displayRoles = getBestRoles();

  // Get team-specific colors
  const borderColor = {
    blue: 'hover:border-blue-500',
    orange: 'hover:border-orange-500',
    purple: 'hover:border-purple-500'
  }[teamColor];

  const roleColor = {
    blue: 'text-blue-300',
    orange: 'text-orange-300',
    purple: 'text-purple-300'
  }[teamColor];

  const noteButtonColor = {
    blue: 'hover:text-blue-400',
    orange: 'hover:text-orange-400',
    purple: 'hover:text-purple-400'
  }[teamColor];

  const noteRingColor = {
    blue: 'focus:ring-blue-500',
    orange: 'focus:ring-orange-500',
    purple: 'focus:ring-purple-500'
  }[teamColor];

  const handleContextMenuClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (onContextMenu && player) {
      onContextMenu(e, player);
    }
  };

  return (
    <div
      ref={setRefs}
      style={style}
      {...attributes}
      {...listeners}
      className={`bg-slate-800/50 rounded-lg p-2 sm:p-2.5 border transition-colors cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-900 ${
        isDraggingThis ? 'opacity-50 border-blue-400' : isOver ? 'border-green-500 bg-green-500/10' : `border-slate-600 ${borderColor}`
      }`}
      onContextMenu={handleContextMenuClick}
      aria-label={`${player.name}, ${player.rank}, ${roleSlot || 'unassigned'}${roleSlot ? `, comfort level ${displayComfort} out of 10` : ''}. ${player.trialRating !== null ? `Trial rating ${player.trialRating.toFixed(1)}` : 'No trial rating'}. Press space or enter to pick up and move.`}
      aria-roledescription="draggable player card"
    >
      {/* Player Info */}
      <div className="flex items-start justify-between mb-1.5 gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <h6 className="font-semibold text-xs sm:text-sm text-white truncate">
              {player.name}
            </h6>
            <span
              className={`text-xs font-bold whitespace-nowrap ${getRatingColor(player.trialRating)} cursor-help`}
              title="Trial Performance Rating (0-10)"
            >
              {player.trialRating !== null ? player.trialRating.toFixed(1) : 'N/A'}
            </span>
          </div>
          <p className={`text-xs ${roleColor}`}>{player.rank}</p>
        </div>

        {/* Comfort Dots (1-10 scale) - Only show when assigned to a role */}
        {roleSlot && (
          <div
            className="flex items-center gap-0.5 flex-shrink-0 cursor-help"
            title={`${roleSlot} Comfort: ${displayComfort}/10`}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) => (
              <div
                key={level}
                className={`w-1 h-1 rounded-full ${
                  level <= displayComfort ? getComfortColor(displayComfort) : 'bg-slate-600'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Roles and Availability */}
      <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
        {displayRoles.map((role, idx) => (
          <span
            key={idx}
            className={`px-1.5 py-0.5 bg-${teamColor}-600/30 text-${teamColor}-300 text-xs rounded border border-${teamColor}-500/30`}
          >
            {role}
          </span>
        ))}
        <span className="px-1.5 py-0.5 bg-purple-600/20 text-purple-300 text-xs rounded border border-purple-500/20">
          {player.availability}
        </span>
      </div>

      {/* Notes Section */}
      {editingNoteId === player.id ? (
        <div className="mt-1.5">
          <textarea
            autoFocus
            defaultValue={playerNotes[player.id] || ''}
            onBlur={(e: React.FocusEvent<HTMLTextAreaElement>) => {
              if (onSaveNote) onSaveNote(player.id, e.target.value);
            }}
            onKeyDown={(e: React.KeyboardEvent<HTMLTextAreaElement>) => {
              if (e.key === 'Enter' && e.ctrlKey) {
                if (onSaveNote) onSaveNote(player.id, (e.target as HTMLTextAreaElement).value);
              } else if (e.key === 'Escape') {
                if (setEditingNoteId) setEditingNoteId(null);
              }
            }}
            className={`w-full bg-slate-700 border border-slate-500 rounded px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 ${noteRingColor}`}
            rows={2}
            placeholder="Add trial notes (Ctrl+Enter to save, Esc to cancel)"
          />
        </div>
      ) : (
        <div className="mt-1.5">
          {playerNotes[player.id] ? (
            <div
              onClick={() => {
                if (onAddNote) onAddNote(player.id);
              }}
              className="text-xs text-slate-300 bg-slate-700/50 rounded px-2 py-1 cursor-pointer hover:bg-slate-700"
            >
              {playerNotes[player.id]}
            </div>
          ) : (
            <button
              onClick={() => {
                if (onAddNote) onAddNote(player.id);
              }}
              className={`text-xs text-slate-500 ${noteButtonColor} transition-colors`}
            >
              + Add trial note
            </button>
          )}
        </div>
      )}
    </div>
  );
};
