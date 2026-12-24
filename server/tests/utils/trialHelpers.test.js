import { describe, it, expect } from 'vitest';
import { buildGameConfig } from '../../utils/trialHelpers.js';

describe('trialHelpers buildGameConfig', () => {
  it('builds role slots from custom config', () => {
    const trial = {
      game_name: 'Test',
      team_size: 5,
      supports_characters: true,
      custom_role_config: {
        Top: { count: 1 },
        Jungle: { count: 1 },
        Mid: { count: 1 },
        ADC: { count: 1 },
        Support: { count: 1 }
      }
    };
    const cfg = buildGameConfig(trial);
    expect(cfg.roleSlots.length).toBe(5);
    expect(cfg.teamSize).toBe(5);
  });

  it('falls back to flex when no config', () => {
    const trial = { game_name: 'Test', team_size: 4, supports_characters: false };
    const cfg = buildGameConfig(trial);
    expect(cfg.roleSlots[0].role).toBe('Flex');
  });

  it('falls back to flex when all role counts are zero', () => {
    const trial = {
      game_name: 'Test',
      team_size: 4,
      supports_characters: true,
      custom_role_config: {
        Slayer: { count: 0 },
        Support: { count: 0 },
      }
    };
    const cfg = buildGameConfig(trial);
    expect(cfg.teamSize).toBe(4);
    expect(cfg.roleSlots).toEqual([{ role: 'Flex', count: 4, strictness: 0 }]);
  });

  it('parses stringified role config and computes team size from slots', () => {
    const trial = {
      game_name: 'Test',
      team_size: 5,
      supports_characters: true,
      custom_role_config: '{"Tank":{"count":1},"Damage":{"count":2},"Support":{"count":2}}'
    };
    const cfg = buildGameConfig(trial);
    expect(cfg.teamSize).toBe(5);
    expect(cfg.roleSlots.length).toBe(3);
  });
});
