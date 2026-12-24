/**
 * TrueSkill Rating Module
 *
 * A Bayesian skill rating system based on TrueSkill (Herbrich, Minka & Graepel, 2007).
 * Each player's skill is modelled as a Gaussian N(mu, sigma^2).
 * After observing match outcomes, mu shifts toward the evidence and sigma shrinks.
 *
 * Rating scale: 1-100 (display), mu internally ranges ~0-100.
 *
 * All functions are pure - no side effects, no external dependencies.
 */

// ─── Constants ───────────────────────────────────────────────────────────────

/** Default mean (centre of the 1-100 display scale). */
export const MU_DEFAULT = 50.0;

/** Default standard deviation. Chosen so mu ± 3*sigma spans roughly [0, 100]. */
export const SIGMA_DEFAULT = 50.0 / 3; // ≈ 16.667

/** Performance variance - single-game randomness (half of sigma_default). */
export const BETA = 50.0 / 6; // ≈ 8.333

/** Dynamics factor - small additive uncertainty per game to prevent sigma collapse. */
export const TAU = SIGMA_DEFAULT / 20; // ≈ 0.833

/** Minimum allowed sigma (prevents degenerate zero-variance distributions). */
const SIGMA_FLOOR = 1.0;

/** Maximum V value (numerical safety for extreme upsets). */
const V_CAP = 10.0;

// ─── Normal Distribution Primitives ──────────────────────────────────────────

const SQRT_2PI = Math.sqrt(2 * Math.PI);

/**
 * Standard normal probability density function.
 * @param {number} x
 * @returns {number}
 */
export function pdf(x) {
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

/**
 * Standard normal cumulative distribution function.
 *
 * Uses the Abramowitz & Stegun rational approximation (Handbook of
 * Mathematical Functions, 1964, formula 26.2.17). Accuracy: |error| < 7.5e-8.
 *
 * @param {number} x
 * @returns {number}
 */
export function cdf(x) {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x);
  const t = 1.0 / (1.0 + p * absX);
  const poly = ((((a5 * t + a4) * t + a3) * t + a2) * t + a1);
  const y = 1.0 - poly * t * Math.exp(-absX * absX / 2);
  return 0.5 * (1.0 + sign * y);
}

/**
 * V function - truncated Gaussian mean correction for a win/loss outcome.
 *
 *   V(t) = pdf(t) / cdf(t)
 *
 * When cdf(t) is near zero (heavy upset), V is capped to prevent overflow.
 *
 * @param {number} t - Normalised performance difference
 * @returns {number}
 */
export function vFunc(t) {
  const cdfVal = cdf(t);
  if (cdfVal < 1e-15) return V_CAP;
  return Math.min(pdf(t) / cdfVal, V_CAP);
}

/**
 * W function - truncated Gaussian variance correction for a win/loss outcome.
 *
 *   W(t) = V(t) * (V(t) + t)
 *
 * Capped at 1.0 to ensure sigma^2 remains positive.
 *
 * @param {number} t - Normalised performance difference
 * @returns {number}
 */
export function wFunc(t) {
  const v = vFunc(t);
  return Math.min(v * (v + t), 1.0);
}

// ─── Match Update ────────────────────────────────────────────────────────────

/**
 * Update player ratings after a 2-team match.
 *
 * Each player is represented as { id, mu, sigma }. The function returns
 * new (mu, sigma) for every participant.
 *
 * @param {Object} params
 * @param {Array<{id: number, mu: number, sigma: number}>} params.winners - Winning team players
 * @param {Array<{id: number, mu: number, sigma: number}>} params.losers  - Losing team players
 * @returns {Array<{id: number, mu: number, sigma: number}>} Updated ratings for all players (winners first, then losers)
 */
export function updateMatch({ winners, losers }) {
  const allPlayers = [...winners, ...losers];

  // Total variance across all players (each contributes sigma^2 + beta^2)
  const cSquared = allPlayers.reduce(
    (sum, p) => sum + p.sigma * p.sigma + BETA * BETA,
    0,
  );
  const c = Math.sqrt(cSquared);

  // Team performance sums
  const muWinners = winners.reduce((sum, p) => sum + p.mu, 0);
  const muLosers = losers.reduce((sum, p) => sum + p.mu, 0);

  // Normalised performance difference (positive means favourites won)
  const t = (muWinners - muLosers) / c;

  const v = vFunc(t);
  const w = wFunc(t);

  const updatedWinners = [];
  const updatedLosers = [];

  // Update winners
  for (const p of winners) {
    const sigmaPriorSq = p.sigma * p.sigma + TAU * TAU;
    const newMu = p.mu + (sigmaPriorSq / c) * v;
    const newSigmaSq = sigmaPriorSq * (1 - (sigmaPriorSq / cSquared) * w);
    const newSigma = Math.max(Math.sqrt(Math.max(newSigmaSq, 0)), SIGMA_FLOOR);
    updatedWinners.push({ id: p.id, mu: newMu, sigma: newSigma });
  }

  // Update losers
  for (const p of losers) {
    const sigmaPriorSq = p.sigma * p.sigma + TAU * TAU;
    const newMu = p.mu - (sigmaPriorSq / c) * v;
    const newSigmaSq = sigmaPriorSq * (1 - (sigmaPriorSq / cSquared) * w);
    const newSigma = Math.max(Math.sqrt(Math.max(newSigmaSq, 0)), SIGMA_FLOOR);
    updatedLosers.push({ id: p.id, mu: newMu, sigma: newSigma });
  }

  return { winners: updatedWinners, losers: updatedLosers };
}

/**
 * Compute TrueSkill match quality - probability that the match is balanced.
 * Higher values mean more informative matches.
 *
 * @param {Array<{mu: number, sigma: number}>} teamA
 * @param {Array<{mu: number, sigma: number}>} teamB
 * @returns {number} Match quality in [0, 1]
 */
export function matchQuality(teamA, teamB) {
  const allPlayers = [...teamA, ...teamB];
  const n = allPlayers.length;
  const cSquared = allPlayers.reduce(
    (sum, p) => sum + p.sigma * p.sigma + BETA * BETA,
    0,
  );

  const muA = teamA.reduce((sum, p) => sum + p.mu, 0);
  const muB = teamB.reduce((sum, p) => sum + p.mu, 0);
  const delta = muA - muB;

  const expTerm = Math.exp((-delta * delta) / (2 * cSquared));
  const sqrtTerm = Math.sqrt((2 * BETA * BETA * n) / cSquared);

  return expTerm * sqrtTerm;
}
