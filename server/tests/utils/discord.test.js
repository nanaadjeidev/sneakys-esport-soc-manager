import { describe, it, expect, vi } from 'vitest';
import axios from 'axios';
import { refreshDiscordToken, getUserGuilds, getUserProfile } from '../../utils/discord.js';

vi.mock('axios');

describe('discord utils', () => {
  it('refreshDiscordToken returns data on success', async () => {
    axios.post.mockResolvedValueOnce({ data: { access_token: 'a', refresh_token: 'b', expires_in: 3600 } });
    const data = await refreshDiscordToken('refresh');
    expect(data.access_token).toBe('a');
  });

  it('refreshDiscordToken throws on failure', async () => {
    axios.post.mockRejectedValueOnce(new Error('fail'));
    await expect(refreshDiscordToken('refresh')).rejects.toThrow('Failed to refresh Discord token');
  });

  it('getUserGuilds returns data', async () => {
    axios.get.mockResolvedValueOnce({ data: [{ id: '1' }] });
    const data = await getUserGuilds('token');
    expect(data.length).toBe(1);
  });

  it('getUserProfile returns data', async () => {
    axios.get.mockResolvedValueOnce({ data: { id: '2' } });
    const data = await getUserProfile('token');
    expect(data.id).toBe('2');
  });
});
