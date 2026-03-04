# Plan: Save Final Teams as Official University Teams

## Overview
After trial finishes, committee can rearrange recommended teams, mark some as competitive/non-main, then save them as official Team records.

---

## Step 1: Database Migration
**File**: `database/migrations/037_add_team_is_active.sql`

```sql
ALTER TABLE Team ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
```

---

## Step 2: Update FinalTeam Type
**File**: `client/src/types/index.ts`

Add `isCompetitive` boolean to FinalTeam interface (default true). Non-main/social teams have this set to false.

---

## Step 3: Server Endpoint
**File**: `server/routes/committee.js`

New `POST /:uni_id/trials/:trial_session_id/save-teams`:
- Accepts: `{ teams: [{ name, playerIds, isCompetitive }], mode: 'replace' | 'keep_existing' }`
- **replace**: DELETE existing teams for this game+uni, create new
- **keep_existing**: SET `is_active = false` on existing teams for this game+uni, create new
- Creates Team records:
  - Competitive teams: `team_rating` = "A", "B", "C"... (by position)
  - Non-main teams: `team_rating` = null, name kept as-is (e.g. "Social Team")
- For players with linked `user_id` (looked up from TrialSignup), creates TeamUser entries
- Sets trial status to `completed`
- Updates lobby_state with saved flag
- Returns created team IDs

---

## Step 4: Editable Final Teams View
**File**: `client/src/components/TrialsPage.tsx`

Modify the existing final teams section (~lines 1335-1428):

### 4a: Local editable state
- `editableTeams` state (deep copy of finalTeams when entering edit mode)
- `selectedPlayer` state for click-to-move: `{ playerId, fromTeamIdx } | null`
- Functions: `handleMovePlayer(playerId, fromIdx, toIdx)`, recalculates avgRating

### 4b: Player movement UX
- Click a player → highlights them (selected state)
- Click a different team card header → moves player there
- Click same player again → deselects
- Each player row also gets a small move dropdown showing other team names

### 4c: Team configuration
- Toggle per team: "Main" (competitive) vs "Non-Main" (trophy icon toggle)
- Competitive teams auto-named by rank position: A Team, B Team, C Team...
- Non-main teams get editable name field (defaults to "Social Team", "Social Team 2"...)
- Reorder: competitive teams always sort by avgRating desc, non-main teams listed after

### 4d: Save button & dialog
- "Save as Official Teams" button (bottom of final teams view)
- Opens confirmation dialog with:
  - Summary: X competitive teams, Y non-main teams, Z total players
  - Radio: "Replace existing teams" / "Keep existing teams (mark inactive)"
  - Confirm / Cancel buttons
- On confirm: POST to save-teams endpoint
- On success: show success banner, link to team management page

---

## Step 5: Update existing team queries
**File**: `server/routes/committee.js` + `server/routes/admin.js`

Update team listing queries to filter by `is_active = TRUE` by default (so deactivated teams don't clutter the view). Admin can optionally see inactive teams.

---

## Files Changed
| File | Action |
|------|--------|
| `database/migrations/037_add_team_is_active.sql` | Create |
| `client/src/types/index.ts` | Modify (FinalTeam.isCompetitive) |
| `server/routes/committee.js` | Modify (save-teams endpoint, team queries) |
| `server/routes/admin.js` | Modify (team queries filter is_active) |
| `client/src/components/TrialsPage.tsx` | Modify (editable final teams, save dialog) |
