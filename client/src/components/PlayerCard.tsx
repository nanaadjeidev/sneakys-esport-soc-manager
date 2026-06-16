import React from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import type { Player, PlayerRatingDelta, PlayedCharacter } from '../types';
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
  onOpenActions?: (player: Player, anchorRect?: DOMRect) => void;
  onUnassign?: (player: Player) => void;
  onClick?: (player: Player) => void;
  isDragging?: boolean;
  showRoleComfort?: boolean;
  showMains?: boolean;
  currentGame?: string;
  ratingDelta?: PlayerRatingDelta;
  isInVoice?: boolean;
  playedCharacter?: PlayedCharacter | null;
  gameCharacters?: Array<{ id: number; name: string; icon: string; icon_main: string; type: string }>;
  matchStatus?: 'pending' | 'in_progress' | 'completed';
  onSelectCharacter?: (character: PlayedCharacter | null) => void;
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
  onOpenActions,
  onUnassign,
  onClick,
  isDragging = false,
  showRoleComfort = true,
  showMains = true,
  currentGame = 'splatoon',
  ratingDelta,
  isInVoice = false,
  playedCharacter,
  gameCharacters = [],
  matchStatus: cardMatchStatus,
  onSelectCharacter
}) => {
  const [showCharacterPicker, setShowCharacterPicker] = React.useState(false);
  const [characterSearch, setCharacterSearch] = React.useState('');
  const pickerRef = React.useRef<HTMLDivElement>(null);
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
    disabled: !player || !!player.notPresent, // Don't allow dragging empty slots or not-present players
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

  // Get comfort colour based on 1-10 scale
  const getComfortColor = (level: number): string => {
    if (level <= 3) return 'bg-red-500';
    if (level <= 5) return 'bg-orange-500';
    if (level <= 7) return 'bg-yellow-500';
    if (level <= 9) return 'bg-lime-500';
    return 'bg-green-500';
  };

  // Get rating colour (1-100 scale)
  const getRatingColor = (rating: number | null | undefined): string => {
    if (rating == null || typeof rating !== 'number') return 'text-slate-400';
    if (rating >= 90) return 'text-green-400';
    if (rating >= 75) return 'text-lime-400';
    if (rating >= 60) return 'text-yellow-400';
    if (rating >= 40) return 'text-orange-400';
    return 'text-red-400';
  };

  // Get confidence dot colour based on average sigma
  const getConfidenceColor = (): string | null => {
    if (!player.roleRatings || Object.keys(player.roleRatings).length === 0) return null;
    const sigmas = Object.values(player.roleRatings).map(rr => rr.sigma);
    const avgSigma = sigmas.reduce((a, b) => a + b, 0) / sigmas.length;
    if (avgSigma < 8) return 'bg-green-400';
    if (avgSigma < 12) return 'bg-yellow-400';
    if (avgSigma < 15) return 'bg-orange-400';
    return 'bg-red-400';
  };

  // Get average sigma across all role ratings
  const getAverageSigma = (): number | null => {
    if (!player.roleRatings || Object.keys(player.roleRatings).length === 0) return null;
    const sigmas = Object.values(player.roleRatings).map(rr => rr.sigma);
    return sigmas.reduce((a, b) => a + b, 0) / sigmas.length;
  };

  // Total games played (sum of matchesInRole across all roles)
  const totalGamesPlayed: number = player.roleRatings
    ? Object.values(player.roleRatings).reduce((sum, rr) => sum + (rr.matchesInRole || 0), 0)
    : 0;

  // Get sigma text colour based on value
  const getSigmaColor = (sigma: number): string => {
    if (sigma < 8) return 'text-green-400';
    if (sigma < 12) return 'text-yellow-400';
    if (sigma < 15) return 'text-orange-400';
    return 'text-red-400';
  };

  // Build detailed rating tooltip
  const buildRatingTooltip = (): string => {
    if (!player.roleRatings || Object.keys(player.roleRatings).length === 0) {
      return 'Trial Rating (1-100)';
    }
    const lines = ['Trial Rating (precision-weighted average)'];
    for (const [role, rr] of Object.entries(player.roleRatings)) {
      const conf = Math.max(0, Math.round((1 - rr.sigma / 16.667) * 100));
      lines.push(`  ${role}: ${Math.round(rr.mu)} (${conf}% confidence, ${rr.matchesInRole} games)`);
    }
    return lines.join('\n');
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

  // Get team-specific colours with purple/cyan theme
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
        player.notPresent ? 'opacity-50 border-red-500/30 grayscale-[30%]' :
        isDraggingThis ? 'opacity-50 border-purple-400 shadow-lg shadow-purple-500/20' : isOver ? 'border-purple-500 bg-purple-500/10' : `border-purple-400/30 ${borderColor}`
      }`}
      onContextMenu={handleContextMenuClick}
      aria-label={`${player.name}, ${player.rank}, ${roleSlot || 'unassigned'}${roleSlot ? `, comfort level ${displayComfort} out of 10` : ''}. ${player.trialRating != null && typeof player.trialRating === 'number' ? `Trial rating ${Math.round(player.trialRating)}` : 'No trial rating'}. Press space or enter to pick up and move.`}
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
            {player.notPresent && (
              <span className="text-[9px] font-semibold px-1.5 py-px rounded bg-red-500/20 text-red-400 border border-red-500/30 flex-shrink-0">
                Not Present
              </span>
            )}
            {player.discordId && (
              <span title={isInVoice ? 'In Discord voice channel' : 'Not in voice channel'} className="relative flex-shrink-0">
                <svg className={`w-3.5 h-3.5 ${isInVoice ? 'text-green-400' : 'text-slate-500'}`} fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 1a9 9 0 00-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2a7 7 0 0114 0v2h-4v8h3c1.66 0 3-1.34 3-3v-7a9 9 0 00-9-9z"/>
                </svg>
                {!isInVoice && (
                  <svg className="w-3.5 h-3.5 text-red-400/80 absolute inset-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" d="M4 20L20 4" />
                  </svg>
                )}
              </span>
            )}
            {onClick && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onClick(player);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="p-1 rounded-md bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/30 hover:text-cyan-300 transition-colors flex-shrink-0 border border-cyan-500/20"
                title="View player details"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
            )}
            {onOpenActions && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onOpenActions(player, e.currentTarget.getBoundingClientRect());
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="p-1 rounded-md bg-slate-700/70 text-slate-300 hover:bg-slate-600/80 hover:text-white transition-colors flex-shrink-0 border border-slate-500/30"
                title="Player actions"
                aria-label={`Open actions for ${player.name}`}
              >
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 7a1.75 1.75 0 110-3.5A1.75 1.75 0 0112 7zm0 7a1.75 1.75 0 110-3.5A1.75 1.75 0 0112 14zm0 7a1.75 1.75 0 110-3.5A1.75 1.75 0 0112 21z" />
                </svg>
              </button>
            )}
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

      {/* Played Character */}
      {gameCharacters.length > 0 && onSelectCharacter && (cardMatchStatus === 'in_progress' || cardMatchStatus === 'completed') && (
        <div className="flex items-center gap-1.5 mb-1.5 relative">
          {playedCharacter ? (
            <div className="flex items-center gap-1.5">
              <img
                src={playedCharacter.icon}
                alt={playedCharacter.name}
                className="w-6 h-6 rounded border border-amber-500/40 bg-slate-900/50"
                title={playedCharacter.name}
              />
              <span className="text-[10px] text-amber-300/80">{playedCharacter.name}</span>
              {cardMatchStatus === 'in_progress' && (
                <button
                  onClick={(e) => { e.stopPropagation(); e.preventDefault(); setShowCharacterPicker(!showCharacterPicker); }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
                  title="Change character"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
              )}
            </div>
          ) : cardMatchStatus === 'in_progress' ? (
            <button
              onClick={(e) => { e.stopPropagation(); e.preventDefault(); setShowCharacterPicker(!showCharacterPicker); }}
              onPointerDown={(e) => e.stopPropagation()}
              className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-amber-400 transition-colors"
              title="Select played character"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Character
            </button>
          ) : null}

          {/* Character Picker Dropdown */}
          {showCharacterPicker && (
            <div
              ref={pickerRef}
              className="absolute top-full left-0 mt-1 z-30 bg-slate-800 border border-slate-600 rounded-lg shadow-xl p-2 w-56 max-h-48 overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <input
                type="text"
                value={characterSearch}
                onChange={(e) => setCharacterSearch(e.target.value)}
                placeholder="Search..."
                className="w-full bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500/50 mb-1.5"
                autoFocus
              />
              {playedCharacter && (
                <button
                  onClick={() => { onSelectCharacter(null); setShowCharacterPicker(false); setCharacterSearch(''); }}
                  className="w-full text-left px-2 py-1 text-xs text-red-400 hover:bg-red-500/20 rounded transition-colors mb-1"
                >
                  Clear selection
                </button>
              )}
              <div className="grid grid-cols-4 gap-1">
                {gameCharacters
                  .filter(c => c.name.toLowerCase().includes(characterSearch.toLowerCase()))
                  .map(c => (
                    <button
                      key={c.id}
                      onClick={() => {
                        onSelectCharacter({ id: c.id, name: c.name, icon: c.icon });
                        setShowCharacterPicker(false);
                        setCharacterSearch('');
                      }}
                      className={`flex flex-col items-center p-1 rounded hover:bg-slate-700 transition-colors ${
                        playedCharacter?.id === c.id ? 'bg-amber-500/20 ring-1 ring-amber-500/50' : ''
                      }`}
                      title={c.name}
                    >
                      <img src={c.icon} alt={c.name} className="w-7 h-7 rounded object-contain" />
                      <span className="text-[8px] text-slate-400 truncate w-full text-center mt-0.5">{c.name}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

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

      {/* Trial Stats Section - show when TrueSkill data or initial rating exists */}
      {(player.trialRating != null || (player.roleRatings && Object.keys(player.roleRatings).length > 0) || player.initialRating != null) && (
        <div
          className="mt-1.5 px-2 py-1.5 rounded bg-slate-800/60 border border-slate-600/30 cursor-help"
          title={buildRatingTooltip()}
        >
          {/* Initial rating (pre-trial seed, always 1-10).
              When no TrueSkill data yet, also shows games played count here. */}
          {player.initialRating != null && (
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] text-slate-500">Pre-trial:</span>
              <span className="text-xs font-bold text-slate-300">
                {player.initialRating.toFixed(1)}<span className="text-[10px] text-slate-500">/10</span>
              </span>
              {player.trialRating == null && (
                <span className="text-[10px] text-slate-500 ml-auto" title={`${totalGamesPlayed} game${totalGamesPlayed !== 1 ? 's' : ''} played`}>
                  {totalGamesPlayed}g
                </span>
              )}
            </div>
          )}
          {/* Overall TrueSkill rating row */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-sm font-bold ${getRatingColor(player.trialRating)}`}>
              {player.trialRating != null && typeof player.trialRating === 'number' ? Math.round(player.trialRating) : 'N/A'}
            </span>
            {ratingDelta && ratingDelta.muDelta !== 0 && (
              <span className={`text-[10px] font-bold ${ratingDelta.muDelta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                {ratingDelta.muDelta > 0 ? '+' : ''}{ratingDelta.muDelta}
              </span>
            )}
            {getAverageSigma() !== null && (
              <span className={`text-[10px] ${getSigmaColor(getAverageSigma()!)}`}>
                ±{getAverageSigma()!.toFixed(1)}
              </span>
            )}
            {ratingDelta && ratingDelta.sigmaDelta !== 0 && (
              <span className={`text-[10px] font-bold ${ratingDelta.sigmaDelta < 0 ? 'text-green-400' : 'text-red-400'}`}>
                ({ratingDelta.sigmaDelta > 0 ? '+' : ''}{ratingDelta.sigmaDelta.toFixed(1)})
              </span>
            )}
            {getConfidenceColor() && (
              <div className={`w-1.5 h-1.5 rounded-full ${getConfidenceColor()}`} title="Confidence indicator" />
            )}
            <span className="text-[10px] text-slate-500 ml-auto" title={`${totalGamesPlayed} game${totalGamesPlayed !== 1 ? 's' : ''} played`}>
              {totalGamesPlayed}g
            </span>
          </div>
          {/* Per-role breakdown */}
          {player.roleRatings && Object.keys(player.roleRatings).length > 0 && (
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              {Object.entries(player.roleRatings).map(([role, rr]) => (
                <span
                  key={role}
                  className="text-[10px] text-slate-400"
                  title={`${role}: ${Math.round(rr.mu)} (\u00b1${rr.sigma.toFixed(1)}, ${rr.matchesInRole} game${rr.matchesInRole !== 1 ? 's' : ''})`}
                >
                  <span className="text-slate-500">{role}</span>{' '}
                  <span className={getRatingColor(rr.mu)}>{Math.round(rr.mu)}</span>
                  <span className="text-slate-600">({rr.matchesInRole})</span>
                </span>
              ))}
            </div>
          )}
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
