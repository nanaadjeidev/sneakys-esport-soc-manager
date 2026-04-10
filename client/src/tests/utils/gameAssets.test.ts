import { describe, it, expect } from 'vitest';
import { getAssetsByIds } from '../../utils/gameAssets';

describe('getAssetsByIds', () => {
  it('returns empty array for unknown game', () => {
    expect(getAssetsByIds(['some-id'], 'unknown-game')).toEqual([]);
  });

  it('returns empty array for empty ids', () => {
    expect(getAssetsByIds([], 'valorant')).toEqual([]);
  });

  it('filters out unrecognised ids gracefully', () => {
    expect(getAssetsByIds(['nonexistent-id'], 'valorant')).toEqual([]);
  });

  // valorant - use real agent ids from types/valorant.ts
  it('returns matching valorant agents by real id', () => {
    const results = getAssetsByIds(['astra', 'breach'], 'valorant');
    expect(results.length).toBe(2);
    results.forEach(r => {
      expect(r).toHaveProperty('id');
      expect(r).toHaveProperty('name');
      expect(r).toHaveProperty('icon');
    });
  });

  // overwatch - use real hero id from types/overwatch.ts
  it('returns matching overwatch heroes by real id', () => {
    const results = getAssetsByIds(['ana'], 'overwatch');
    expect(results.length).toBe(1);
    expect(results[0].id).toBe('ana');
  });

  it('filters unrecognised overwatch ids', () => {
    expect(getAssetsByIds(['not-a-hero'], 'overwatch')).toEqual([]);
  });

  // league - use real champion id from types/league.ts
  it('returns matching league champions by real id', () => {
    const results = getAssetsByIds(['aatrox', 'ahri'], 'league');
    expect(results.length).toBe(2);
  });

  it('filters unrecognised league ids', () => {
    expect(getAssetsByIds(['not-a-champ'], 'league')).toEqual([]);
  });

  // siege - use real operator id from types/siege.ts
  it('returns matching siege operators by real id', () => {
    const results = getAssetsByIds(['sledge'], 'siege');
    expect(results.length).toBe(1);
    expect(results[0].id).toBe('sledge');
  });

  it('filters unrecognised siege ids', () => {
    expect(getAssetsByIds(['not-an-op'], 'siege')).toEqual([]);
  });

  // splatoon - use real weapon id from types/weapons.ts
  it('returns matching splatoon weapons by real id', () => {
    const results = getAssetsByIds(['52_gal'], 'splatoon');
    expect(results.length).toBe(1);
    expect(results[0].id).toBe('52_gal');
  });

  it('filters unrecognised splatoon ids', () => {
    expect(getAssetsByIds(['not-a-weapon'], 'splatoon')).toEqual([]);
  });

  // marvel_rivals - use real hero ids from types/marvelrivals.ts
  it('returns matching marvel_rivals heroes by real id', () => {
    const results = getAssetsByIds(['iron_man', 'doctor_strange'], 'marvel_rivals');
    expect(results.length).toBe(2);
    results.forEach(r => {
      expect(r).toHaveProperty('id');
      expect(r).toHaveProperty('name');
      expect(r).toHaveProperty('icon');
    });
  });

  it('returns correct hero for marvel_rivals', () => {
    const results = getAssetsByIds(['luna_snow'], 'marvel_rivals');
    expect(results.length).toBe(1);
    expect(results[0].id).toBe('luna_snow');
    expect(results[0].name).toBe('Luna Snow');
  });

  it('filters unrecognised marvel_rivals ids', () => {
    expect(getAssetsByIds(['not-a-hero'], 'marvel_rivals')).toEqual([]);
  });
});
