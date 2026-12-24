// Utility functions for match management

import type {
  PlayerSlot,
  Team,
  Player
} from '../types';

/**
 * Get player's comfort rating for a specific role
 * @param player - The player
 * @param role - The role to check
 * @returns Comfort rating (1-10) or default value
 */
export function getPlayerComfortForRole(player: Player, role: string): number {
  // Direct match
  if (player.roleComfort?.[role] !== undefined) {
    return player.roleComfort[role];
  }

  // Case-insensitive match
  const roleKey = Object.keys(player.roleComfort || {}).find(
    key => key.toLowerCase() === role.toLowerCase()
  );
  if (roleKey && player.roleComfort?.[roleKey] !== undefined) {
    return player.roleComfort[roleKey];
  }

  // Check for role aliases (DPS -> Damage, etc.)
  const aliasMap: { [key: string]: string[] } = {
    'Damage': ['DPS', 'Damage Dealer'],
    'DPS': ['Damage', 'Damage Dealer'],
    'Support': ['Healer', 'Sup'],
    'Tank': ['Frontline']
  };

  for (const [primaryRole, aliases] of Object.entries(aliasMap)) {
    if (role === primaryRole || aliases.includes(role)) {
      for (const checkRole of [primaryRole, ...aliases]) {
        if (player.roleComfort?.[checkRole] !== undefined) {
          return player.roleComfort[checkRole];
        }
      }
    }
  }

  // Fall back to old comfort system if available
  if (player.comfort !== undefined) {
    return player.comfort * 2; // Convert 1-5 to 1-10
  }

  // Default to mid-range
  return 5;
}

/**
 * Check if a player can be assigned to a specific slot
 * @param player - The player to assign
 * @param slot - The target slot
 * @returns True if assignment is valid
 */
export function canAssignPlayerToSlot(player: Player | null, slot: PlayerSlot): boolean {
  if (!player) {
    return false; // Can't assign null player
  }

  // Normalise role names for comparison
  const normalizedPlayerRoles = player.roles.map(r => r.toLowerCase().trim());
  const normalizedSlotRole = slot.role.toLowerCase().trim();

  // Check for exact match
  if (normalizedPlayerRoles.includes(normalizedSlotRole)) {
    return true;
  }

  // Check for role aliases
  const roleAliases: { [key: string]: string[] } = {
    'damage': ['dps', 'damage dealer', 'dd'],
    'dps': ['damage', 'damage dealer', 'dd'],
    'support': ['healer', 'heal', 'sup'],
    'tank': ['frontline', 'main tank', 'off tank']
  };

  for (const playerRole of normalizedPlayerRoles) {
    const aliases = roleAliases[playerRole] || [];
    if (aliases.includes(normalizedSlotRole)) {
      return true;
    }
  }

  for (const slotAlias of roleAliases[normalizedSlotRole] || []) {
    if (normalizedPlayerRoles.includes(slotAlias)) {
      return true;
    }
  }

  return false;
}

/**
 * Get all players from a team's slots
 * @param team - The team
 * @returns Array of players (excluding nulls)
 */
export function getPlayersFromTeam(team: Team): Player[] {
  return team.slots
    .map(slot => slot.player)
    .filter((player): player is Player => player !== null);
}

/**
 * Check if a slot is empty
 * @param slot - The slot to check
 * @returns True if slot has no player
 */
export function isSlotEmpty(slot: PlayerSlot): boolean {
  return slot.player === null;
}

/**
 * Get the count of filled slots for a specific role in a team
 * @param team - The team
 * @param role - The role to count
 * @returns Number of filled slots for that role
 */
export function getFilledSlotCountForRole(team: Team, role: string): number {
  return team.slots.filter(slot =>
    slot.role === role && slot.player !== null
  ).length;
}

/**
 * Get the total count of slots for a specific role in a team
 * @param team - The team
 * @param role - The role
 * @returns Total number of slots for that role
 */
export function getTotalSlotCountForRole(team: Team, role: string): number {
  return team.slots.filter(slot => slot.role === role).length;
}

/**
 * Check if all slots for a role are filled
 * @param team - The team
 * @param role - The role to check
 * @returns True if all slots for this role are filled
 */
export function isRoleFull(team: Team, role: string): boolean {
  const total = getTotalSlotCountForRole(team, role);
  const filled = getFilledSlotCountForRole(team, role);
  return total > 0 && filled === total;
}

/**
 * Find an empty slot for a specific role in a team
 * @param team - The team
 * @param role - The role
 * @returns The first empty slot for that role, or null if none available
 */
export function findEmptySlotForRole(team: Team, role: string): PlayerSlot | null {
  return team.slots.find(slot =>
    slot.role === role && slot.player === null
  ) || null;
}
