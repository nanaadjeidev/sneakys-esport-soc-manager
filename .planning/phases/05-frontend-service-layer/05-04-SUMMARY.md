---
phase: "05"
plan: "04"
subsystem: "frontend-admin-service-layer"
tags: [frontend, service-layer, admin, refactor]
dependency_graph:
  requires: [05-03]
  provides: [admin-domain-service-layer]
  affects: [client/src/components/admin/, client/src/services/adminService.ts]
tech_stack:
  added: []
  patterns:
    - "adminService module wrapping all admin API calls"
    - "parseResponse<T> centralised HTTP error handling"
    - "URLSearchParams passed to parameterised GET service functions"
    - "as unknown as LocalType casts for service/component interface mismatches"
key_files:
  created: []
  modified:
    - client/src/services/adminService.ts
    - client/src/components/admin/AdminOverview.tsx
    - client/src/components/admin/AddUniversityModal.tsx
    - client/src/components/admin/AssignRoleModal.tsx
    - client/src/components/admin/CommitteeManagementModal.tsx
    - client/src/components/admin/CommitteeManager.tsx
    - client/src/components/admin/CreateRoleModal.tsx
    - client/src/components/admin/EditPermissionsModal.tsx
    - client/src/components/admin/ManageUsersModal.tsx
    - client/src/components/admin/UsersManager.tsx
    - client/src/components/admin/UniversitiesManager.tsx
    - client/src/components/admin/AuditLogs.tsx
    - client/src/components/admin/AuditLogsModal.tsx
    - client/src/components/admin/BackupsManager.tsx
    - client/src/components/admin/ReportsManager.tsx
    - client/src/components/admin/ServerLogs.tsx
    - client/src/components/admin/TeamsManager.tsx
    - client/src/components/admin/TemplatesManager.tsx
decisions:
  - "Added 8 new service functions rather than modifying callers to workaround missing functions"
  - "BackupsManager 409 conflict check absorbed by parseResponse ServerError — no component change needed"
  - "Renamed ReportsManager local updateReport to handleUpdateReport to avoid shadowing service import"
  - "loading -> isLoading rename in BackupsManager to match project convention"
metrics:
  duration: "~45 minutes (across two sessions)"
  completed: "2026-03-15T18:32:16Z"
  tasks_completed: 2
  files_modified: 18
---

# Phase 05 Plan 04: Admin Service Layer Migration Summary

**One-liner:** All 17 admin component files migrated from raw fetch() to adminService functions, eliminating 59+ raw fetch calls with centralised error handling via parseResponse.

## What Was Built

Migrated the entire admin UI domain from scattered inline `fetch('/api/admin/...')` calls to the typed `adminService` module. Every admin component now uses the service layer exclusively — zero raw fetch calls remain in `client/src/components/admin/`.

### Service Additions (adminService.ts)

8 new exported functions added to cover gaps between existing service and component needs:

- `addUniversity(payload)` — POST /api/admin/universities
- `deleteUniversity(uniId)` — DELETE /api/admin/universities/:id
- `deleteUser(userId)` — DELETE /api/admin/users/:id
- `addRolePermissionByType(uniId, roleId, permissionType, gameId)` — POST with permission_type payload (distinct from existing addRolePermission which took permission_id)
- `addAdminTeam(payload)` — POST /api/admin/teams
- `updateAdminTeamFull(teamId, payload)` — PUT /api/admin/teams/:id (full edit)
- `deleteBackup(id)` — DELETE /api/admin/backups/:id
- `updateReport(reportId, payload)` — PUT /api/admin/reports/:id with status + resolution_note

3 existing functions modified:
- `getAdminTeams`: added optional URLSearchParams param (for include_inactive filter)
- `updateAdminTeam`: changed method from PUT to PATCH (matches actual endpoint)
- `downloadBackup`: widened id type to `string | number`

### Components Migrated

**Task 1 (10 files):**
- AdminOverview — getAdminStats
- AddUniversityModal — uploadUniversityLogo, addUniversity
- AssignRoleModal — getAdminUsers(params), getUniversityRoles, assignCommitteeRole
- CommitteeManagementModal — getAdminUniversities, getUniversityCommittee, endCommitteeRole
- CommitteeManager — getUniversityCommittee, getCommitteeRoleHistory, endCommitteeRole
- CreateRoleModal — createUniversityRole
- EditPermissionsModal — getAdminGames, addRolePermissionByType, removeRolePermission
- ManageUsersModal — getAdminUsers(params), promoteUserAdmin, demoteUserAdmin
- UsersManager — 9 calls: getAdminUsers, getAdminUser, promoteUserAdmin, demoteUserAdmin, toggleUserAlumni, deleteUser, updateUserUniversity, updateUserSecondaryUniversity, setUserPremium
- UniversitiesManager — getAdminUniversities, uploadUniversityLogo, addUniversity, updateUniversity, deleteUniversity, setUniversityPremium

**Task 2 (7 files):**
- AuditLogs — getAdminAuditLogs
- AuditLogsModal — getAdminAuditLogs
- BackupsManager — getBackups, getDiskStatus, triggerBackup, deleteBackup
- ReportsManager — getAdminReports, updateReport (via handleUpdateReport)
- ServerLogs — getServerLogs, deleteOldServerLogs
- TeamsManager — getAdminTeams, addAdminTeam, updateAdminTeamFull, updateAdminTeam, deleteAdminTeam, getAdminUniversities, getAdminGames, getUniversityUsers
- TemplatesManager — getAdminTemplates, updateAdminTemplateFlags, deleteAdminTemplate, getAdminGames

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] updateAdminTeam used PUT instead of PATCH**
- **Found during:** Task 2 analysis (TeamsManager uses PATCH /teams/:id/active)
- **Issue:** Existing service used PUT but the active toggle endpoint is PATCH
- **Fix:** Changed method to PATCH in adminService.updateAdminTeam
- **Files modified:** client/src/services/adminService.ts

**2. [Rule 2 - Missing function] addRolePermissionByType needed for EditPermissionsModal**
- **Found during:** Task 1 — EditPermissionsModal sends permission_type + game_id, not permission_id
- **Issue:** Existing addRolePermission took permission_id; component payload is structurally different
- **Fix:** Added addRolePermissionByType with the correct payload shape
- **Files modified:** client/src/services/adminService.ts

**3. [Rule 1 - Bug] downloadBackup type mismatch**
- **Found during:** Task 1 analysis — BackupsManager uses numeric id
- **Issue:** Service had id typed as string; component passes number
- **Fix:** Widened to string | number
- **Files modified:** client/src/services/adminService.ts

**4. [Rule 2 - Missing function] getAdminTeams needs URLSearchParams support**
- **Found during:** Task 2 — TeamsManager passes include_inactive param
- **Issue:** Function had no param support; static URL only
- **Fix:** Added optional URLSearchParams parameter
- **Files modified:** client/src/services/adminService.ts

**5. [Rule 1 - Bug] ReportsManager local function shadowed service import**
- **Found during:** Task 2 — local `updateReport` function had same name as `adminService.updateReport`
- **Fix:** Renamed local handler to `handleUpdateReport`
- **Files modified:** client/src/components/admin/ReportsManager.tsx

## Self-Check: PASSED

- adminService.ts: FOUND
- BackupsManager.tsx: FOUND
- TemplatesManager.tsx: FOUND
- Task 1 commit 0c02ff5: FOUND
- Task 2 commit 2085aae: FOUND
- Zero raw fetch calls in admin components: CONFIRMED
- 106 frontend tests passing: CONFIRMED
