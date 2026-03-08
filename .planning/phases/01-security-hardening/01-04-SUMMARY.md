# Plan 01-04: Migrate president privilege checks

## What Was Built
Replaced vulnerable role string checks (`LOWER(role_name) = 'president'`) with a dedicated `is_president` boolean column on the `committeerole` table. This completely closes the privilege escalation vulnerability where renaming any role to "president" could grant full administrative rights over a society. A new migration seeds the boolean for existing roles.

## Key Files Created/Modified
- `database/migrations/081_is_president_column.sql`
- `server/middleware/permissions.js`
- `server/routes/admin.js`
- `server/routes/discord.js`
- `server/routes/committee.js`
- `server/services/discordBot/features/committeeCommands.js`
- `server/services/discordBot/features/welfareCommands.js`

## Decisions Made
Updated the `POST /api/admin/universities/:uni_id/roles` endpoint to accept `is_president` so platform admins can grant this role programmatically, as it cannot be obtained simply by naming a role "president" anymore. Also relaxed the hardcoded guard in committee.js that prevented renaming the president role, so it now uses the boolean `is_president` column to identify the role being protected.