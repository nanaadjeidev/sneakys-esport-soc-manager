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
  onUnassign?: (player: Player) => void;
  isDragging?: boolean;
  showRoleComfort?: boolean;
  showMains?: boolean;
  currentGame?: string;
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
  onUnassign,
  isDragging = false,
  showRoleComfort = true,
  showMains = true,
  currentGame = 'splatoon'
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
        className={`bg-slate-700/30 backdrop-blur-sm rounded-xl p-2 sm:p-2.5 border border-dashed transition-colors min-h-[100px] flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-purple-500/50 ${
          isOver ? 'border-purple-500 bg-purple-500/10' : 'border-purple-400/20 hover:border-purple-400/40'
        }`}
        role="button"
        aria-label={`Empty ${roleSlot || ''} slot. Drop a player here to assign.`}
        tabIndex={0}
      >
        <div className="text-center">
          <p className="text-xs text-slate-400">Empty Slot</p>
          {roleSlot && (
            <p className="text-xs text-purple-300/70 mt-1">{roleSlot}</p>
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
  const getRatingColor = (rating: number | null | undefined): string => {
    if (rating == null || typeof rating !== 'number') return 'text-slate-400';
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

  // Get team-specific colors with purple/cyan theme
  const borderColor = {
    blue: 'hover:border-cyan-400',
    orange: 'hover:border-purple-400',
    purple: 'hover:border-fuchsia-400',
    cyan: 'hover:border-cyan-400',
    fuchsia: 'hover:border-fuchsia-400'
  }[teamColor] || 'hover:border-purple-400';

  const roleColor = {
    blue: 'text-cyan-300',
    orange: 'text-purple-300',
    purple: 'text-fuchsia-300',
    cyan: 'text-cyan-300',
    fuchsia: 'text-fuchsia-300'
  }[teamColor] || 'text-purple-300';

  const noteButtonColor = {
    blue: 'hover:text-cyan-400',
    orange: 'hover:text-purple-400',
    purple: 'hover:text-fuchsia-400',
    cyan: 'hover:text-cyan-400',
    fuchsia: 'hover:text-fuchsia-400'
  }[teamColor] || 'hover:text-purple-400';

  const noteRingColor = {
    blue: 'focus:ring-cyan-500',
    orange: 'focus:ring-purple-500',
    purple: 'focus:ring-fuchsia-500',
    cyan: 'focus:ring-cyan-500',
    fuchsia: 'focus:ring-fuchsia-500'
  }[teamColor] || 'focus:ring-purple-500';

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
      className={`relative bg-gradient-to-br from-slate-600/70 to-slate-700/70 backdrop-blur-sm rounded-xl p-2 sm:p-2.5 border transition-all cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-purple-500/50 ${
        isDraggingThis ? 'opacity-50 border-purple-400 shadow-lg shadow-purple-500/20' : isOver ? 'border-purple-500 bg-purple-500/10' : `border-purple-400/30 ${borderColor}`
      }`}
      onContextMenu={handleContextMenuClick}
      aria-label={`${player.name}, ${player.rank}, ${roleSlot || 'unassigned'}${roleSlot ? `, comfort level ${displayComfort} out of 10` : ''}. ${player.trialRating != null && typeof player.trialRating === 'number' ? `Trial rating ${player.trialRating.toFixed(1)}` : 'No trial rating'}. Press space or enter to pick up and move.`}
      aria-roledescription="draggable player card"
    >
      {/* Unassign button */}
      {onUnassign && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onUnassign(player);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-1 right-1 p-1 rounded-lg bg-slate-800/80 text-slate-400 hover:text-red-400 hover:bg-red-500/20 transition-colors z-10"
          title="Remove from slot"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}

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
              {player.trialRating != null && typeof player.trialRating === 'number' ? player.trialRating.toFixed(1) : 'N/A'}
            </span>
          </div>
          {/* In-game Rank with Icon */}
          <div className="flex items-center gap-1">
            {player.gameRank?.icon_url && player.gameRank.icon_url.trim() !== '' && !player.gameRank.icon_url.includes('null') ? (
              <img
                src={player.gameRank.icon_url}
                alt={player.gameRank.display_name}
                className="w-5 h-5 object-contain"
                title={player.gameRank.display_name}
              />
            ) : null}
            <p className={`text-xs ${roleColor}`}>
              {player.gameRank?.display_name || player.rank}
            </p>
          </div>
        </div>

        {/* Comfort Dots (1-10 scale) - Only show when assigned to a role and game has multiple roles, but not for Flex */}
        {roleSlot && showRoleComfort && roleSlot.toLowerCase() !== 'flex' && (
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

      {/* Weapon/Hero/Champion Mains */}
      {showMains && player.mains && player.mains.length > 0 && (
        <div className="flex items-center gap-1 mb-1.5 flex-wrap">
          {player.mains.map((main, idx) => (
            <div
              key={main.id}
              className="relative group"
              title={`${main.name}${idx === 0 ? ' (Main)' : ''}`}
            >
              <img
                src={idx === 0 && main.icon_main ? main.icon_main : main.icon}
                alt={main.name}
                className={`w-6 h-6 rounded border bg-slate-900/50 hover:border-slate-400 transition-colors ${
                  idx === 0 ? 'border-yellow-500/50' : 'border-slate-600'
                }`}
              />
            </div>
          ))}
        </div>
      )}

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
