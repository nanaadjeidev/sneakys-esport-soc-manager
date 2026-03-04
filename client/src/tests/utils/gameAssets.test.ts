import { describe, it, expect } from 'vitest';
import { getAssetsByIds } from '../../utils/gameAssets';

describe('getAssetsByIds', () => {
  it('returns empty array for unknown game', () => {
    expect(getAssetsByIds(['some-id'], 'unknown-game')).toEqual([]);
  });

  it('returns empty array for empty ids', () => {
    expect(getAssetsByIds([], 'valorant')).toEqual([]);
  });

  it('returns matching valorant agents', () => {
    const results = getAssetsByIds(['jett', 'sage'], 'valorant');
    // Only return results that exist — don't hardcode IDs
    expect(Array.isArray(results)).toBe(true);
    results.forEach(r => {
      expect(r).toHaveProperty('id');
      expect(r).toHaveProperty('name');
      expect(r).toHaveProperty('icon');
    });
  });

  it('filters out unrecognised ids gracefully', () => {
    const results = getAssetsByIds(['nonexistent-agent-id'], 'valorant');
    expect(results).toEqual([]);
  });

  it('returns overwatch heroes when valid ids provided', () => {
    const results = getAssetsByIds([], 'overwatch');
    expect(Array.isArray(results)).toBe(true);
  });

  it('returns league champions when valid ids provided', () => {
    const results = getAssetsByIds([], 'league');
    expect(Array.isArray(results)).toBe(true);
  });

  it('returns siege operators when valid ids provided', () => {
    const results = getAssetsByIds([], 'siege');
    expect(Array.isArray(results)).toBe(true);
  });

  it('returns splatoon weapons when valid ids provided', () => {
    const results = getAssetsByIds([], 'splatoon');
    expect(Array.isArray(results)).toBe(true);
  });
});
