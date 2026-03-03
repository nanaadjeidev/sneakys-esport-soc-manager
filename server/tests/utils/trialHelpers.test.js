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
});
