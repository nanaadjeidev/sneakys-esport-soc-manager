# Phase 8: Trial Session Fixes - Research

**Researched:** 2026-03-08
**Domain:** Trial session flow — Socket.IO presence, React modal lifecycle, PostgreSQL JSONB, Discord VC cleanup
**Confidence:** HIGH

## Summary

Phase 8 addresses five discrete bugs in the trial session flow. All bugs have been confirmed by direct code inspection — no speculation required. The codebase is well-structured and each fix is surgical: one line in the DB query, client-side modal close paths, wrapper method exposure, a constant check in the rating modal, and a data-only template correction.

The most significant discovery is that the VC cleanup bug is deeper than the CONTEXT.md describes: `discordTrialBot.js` (the wrapper exported to `req.app.locals`) does NOT expose `deleteManagedChannels`. The method exists inside `trialAutomation.js` at line 598 and is returned by the feature at line 635, but the `discordTrialBot.js` wrapper at line 54 never passes it through. This means `discordTrialBot?.deleteManagedChannels` is always `undefined` — the guard at `committee.js:4309` is always falsy — and VC cleanup has never executed. This needs a one-line addition to `discordTrialBot.js`.

The Flex metric exclusion is already partially implemented: `MetricsRatingModal.tsx` at line 175 returns `null` for players with zero applicable metrics (`if (applicable.length === 0) return null`). However, for a Flex slot player with no played character, `getApplicableMetrics(['flex'])` returns metrics that include `flex` in their `roles` array, OR all metrics if any metric has `roles: []` (universal). The fix must explicitly check `role === 'flex'` (or `role === FLEX_ROLE_ID`) and short-circuit before calling `getApplicableMetrics`.

The seed template fix (template_id=21 with Skirmisher:1) does not match the local dev DB — the local DB only has templates 1-7 and template 4 (Splatoon 3 Standard 4v4) already has the correct `{"Anchor":1,"Slayer":2,"Support":1}` config. Template 21 with the stale Skirmisher config exists only in a specific deployed/seeded environment. The fix is a conditional DB UPDATE, best done as a migration with an `IF EXISTS` guard to be safe across environments.

**Primary recommendation:** Fix each bug independently in its own commit. The VC wrapper exposure is the hidden bug requiring the most care — verify `discordTrialBot.js` passes through `deleteManagedChannels` before assuming the finish endpoint works.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **Manage/Rate UI Split:** Lobby mode keeps "Manage" for ALL players (opens LiveRatingPanel). Active match (in-round, after winner reported) shows per-team "Rate" button (opens MetricsRatingModal with `filterTeam`). Rate button only appears for the team the operator has claimed, or any team if unclaimed. The opponent's Rate button is blocked (showing their claim) when they've claimed.
- **"Is Managing" Presence Bug Fix:** Emit `rate-modal-close` on ALL close paths — Cancel button, click-outside, Escape key, component unmount via `useEffect` cleanup. Server-side `rate-modal-close` handler at `trialSocket.js:592` is already correct; fix is purely client-side.
- **Lobby State Reset:** Replace `COALESCE(lobby_state, '{}') || $7::jsonb` with `lobby_state = $7::jsonb` at `committee.js:3075`. Direct assignment, not merge.
- **Trial Voice Channel Cleanup:** Delete lobby VCs server-side on trial-end. Staging VC must NOT be deleted. `console.warn` on delete failure is acceptable. Cleanup is fire-and-forget after response.
- **Flex Metric Exclusion:** When a player's slot role is `role_flex_permanent` (FLEX_ROLE_ID), skip/hide metric inputs for that player. Flex players still get round ratings (win/loss). Only role-specific metric dimension is excluded.
- **Seed Template Fix:** Update the buggy template's `custom_role_config` via a DB UPDATE (not a new feature migration pattern).

### Claude's Discretion

- Exact component name for the Rate modal (e.g., `RateTeamModal` vs modifying existing modal — preference: modify `MetricsRatingModal` since it already supports `filterTeam`)
- Whether Flex exclusion happens at render time (hide inputs) or submission time (strip ratings before sending) — render time is preferred (don't show inputs that won't be used)
- Whether VC cleanup runs synchronously or fire-and-forget — fire-and-forget after response is confirmed

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

---

## Standard Stack

This phase is purely bug-fix. No new libraries are introduced. All fixes use the existing stack.

### Core (already installed)
| Layer | Technology | Relevant to Phase 8 |
|-------|------------|---------------------|
| Backend | Node.js / Express | committee.js trial start route |
| Database | PostgreSQL + `pg` | JSONB assignment operator |
| Sockets | Socket.IO | `rate-modal-open/close` events |
| Frontend | React + TypeScript | MetricsRatingModal, TrialsPage, useTrialSocket hook |
| Discord | discord.js (bot wrapper) | `deleteManagedChannels` method surfacing |

### No New Installations Required
All five fixes touch existing files only. Zero `npm install` commands needed.

---

## Architecture Patterns

### Pattern 1: Socket Presence Lifecycle
**What:** `rate-modal-open` broadcasts to other operators that someone is rating. `rate-modal-close` clears the presence. Server state is in `rateModalState` Map. The broadcast is `socket.to(room).emit` — the sender does NOT receive it.

**Current close paths (client):**
- Submit button → `setMetricsModal(null)` → triggers the `useEffect` at line 466-473 → emits `emitRateModalClose`
- The `useEffect` dependency `[metricsModal]` means it fires when `metricsModal` transitions `truthy → null`

**Missing close paths (client):**
- Modal overlay click-outside: no `onClose` prop path is emitting `rate-modal-close` separately from state change
- Escape key press: same issue
- Cancel button: same issue — only sets `metricsModal(null)` which SHOULD trigger the useEffect, but if socket disconnects during the modal or the effect runs in the wrong order, it can be missed
- Component unmount: `useEffect` cleanup function must call `emitRateModalClose` if `metricsModal` is truthy on unmount

**The actual bug:** The `useEffect` at line 466-473 does correctly call `emitRateModalClose` whenever `metricsModal` goes to null. But there is no cleanup return function — if the component unmounts while the modal is open (e.g., navigating away), the close is never emitted.

**Fix:** Add a cleanup `return () => { if (metricsModal) emitRateModalClose(); }` to the useEffect.

### Pattern 2: JSONB Assignment vs Merge
**What:** PostgreSQL `||` operator on JSONB performs a shallow merge. `lobby_state = $7::jsonb` is a direct overwrite.

**Current (buggy):**
```sql
lobby_state = COALESCE(lobby_state, '{}'::jsonb) || $7::jsonb
```
This merges — existing keys in `lobby_state` survive if `$7` doesn't include them.

**Fix:**
```sql
lobby_state = $7::jsonb
```
The `initialLobbyState` object already contains all required keys (`{ currentRound: 1, lobbies: [] }` plus optional `metricsConfig`, `metricWeight`). Direct assignment is safe.

**Location:** `server/routes/committee.js` line 3075

### Pattern 3: Discord Bot Feature Method Surfacing
**What:** `discordTrialBot.js` wraps the bot features into a plain object returned at `req.app.locals.discordTrialBot`. The `trialAutomation` feature returns `deleteManagedChannels` (line 635 of `trialAutomation.js`) but `discordTrialBot.js` only passes through: `requestMatchStart`, `registerTrial`, `createAllChannels`, `createStagingChannel`, `createCategoryInGuild`, `createStagingVoiceInGuild`, `createAnnouncementsInGuild`, `getTrialChannels`.

**Missing:** `deleteManagedChannels` is NOT in the wrapper (lines 27-54 of `discordTrialBot.js`).

**Fix:** Add to the returned object in `discordTrialBot.js`:
```js
deleteManagedChannels(trialSessionId) {
  return trialAutomation?.deleteManagedChannels?.(trialSessionId);
},
```

After this fix, the existing code at `committee.js:4309-4312` will work correctly.

### Pattern 4: Flex Role Detection
**What:** `FLEX_ROLE_ID = 'role_flex_permanent'` is the canonical Flex role identifier. It's defined in `CreateTrialModal.tsx` and `EditTrialModal.tsx`. The `MetricsRatingModal.tsx` and `TrialsPage.tsx` do not currently define or import it.

**Current behavior:** A slot with `role = 'role_flex_permanent'` goes through `resolveEffectiveRoles` → if no played character, returns `['role_flex_permanent']`. Then `getApplicableMetrics(['role_flex_permanent'])` returns metrics where `m.roles.length === 0` (universal metrics) — so universal metrics ARE shown for Flex players, which is the bug.

**Fix location:** `MetricsRatingModal.tsx` in `renderTeamSection`, before calling `getApplicableMetrics`:
```typescript
const FLEX_ROLE_ID = 'role_flex_permanent';
// In renderTeamSection, before applicable = getApplicableMetrics(...)
if (role === FLEX_ROLE_ID) return null; // Skip metric inputs for Flex players
```

This is render-time exclusion (preferred per Claude's Discretion). No submission-side stripping needed since the player simply won't appear in the modal form.

**Note:** The role slot value for Flex players is `role_flex_permanent` (the ID), not `'Flex'` (the display name). The check must compare against the ID, not the display name. Verify this by checking how `roleSlots` are built from `custom_role_config` — the slot `role` field comes from the game config's role keys.

### Pattern 5: Seed Template Fix
**What:** Template 21 (referenced in CONTEXT.md as "Standard Splatoon 4v4 Trial Template" with `Skirmisher:1`) exists in a specific deployed database. The local dev DB only has templates 1-7.

**Fix:** A migration file with an `IF EXISTS` guard:
```sql
UPDATE TrialTemplate
SET custom_role_config = '{"Flex": 4}'::jsonb
WHERE template_id = 21
  AND custom_role_config @> '{"Skirmisher": 1}'::jsonb;
```
Using `@> '{"Skirmisher": 1}'` as a guard means the UPDATE only applies when the template actually has the stale data — it is idempotent and safe to re-run.

**Whether to use a migration:** Yes, use a proper migration file. Even though this is data-only, using a numbered migration (next is 073) ensures it runs in all environments and is tracked.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Socket cleanup on unmount | Manual ref tracking | `useEffect` cleanup function (standard React pattern) |
| JSONB overwrite | Custom merge/diff logic | Direct `= $7::jsonb` assignment |
| Discord VC deletion | Custom cleanup API | Existing `deleteManagedChannels` already implemented |

---

## Common Pitfalls

### Pitfall 1: Wrong Flex Role Identifier
**What goes wrong:** Checking `role === 'Flex'` (display name) instead of `role === 'role_flex_permanent'` (ID).
**Why it happens:** The display name appears in the UI; the ID is what's stored in slot data.
**How to avoid:** Define `const FLEX_ROLE_ID = 'role_flex_permanent'` at the top of `MetricsRatingModal.tsx` and compare against that.
**Warning signs:** If the Flex exclusion check doesn't fire in tests, the string comparison is wrong.

### Pitfall 2: useEffect Dependency Array and Cleanup
**What goes wrong:** Adding a cleanup to the existing useEffect at line 466-473 without verifying the dependency array is correct. If `emitRateModalClose` is not stable (changes reference each render), the effect re-runs unnecessarily.
**Why it happens:** `emitRateModalClose` is a `useCallback` at line 301 — it IS stable (depends only on `trialSessionId`). Safe to include in the array.
**How to avoid:** The cleanup return should reference the current `emitRateModalClose` from the closure, not a stale ref.

### Pitfall 3: lobby_state Direct Assignment Losing metricsConfig
**What goes wrong:** If `initialLobbyState` doesn't include `metricsConfig` when it's already in the DB, the direct assignment strips it.
**Why it happens:** Operator restarts trial without changing metrics config — the server builds `initialLobbyState` from the trial's `metrics_config` field and conditionally adds it. Review lines 3055-3064 to confirm the build logic.
**How to avoid:** Confirmed: lines 3055-3064 build `metricsConfig` into `initialLobbyState` from the trial session's `metrics_config` and `metric_weight` columns. Direct assignment is correct — `initialLobbyState` is always complete.

### Pitfall 4: VC Cleanup Blocking Trial Completion
**What goes wrong:** Making VC cleanup synchronous — if the Discord bot is slow or offline, the trial finish response hangs.
**Why it happens:** Treating cleanup as a required operation.
**How to avoid:** Keep fire-and-forget after `res.json()` (already the pattern at line 4307). The `discordTrialBot?.deleteManagedChannels` optional chain already guards against a missing bot.

### Pitfall 5: Rate Modal "Manage" Button Naming Confusion
**What goes wrong:** The CONTEXT.md describes splitting "Manage" into "Rate" per team. Looking at the code, there are actually TWO separate "Manage" concepts:
1. **LiveRatingPanel "Manage" button** (line 2842): Opens live rating side-panel for in-progress/completed matches — this is per-match, NOT per-team.
2. **Per-team "Rate" button** (in `TeamSection`, line 159): Already exists! It calls `onRateTeam` which opens `MetricsRatingModal`.

The CONTEXT.md's "Rate button wires into claim flow" is already partially implemented. The current code at lines 2916/2951 already passes `onRateTeam` to `TeamSection` using `canRateTeamA`/`canRateTeamB`. The existing per-team Rate button is already claim-aware.

**The actual remaining gap:** The per-team Rate button currently only shows AFTER `match.winner` is set AND `metricsConfig.length > 0`. The naming task (rename "Manage" → "Rate") may refer to the match-level `Manage` button at line 2842 (the LiveRatingPanel toggle). But that button is separate from the per-team metric rating. Clarification needed on exactly which button to rename.

---

## Code Examples

### Fix 1: lobby_state Direct Assignment
```javascript
// server/routes/committee.js ~line 3075
// BEFORE (buggy):
lobby_state = COALESCE(lobby_state, '{}'::jsonb) || $7::jsonb,
// AFTER (fix):
lobby_state = $7::jsonb,
```

### Fix 2: discordTrialBot.js Wrapper Addition
```javascript
// server/services/discordTrialBot.js — add to returned object
deleteManagedChannels(trialSessionId) {
  return trialAutomation?.deleteManagedChannels?.(trialSessionId);
},
```

### Fix 3: useEffect Cleanup for Socket Presence
```typescript
// client/src/components/TrialsPage.tsx ~line 466
useEffect(() => {
  if (!isConnected) return;
  if (metricsModal) {
    emitRateModalOpen();
  } else {
    emitRateModalClose();
  }
  return () => {
    // Emit close on unmount if modal was open
    if (metricsModal) emitRateModalClose();
  };
}, [metricsModal, isConnected, emitRateModalOpen, emitRateModalClose]);
```

### Fix 4: Flex Exclusion in MetricsRatingModal
```typescript
// client/src/components/MetricsRatingModal.tsx
const FLEX_ROLE_ID = 'role_flex_permanent';

// In renderTeamSection, inside the .map():
{teamPlayers.map(({ player, role, playedCharacterId, playedCharacterName }) => {
  if (role === FLEX_ROLE_ID) return null; // Skip metric inputs for Flex players
  const effectiveRoles = resolveEffectiveRoles(role, playedCharacterId);
  // ... rest of existing code
})}
```

### Fix 5: Seed Template Migration
```sql
-- database/migrations/073_fix_splatoon_trial_template.sql
UPDATE TrialTemplate
SET custom_role_config = '{"Flex": 4}'::jsonb
WHERE template_id = 21
  AND custom_role_config @> '{"Skirmisher": 1}'::jsonb;
```

---

## State of the Art

| Area | Current State | Notes |
|------|--------------|-------|
| Socket presence cleanup | Missing unmount cleanup | Standard React useEffect pattern resolves it |
| JSONB update pattern | Using merge `||` | Direct assignment `=` is correct and simpler |
| Discord VC cleanup | Method exists but not wired | Wrapper needs one method added |
| Flex exclusion | No guard in MetricsRatingModal | Guard at render time with constant ID check |
| Seed template | Stale in deployed envs | Conditional migration UPDATE fixes all environments |

---

## Open Questions

1. **Manage vs Rate label scope**
   - What we know: The "Manage" button at `TrialsPage.tsx:2842` opens `LiveRatingPanel` (in-progress/completed matches); per-team Rate buttons at lines 2916/2951 already exist
   - What's unclear: CONTEXT.md says "rename Manage to Rate" — but Rate buttons already exist per team. Does this mean removing the match-level "Manage" button? Or is the intent to make the match-level button context-aware (show "Rate" after a winner is reported)?
   - Recommendation: Read the CONTEXT.md intent as: the match-level "Manage" button (LiveRatingPanel toggle) should be renamed to "Rate" when the match has a winner and the operator has claimed a team. When no winner yet, keep "Manage" or rename to something descriptive. Planner should clarify which button is the target.

2. **Flex slot role value**
   - What we know: `FLEX_ROLE_ID = 'role_flex_permanent'` in CreateTrialModal/EditTrialModal. These set `custom_role_config` keys.
   - What's unclear: How do slot `role` values get assigned from `custom_role_config`? If a slot is created as `{ role: 'Flex' }` (display name) rather than `{ role: 'role_flex_permanent' }`, the constant-based check won't work.
   - Recommendation: Verify by tracing `gameConfig.roleSlots` construction in `committee.js` trial start logic and how `roleSlots` map to match slot `role` fields. The planner should add a verification step to print a Flex player's slot role value in tests.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (server), no frontend test framework found |
| Config file | `server/vitest.config.js` |
| Quick run command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run server/tests/app/trialsRoutes.test.js` |
| Full suite command | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |

### Phase Requirements to Test Map
| Fix | Behavior | Test Type | Automated Command |
|-----|----------|-----------|-------------------|
| Lobby state reset | Trial re-start overwrites lobby_state completely | unit/integration | `npx vitest run server/tests/app/committeeRoutes.test.js -t "trial"` |
| VC cleanup | `deleteManagedChannels` reachable on discordTrialBot | unit (mock) | `npx vitest run server/tests/app/committeeRoutes.test.js -t "finish"` |
| Flex exclusion | Flex-slotted player receives no metric inputs | manual (React component) | Not automatable without jsdom setup |
| Socket presence | Rate modal close emitted on unmount | manual (socket integration) | Not automatable without socket test harness |
| Seed template | Template 21 gets correct role_config after migration | db verification | Direct DB query post-migration |

### Sampling Rate
- **Per task commit:** `TEST_DATABASE_URL=... npx vitest run server/tests/app/trialsRoutes.test.js server/tests/app/committeeRoutes.test.js`
- **Per wave merge:** `TEST_DATABASE_URL=... npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- No new test files required — fixes are either covered by existing committee/trial routes tests or are client-side (not testable with current Vitest-only setup)
- Migration 073 test: run DB query to verify `SELECT custom_role_config FROM TrialTemplate WHERE template_id = 21` after migration

---

## Sources

### Primary (HIGH confidence)
- Direct code inspection: `server/routes/committee.js` lines 3072-3081 (lobby_state merge bug)
- Direct code inspection: `server/services/discordTrialBot.js` lines 27-54 (missing method in wrapper)
- Direct code inspection: `server/services/discordBot/features/trialAutomation.js` lines 598-635 (method exists, not surfaced)
- Direct code inspection: `client/src/components/MetricsRatingModal.tsx` lines 46-82, 168-175 (Flex gap)
- Direct code inspection: `client/src/components/TrialsPage.tsx` lines 466-473 (missing useEffect cleanup)
- Direct DB query: template_id=21 does not exist in local dev DB (templates 1-7 only)
- Direct code inspection: `server/sockets/trialSocket.js` lines 578-596 (server handlers correct, no fix needed there)

### Secondary (MEDIUM confidence)
- CONTEXT.md analysis: Confirms bug root causes and fix locations align with code inspection findings

---

## Metadata

**Confidence breakdown:**
- Bug root causes: HIGH — all confirmed by direct code inspection
- Fix strategies: HIGH — all use existing patterns already present in the codebase
- Seed template fix: MEDIUM — template_id=21 doesn't exist locally; conditional migration handles both cases safely
- "Manage" button rename scope: MEDIUM — naming ambiguity between two different "Manage" concepts; open question flagged

**Research date:** 2026-03-08
**Valid until:** Stable (no third-party libraries involved — all in-codebase)
