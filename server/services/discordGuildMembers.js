/**
 * Discord guild member lookups for committee tooling.
 *
 * Resolves which guild a trial runs in, loads (and briefly caches) the full
 * member list, and filters it by name and role so committee members can add
 * Discord users to trials without them having a platform account.
 */

const FULL_FETCH_TTL_MS = 60_000;
const lastFullFetch = new Map();

/**
 * Resolve the guild a trial runs in, mirroring the trial automation priority:
 * trial override, then university default guild, then main linked guild.
 */
export async function resolveTrialGuildId(db, uniId, trialSessionId) {
  const result = await db.query(
    `SELECT COALESCE(ts.discord_guild_id, u.discord_default_guild_id, u.discord_guild_id) AS guild_id
     FROM TrialSession ts
     JOIN University u ON u.uni_id = ts.uni_id
     WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
    [trialSessionId, uniId]
  );
  return result.rows[0]?.guild_id || null;
}

export function getGuild(botClient, guildId) {
  if (!botClient || !guildId) return null;
  return botClient.guilds?.cache?.get(guildId) || null;
}

/**
 * Return the guild's member collection, refreshing from the gateway at most
 * once per TTL window. Falls back to the cached collection if the fetch fails.
 */
export async function loadGuildMembers(guild, now = Date.now()) {
  const last = lastFullFetch.get(guild.id) || 0;
  if (now - last > FULL_FETCH_TTL_MS) {
    try {
      await guild.members.fetch();
      lastFullFetch.set(guild.id, now);
    } catch {
      // Gateway member chunking can time out on large guilds; serve what is cached.
    }
  }
  return guild.members.cache;
}

export function listGuildRoles(guild) {
  const roles = [];
  for (const [, role] of guild.roles.cache) {
    if (role.name === '@everyone' || role.managed) continue;
    roles.push({ id: role.id, name: role.name, color: role.hexColor, position: role.position });
  }
  return roles.sort((a, b) => b.position - a.position);
}

export function serialiseMember(member) {
  return {
    id: member.id,
    username: member.user.username,
    display_name: member.displayName || member.user.globalName || member.user.username,
    avatar_url: member.displayAvatarURL({ size: 64 }),
  };
}

/**
 * Filter guild members by a case-insensitive name query and/or a role.
 * Bots are always excluded. Results are sorted by display name.
 */
export function filterMembers(members, { query = '', roleId = null, limit = 50 } = {}) {
  const needle = query.trim().toLowerCase();
  const matched = [];

  for (const [, member] of members) {
    if (member.user?.bot) continue;
    if (roleId && !member.roles?.cache?.has(roleId)) continue;
    if (needle) {
      const names = [member.displayName, member.user.username, member.user.globalName]
        .filter(Boolean)
        .map(n => n.toLowerCase());
      if (!names.some(n => n.includes(needle))) continue;
    }
    matched.push(member);
  }

  matched.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  return {
    members: matched.slice(0, limit).map(serialiseMember),
    total: matched.length,
  };
}

export async function fetchGuildMember(guild, discordUserId) {
  return guild.members.fetch(discordUserId).catch(() => null);
}
