import { describe, it, expect } from 'vitest';
import {
  getPlayerComfortForRole,
  canAssignPlayerToSlot,
  getPlayersFromTeam,
  isSlotEmpty,
  getFilledSlotCountForRole,
  getTotalSlotCountForRole,
  isRoleFull,
  findEmptySlotForRole,
} from '../../utils/matchUtils';
import type { Player, PlayerSlot, Team } from '../../types';

const makePlayer = (overrides: Partial<Player> = {}): Player => ({
  id: 1,
  name: 'Test Player',
  roles: ['Damage'],
  comfort: 3,
  roleComfort: { Damage: 8, Support: 4 },
  rank: 'Gold',
  characters: [],
  ...overrides,
} as unknown as Player);

const makeSlot = (role: string, player: Player | null = null): PlayerSlot => ({
  slotId: `slot-${role}`,
  role,
  player,
});

const makeTeam = (slots: PlayerSlot[]): Team => ({
  id: 'team-1',
  name: 'Team A',
  slots,
});

describe('getPlayerComfortForRole', () => {
  it('returns direct comfort value', () => {
    const player = makePlayer({ roleComfort: { Damage: 9 } });
    expect(getPlayerComfortForRole(player, 'Damage')).toBe(9);
  });

  it('matches case-insensitively', () => {
    const player = makePlayer({ roleComfort: { Damage: 7 } });
    expect(getPlayerComfortForRole(player, 'damage')).toBe(7);
  });

  it('resolves DPS alias to Damage', () => {
    const player = makePlayer({ roleComfort: { Damage: 6 } });
    expect(getPlayerComfortForRole(player, 'DPS')).toBe(6);
  });

  it('falls back to comfort * 2 when no roleComfort', () => {
    const player = makePlayer({ roleComfort: {}, comfort: 4 });
    expect(getPlayerComfortForRole(player, 'UnknownRole')).toBe(8);
  });

  it('returns 5 as default when nothing matches', () => {
    const player = makePlayer({ roleComfort: {}, comfort: undefined });
    expect(getPlayerComfortForRole(player, 'UnknownRole')).toBe(5);
  });

  // covers the `|| {}` fallback branch when roleComfort is null/undefined
  it('handles null roleComfort via || {} fallback', () => {
    const player = makePlayer({ roleComfort: null as any, comfort: undefined });
    expect(getPlayerComfortForRole(player, 'UnknownRole')).toBe(5);
  });

  // line 22: case-insensitive key found but the aliasMap also has no match - ensures
  // the case-insensitive branch is exercised when roleComfort has a cased key
  it('returns value via case-insensitive roleComfort key', () => {
    const player = makePlayer({ roleComfort: { DAMAGE: 9 } });
    expect(getPlayerComfortForRole(player, 'damage')).toBe(9);
  });

  // line 40: aliasMap loop - primary role key exists in roleComfort
  it('finds comfort via aliasMap primary key match', () => {
    // Player has 'DPS' in roleComfort; we ask for 'Damage Dealer' (an alias of DPS)
    const player = makePlayer({ roleComfort: { DPS: 7 } });
    expect(getPlayerComfortForRole(player, 'Damage Dealer')).toBe(7);
  });
});

describe('canAssignPlayerToSlot', () => {
  it('returns false for null player', () => {
    expect(canAssignPlayerToSlot(null, makeSlot('Damage'))).toBe(false);
  });

  it('returns true when player has matching role', () => {
    const player = makePlayer({ roles: ['Support'] });
    expect(canAssignPlayerToSlot(player, makeSlot('Support'))).toBe(true);
  });

  it('returns false when no role match', () => {
    const player = makePlayer({ roles: ['Tank'] });
    expect(canAssignPlayerToSlot(player, makeSlot('Support'))).toBe(false);
  });

  it('matches roles case-insensitively', () => {
    const player = makePlayer({ roles: ['damage'] });
    expect(canAssignPlayerToSlot(player, makeSlot('Damage'))).toBe(true);
  });

  it('accepts alias: dps player in damage slot', () => {
    const player = makePlayer({ roles: ['dps'] });
    expect(canAssignPlayerToSlot(player, makeSlot('damage'))).toBe(true);
  });

  it('accepts alias: healer player in support slot', () => {
    const player = makePlayer({ roles: ['healer'] });
    expect(canAssignPlayerToSlot(player, makeSlot('support'))).toBe(true);
  });

  // line 91: the second alias loop - slot role has aliases and player role matches one
  // e.g. slot is 'damage', player has 'dps' - covered via first loop.
  // This hits the second loop: slot role 'tank' has alias 'frontline'; player has 'main tank'
  // which is an alias of tank - triggers the slotAlias loop
  it('accepts player whose role matches a slot alias in the second alias loop', () => {
    const player = makePlayer({ roles: ['main tank'] });
    expect(canAssignPlayerToSlot(player, makeSlot('tank'))).toBe(true);
  });

  // covers the `|| []` fallback branch: slot role ('healer') is not a key in roleAliases,
  // so the lookup returns undefined and `|| []` produces an empty array
  it('returns false when slot role has no alias mapping and player role has no match', () => {
    const player = makePlayer({ roles: ['wizard'] });
    expect(canAssignPlayerToSlot(player, makeSlot('healer'))).toBe(false);
  });
});

describe('getPlayersFromTeam', () => {
  it('returns only non-null players', () => {
    const p = makePlayer();
    const team = makeTeam([makeSlot('Damage', p), makeSlot('Support', null)]);
    expect(getPlayersFromTeam(team)).toEqual([p]);
  });

  it('returns empty array when all slots empty', () => {
    const team = makeTeam([makeSlot('Tank'), makeSlot('Support')]);
    expect(getPlayersFromTeam(team)).toEqual([]);
  });
});

describe('isSlotEmpty', () => {
  it('returns true when player is null', () => {
    expect(isSlotEmpty(makeSlot('Tank'))).toBe(true);
  });

  it('returns false when player is assigned', () => {
    expect(isSlotEmpty(makeSlot('Tank', makePlayer()))).toBe(false);
  });
});

describe('getFilledSlotCountForRole', () => {
  it('counts filled slots for a role', () => {
    const team = makeTeam([
      makeSlot('Damage', makePlayer()),
      makeSlot('Damage', null),
      makeSlot('Support', makePlayer()),
    ]);
    expect(getFilledSlotCountForRole(team, 'Damage')).toBe(1);
  });
});

describe('getTotalSlotCountForRole', () => {
  it('counts all slots for a role regardless of fill', () => {
    const team = makeTeam([makeSlot('Damage'), makeSlot('Damage', makePlayer()), makeSlot('Tank')]);
    expect(getTotalSlotCountForRole(team, 'Damage')).toBe(2);
  });
});

describe('isRoleFull', () => {
  it('returns false when role has no slots', () => {
    const team = makeTeam([makeSlot('Tank')]);
    expect(isRoleFull(team, 'Support')).toBe(false);
  });

  it('returns false when some slots are empty', () => {
    const team = makeTeam([makeSlot('Damage', makePlayer()), makeSlot('Damage', null)]);
    expect(isRoleFull(team, 'Damage')).toBe(false);
  });

  it('returns true when all slots are filled', () => {
    const team = makeTeam([makeSlot('Support', makePlayer()), makeSlot('Support', makePlayer())]);
    expect(isRoleFull(team, 'Support')).toBe(true);
  });
});

describe('findEmptySlotForRole', () => {
  it('returns first empty slot for role', () => {
    const slot = makeSlot('Tank');
    const team = makeTeam([makeSlot('Tank', makePlayer()), slot]);
    expect(findEmptySlotForRole(team, 'Tank')).toBe(slot);
  });

  it('returns null when all slots for role are filled', () => {
    const team = makeTeam([makeSlot('Tank', makePlayer())]);
    expect(findEmptySlotForRole(team, 'Tank')).toBeNull();
  });

  it('returns null when role does not exist', () => {
    const team = makeTeam([makeSlot('Damage')]);
    expect(findEmptySlotForRole(team, 'Support')).toBeNull();
  });
});
