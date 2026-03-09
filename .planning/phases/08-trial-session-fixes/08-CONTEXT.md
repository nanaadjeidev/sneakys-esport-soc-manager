# Phase 8: Trial Session Fixes - Context

**Gathered:** 2026-03-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix five identified bugs and UX issues in the trial session flow: per-team rating UI (rename "Manage" to role-specific "Rate" button), stale lobby state reset on trial start (causing 1v1 Skirmisher when 4v4 Flex selected), "is managing" presence phantom state bug, trial voice channel cleanup on session end, and flex player exclusion from role-specific metric scoring. No new features — bug fixes and UX corrections only.

</domain>

<decisions>
## Implementation Decisions

### Manage → Rate UI Split
- The "Manage" button label and behaviour must be split by context:
  - **Lobby mode (pre-match):** Keep a "Manage" button that manages ALL players in the lobby (current behaviour). This is used when no matches are running yet and you need to adjust the player list.
  - **Active match (in-round):** Replace "Manage" with a per-team "Rate" button that only appears for teams the current operator has claimed (or any unclaimed team if no one has claimed yet). The Rate button opens a modified modal showing only that one team's players.
- The Rate modal (modified from old ManageLobby) must support: weapon selection per player + giving a rating per player.
- When a match is running and you haven't claimed a team, you should see the other operator's claim and not be able to open their team's modal.

### "Is Managing" Presence Bug Fix
- The `rate-modal-state` socket event broadcasts presence when a user opens the rate modal. The bug: when the modal is closed (without submitting, or on component unmount), `rate-modal-close` is not reliably emitted, leaving other operators seeing "[name] is managing..." until teams are reported.
- Fix: ensure `rate-modal-close` is emitted in ALL modal close paths — including the Cancel button, clicking outside, pressing Escape, and component unmount (useEffect cleanup).
- Server-side `trialSocket.js` already has `rate-modal-close` handler at line 592 — the issue is purely on the client side (close paths not all emitting the event).

### Lobby State Reset on Trial Start
- **Bug confirmed:** When starting a trial, the server used `COALESCE(lobby_state, '{}') || $7::jsonb` which MERGES new state into existing `lobby_state`. This means if a trial was previously started with Skirmisher:1 in the lobby, then the role config is changed to Flex:4 and trial is restarted, the stale Skirmisher slot persists → results in "1 Skirmisher" instead of "4 Flex".
- Fix: Replace the COALESCE merge with a direct assignment `lobby_state = $7::jsonb` so trial start ALWAYS sets a clean initial state (`{ currentRound: 1, lobbies: [] }` plus any metrics config).
- Location: `server/routes/committee.js` line ~3075 in the trial start route handler.
- This is the primary cause of the "4 Flex shows as 1 Skirmisher" bug.

### Trial Voice Channel Cleanup
- When a trial session ends (trial-finished), any Discord lobby voice channels created during the session must be deleted.
- Staging VC must NOT be deleted (it's a permanent per-university channel).
- The server already has partial cleanup logic at `committee.js:4311` in the finish endpoint — confirm this runs reliably on all trial-end paths (manual finish AND auto-finish).
- VCs should be cleaned up server-side (not client-side) since the server controls Discord bot operations.
- `console.warn` on delete failure is acceptable (Discord bot may be offline) — log failure but don't block trial completion.

### Flex Metric Exclusion
- Remove Flex players from role-specific metric scoring. Since Flex by definition plays any role, applying a role-specific metric to a Flex player is meaningless.
- Fix: When displaying/collecting metric ratings for a player assigned the Flex role (`FLEX_ROLE_ID = 'role_flex_permanent'`), skip or hide metric input for that player.
- This applies in the Rate modal (metric collection per match) and in final score computation.
- Flex players still participate in round ratings (win/loss) — only the role-specific metric dimension is excluded.

### Seed Template Fix
- The "Standard Splatoon 4v4 Trial Template" (template_id=21) has `Skirmisher: 1, Flex: 0` as its role config. This defaults new trials using this template to a 1v1 match format.
- Fix: Update the template's `custom_role_config` via a DB UPDATE to match the intended 4v4 Flex format (`Flex: 4`). This is a one-time data fix, not a migration.
- Claude's discretion: exact SQL UPDATE to fix the seed template; whether to make it a standalone migration or run as part of the phase plan.

### Claude's Discretion
- Exact component name for the new per-team Rate modal (e.g., `RateTeamModal` vs modifying existing `ManageLobbyModal`)
- Whether to check Flex exclusion at render time (hide metric inputs) or at submission time (strip Flex ratings before sending)
- Whether VC cleanup runs synchronously in the finish endpoint or as a fire-and-forget after response

</decisions>

<specifics>
## Specific Ideas

- User confirmed: selecting 4 Flex for teams results in "1 Skirmisher" — the COALESCE merge preserves stale lobby state
- "Other operator sees their name is managing when they aren't but goes away when teams are reported" — socket event leak in client close paths
- "Flex is all roles by definition" — exclusion is conceptual, not a display preference. It's a correctness fix.
- The Rate modal for a match should show: one team (not both), weapon picker per player, rating per player
- Lobby mode manage button still exists and works as before for pre-match player management

</specifics>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/sockets/trialSocket.js:578-595`: `rate-modal-open` / `rate-modal-close` socket handlers — server logic is correct; fix is client-side emit coverage
- `server/routes/committee.js:3075`: Trial start lobby_state assignment — this is the COALESCE merge line to replace with direct assignment
- `server/routes/committee.js:4311`: Discord channel cleanup on trial finish — already exists, needs verification it runs on all exit paths
- `client/src/hooks/useTrialSocket.ts:298-303`: `rate-modal-open` and `rate-modal-close` emitters — extend close paths to always call close
- `client/src/components/TrialsPage.tsx:2879-2947`: Per-team claim UI already exists (`teamAClaim`, `teamBClaim`, `claimTeam()`) — Rate button wires into this claim flow
- `FLEX_ROLE_ID = 'role_flex_permanent'` constant used in CreateTrialModal + EditTrialModal — reuse same constant in Rate modal to identify Flex players

### Established Patterns
- Socket presence: `rate-modal-state` broadcasts a `RateModalMap` — existing pattern, Rate modal reuses same events
- Discord VC: `channel.delete('Trial finished')` with `.catch(warn)` — established pattern for safe deletion
- Trial status gating: routes check `status === 'pending'` / `'in_progress'` before acting — apply same gate to VC cleanup

### Integration Points
- `useTrialSocket` hook exposes `openRateModal()` and `closeRateModal()` at lines 298/303 — Rate button calls `openRateModal()` on open, `closeRateModal()` on ALL close paths
- `claimTeam(lobbyIndex, matchIndex, 'teamA'|'teamB')` in TrialsPage — Rate button shows after team is claimed; use `claims?.teamA` / `claims?.teamB` to determine if button is visible
- PreTrialPage metrics config (`metrics_config`, `metric_weight`) flows into `lobbyState.metricsConfig` — Flex exclusion reads this config at rating time

</code_context>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 08-trial-session-fixes*
*Context gathered: 2026-03-08*
