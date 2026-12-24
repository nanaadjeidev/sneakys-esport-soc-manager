import { describe, it, expect } from 'vitest';
import {
  MU_DEFAULT,
  SIGMA_DEFAULT,
  pdf,
  cdf,
  updateMatch,
  matchQuality
} from '../../utils/trueskill.js';

describe('trueskill utils', () => {
  it('pdf and cdf behave for 0', () => {
    expect(pdf(0)).toBeGreaterThan(0);
    expect(cdf(0)).toBeCloseTo(0.5, 3);
  });

  it('updates match winners up and losers down', () => {
    const winners = [{ mu: MU_DEFAULT, sigma: SIGMA_DEFAULT }];
    const losers = [{ mu: MU_DEFAULT, sigma: SIGMA_DEFAULT }];
    const result = updateMatch({ winners, losers });
    expect(result.winners[0].mu).toBeGreaterThan(MU_DEFAULT);
    expect(result.losers[0].mu).toBeLessThan(MU_DEFAULT);
  });

  it('match quality is between 0 and 1', () => {
    const q = matchQuality([{ mu: MU_DEFAULT, sigma: SIGMA_DEFAULT }], [{ mu: MU_DEFAULT, sigma: SIGMA_DEFAULT }]);
    expect(q).toBeGreaterThan(0);
    expect(q).toBeLessThanOrEqual(1);
  });
});
