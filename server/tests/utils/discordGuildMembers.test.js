import { describe, it, expect, vi } from 'vitest';
import { filterMembers, listGuildRoles, loadGuildMembers, serialiseMember } from '../../services/discordGuildMembers.js';

function fakeMember(id, username, displayName, roleIds = [], bot = false) {
  return {
    id,
    displayName,
    user: { id, username, globalName: null, bot },
    roles: { cache: new Set(roleIds) },
    displayAvatarURL: () => `https://cdn.example/${id}.png`,
  };
}

const members = new Map([
  ['1', fakeMember('1', 'zara', 'Zara', ['r-val'])],
  ['2', fakeMember('2', 'alex99', 'Alex', ['r-val', 'r-lol'])],
  ['3', fakeMember('3', 'bob', 'Bobby', ['r-lol'])],
  ['4', fakeMember('4', 'helperbot', 'Helper', ['r-val'], true)],
]);

describe('filterMembers', () => {
  it('excludes bots and sorts by display name', () => {
    const { members: result, total } = filterMembers(members);
    expect(result.map(m => m.id)).toEqual(['2', '3', '1']);
    expect(total).toBe(3);
  });

  it('filters by role', () => {
    const { members: result } = filterMembers(members, { roleId: 'r-val' });
    expect(result.map(m => m.id)).toEqual(['2', '1']);
  });

  it('matches query against display name and username, case-insensitively', () => {
    expect(filterMembers(members, { query: 'ALEX9' }).members.map(m => m.id)).toEqual(['2']);
    expect(filterMembers(members, { query: 'bobby' }).members.map(m => m.id)).toEqual(['3']);
  });

  it('combines role and query filters', () => {
    expect(filterMembers(members, { query: 'b', roleId: 'r-val' }).total).toBe(0);
  });

  it('limits results but reports the full match count', () => {
    const { members: result, total } = filterMembers(members, { limit: 1 });
    expect(result).toHaveLength(1);
    expect(total).toBe(3);
  });
});

describe('serialiseMember', () => {
  it('returns only public profile fields', () => {
    expect(serialiseMember(members.get('1'))).toEqual({
      id: '1', username: 'zara', display_name: 'Zara', avatar_url: 'https://cdn.example/1.png',
    });
  });
});

describe('listGuildRoles', () => {
  it('drops @everyone and managed roles, sorting by position', () => {
    const guild = { roles: { cache: new Map([
      ['a', { id: 'a', name: '@everyone', managed: false, hexColor: '#000000', position: 0 }],
      ['b', { id: 'b', name: 'Bot Role', managed: true, hexColor: '#000000', position: 5 }],
      ['c', { id: 'c', name: 'Members', managed: false, hexColor: '#111111', position: 1 }],
      ['d', { id: 'd', name: 'Committee', managed: false, hexColor: '#222222', position: 3 }],
    ]) } };
    expect(listGuildRoles(guild).map(r => r.name)).toEqual(['Committee', 'Members']);
  });
});

describe('loadGuildMembers', () => {
  it('fetches the full member list at most once per TTL window', async () => {
    const fetch = vi.fn().mockResolvedValue(undefined);
    const guild = { id: 'ttl-guild', members: { fetch, cache: members } };
    await loadGuildMembers(guild, 1_000_000);
    await loadGuildMembers(guild, 1_030_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await loadGuildMembers(guild, 1_100_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('falls back to the cache when the gateway fetch fails', async () => {
    const guild = { id: 'fail-guild', members: { fetch: vi.fn().mockRejectedValue(new Error('timeout')), cache: members } };
    await expect(loadGuildMembers(guild)).resolves.toBe(members);
  });
});
