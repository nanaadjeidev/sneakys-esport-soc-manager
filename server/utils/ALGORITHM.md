# TrueSkill Rating Algorithm - Implementation Documentation

## Overview

This system uses a **per-role Bayesian skill rating** based on Microsoft's TrueSkill
algorithm. Each player's ability in a specific role is modelled as a Gaussian
distribution N(μ, σ²), where:

- **μ (mu)** - the estimated skill level (mean), displayed on a 1-100 scale
- **σ (sigma)** - the uncertainty in that estimate (standard deviation)

After each match, the distribution updates: μ shifts toward the observed outcome
and σ shrinks as we become more certain about the player's skill.

## References

- Herbrich, R., Minka, T., & Graepel, T. (2007). *TrueSkill™: A Bayesian Skill
  Rating System.* Advances in Neural Information Processing Systems 19 (NIPS 2006).
- Abramowitz, M. & Stegun, I.A. (1964). *Handbook of Mathematical Functions.*
  National Bureau of Standards, Applied Mathematics Series 55.

---

## Parameters

| Symbol | Value | Rationale |
|--------|-------|-----------|
| μ₀ | 50.0 | Center of the 1–100 display scale |
| σ₀ | 50/3 ≈ 16.667 | So μ ± 3σ spans the full [0, 100] range |
| β | 50/6 ≈ 8.333 | Performance variance - how much a single game deviates from true skill. Set to σ₀/2 |
| τ | σ₀/20 ≈ 0.833 | Dynamics factor - small uncertainty added each game to allow ratings to track improving/declining players |
| σ_floor | 1.0 | Minimum sigma to prevent degenerate zero-variance distributions |

### Why these values?

- **μ₀ = 50.0**: All ratings display on a 1–100 scale. Starting at the midpoint
  means new players are treated as "average until proven otherwise."
- **σ₀ = 50/3**: The "conservative estimate" μ − 3σ ≈ 0 and μ + 3σ ≈ 100,
  meaning a brand-new player's true skill could reasonably be anywhere on the
  scale.
- **β = σ₀/2**: In standard TrueSkill, β represents single-game randomness.
  Setting it to half of σ₀ means that even a much better player can lose any
  individual game with reasonable probability.
- **τ = σ₀/20**: A small dynamics factor ensures σ never fully collapses. This
  is important in a trial context where players may be warming up or tiring
  across rounds.

---

## Mathematical Foundation

### Normal Distribution Primitives

**PDF** (probability density function):

    φ(x) = (1 / √(2π)) · exp(−x² / 2)

**CDF** (cumulative distribution function):

    Φ(x) = ½ · (1 + erf(x / √2))

The CDF is computed using the Abramowitz & Stegun rational approximation
(formula 26.2.17), which provides accuracy to |ε| < 7.5 × 10⁻⁸:

    t = 1 / (1 + 0.3275911 · |x|)
    Φ(x) ≈ ½ · (1 + sign(x) · (1 − (a₁t + a₂t² + a₃t³ + a₄t⁴ + a₅t⁵) · exp(−x²/2)))

where a₁ = 0.254829592, a₂ = −0.284496736, a₃ = 1.421413741,
a₄ = −1.453152027, a₅ = 1.061405429.

### Truncated Gaussian Functions

For a win/loss outcome with no draws:

**V function** (mean correction):

    V(t) = φ(t) / Φ(t)

**W function** (variance correction):

    W(t) = V(t) · (V(t) + t)

### Numerical Safety

- When Φ(t) < 10⁻¹⁵ (extreme upset), V is capped at 10.0.
- W is capped at 1.0 to ensure σ² remains positive after update.
- σ has a floor of 1.0 to prevent degenerate distributions.

---

## Two-Team Update Equations

Given a match between a winning team and a losing team, where each player i
has role-specific ratings (μᵢ, σᵢ):

### Step 1: Compute combined variance

    c² = Σᵢ (σᵢ² + β²)    for ALL players (both teams)
    c  = √(c²)

### Step 2: Compute normalized performance difference

    t = (Σ μ_winners − Σ μ_losers) / c

A positive t means the winning team was expected to win (favourites won).
A negative t means an upset occurred.

### Step 3: Compute correction factors

    V = φ(t) / Φ(t)
    W = V · (V + t)

### Step 4: Apply dynamics factor and update each player

For each player, apply τ before updating:

    σ_prior² = σᵢ² + τ²

For **winners**:

    μᵢ' = μᵢ + (σ_prior² / c) · V
    σᵢ' = √(σ_prior² · (1 − σ_prior² / c² · W))

For **losers**:

    μⱼ' = μⱼ − (σ_prior² / c) · V
    σⱼ' = √(σ_prior² · (1 − σ_prior² / c² · W))

### Intuition

- **Upsets** (negative t → large V): Large rating changes. Winners gain a lot,
  losers lose a lot, and both teams' σ decreases significantly (the outcome
  was very informative).
- **Expected outcomes** (positive t → small V): Small rating changes. The match
  confirmed what we already believed.
- **Uncertain players** (high σ): Their ratings change more because
  σ_prior² / c is larger. This is desirable - we should update uncertain
  estimates more aggressively.

---

## Per-Role Rating

Each player maintains **independent** (μ, σ, matchesInRole) per role.

When a player plays a match as "Tank", only their Tank rating updates. Their
Support and DPS ratings remain unchanged.

### Overall Display Rating

The overall `trialRating` shown on the player card is the **precision-weighted
average** of per-role μ values:

    precision_r = 1 / σ_r²
    overallMu = Σ(μ_r · precision_r) / Σ(precision_r)

This naturally weights well-measured roles (low σ) more heavily than untested
roles (high σ). The result is clamped to [1, 100] for display.

### Confidence

Confidence for a specific role is derived from σ:

    confidence = max(0, 1 − σ / σ₀)

This ranges from 0 (brand new, σ = σ₀) to approaching 1 (very certain,
σ near σ_floor). Displayed as a percentage in the UI.

### Storage

Per-role ratings are stored as JSONB on the `TrialSignup` table:

```json
{
  "Tank":    { "mu": 62.0, "sigma": 9.5, "matchesInRole": 4 },
  "Damage":  { "mu": 51.0, "sigma": 14.0, "matchesInRole": 1 },
  "Support": { "mu": 50.0, "sigma": 16.7, "matchesInRole": 0 }
}
```

---

## Information-Maximizing Recommendations

The recommendation engine suggests matchups that **maximise the information
gained** about players' skill levels.

### Information Need Score

For each (player, role) pair:

    infoScore = σ_role · (0.3 + 0.7 · comfort / 10)

- **σ_role**: Higher uncertainty → more to learn. If a player has never played
  Support, their Support σ = σ₀ ≈ 16.7, giving a high score.
- **comfort**: Weighted at 70%. A player with zero comfort in a role would still
  get 30% of the sigma signal, but we prefer testing roles the player can
  actually perform (otherwise the result is noise, not signal).

### Algorithm Phases

1. **Information need ranking**: Each player's max infoScore across all roles
   determines their priority. Players we know least about play first.

2. **Lobby distribution**: Players are sorted by descending information need
   and distributed round-robin across lobbies. This ensures each lobby has a
   mix of uncertain and well-measured players.

3. **Role assignment**: Within each lobby, a greedy bipartite matching assigns
   players to role slots by descending infoScore. This places each player in the
   role where we'll learn the most about them.

4. **Team balancing**: After role assignment, an iterative swap procedure
   balances teams. For each pair of same-role players on opposite teams, a swap
   is performed if it reduces |avg_μ_teamA − avg_μ_teamB|. Recent opponents
   are avoided where possible.

5. **Match quality check**: The TrueSkill match quality metric is computed:

       quality = exp(−δ² / (2c²)) · √(2β²n / c²)

   Higher quality means the match outcome is less predictable (≈ coin flip),
   which provides the most Bayesian information.

### Handling Edge Cases

- **Odd player counts**: Surplus players (beyond lobbyCount × teamSize × 2)
  are left unassigned. The organiser can place them manually via drag-and-drop.
- **All new players (round 1)**: Everyone has σ = σ₀, so infoScores are equal.
  Assignment falls back to comfort-weighted distribution.
- **Single role (Flex)**: When a game has no specific roles, all players share
  a single "Flex" rating and the algorithm focuses purely on team balance.
