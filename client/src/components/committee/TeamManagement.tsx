import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import { GameBadge, GameSelect, type GameOption } from '../shared/GameBadge';
import TeamCategoriesManager from './TeamCategoriesManager';
import * as committeeService from '../../services/committeeService';
import type { TeamPendingInvite, DiscordRole, GameDiscordServer } from '../../services/committeeService';
import * as publicService from '../../services/publicService';

interface Team {
  team_id: number;
  team_name: string;
  team_type: string;
  team_rating: string | null;
  game_id: number;
  game_name: string;
  captain_id: number | null;
  captain_name: string | null;
  captain_username: string | null;
  player_count: number;
  nse_link: string | null;
  nuel_link: string | null;
  is_casual: boolean;
  discord_role_id: string | null;
  discord_role_guild_id: string | null;
  scrim_channel_id: string | null;
  scrim_notifications: { open_requests: boolean; incoming_challenges: boolean } | null;
}

interface TeamManagementProps {
  uniId: number;
  selectedRoleId?: number | null;
}

const TeamManagement = ({ uniId, selectedRoleId }: TeamManagementProps) => {
  const [activeSubTab, setActiveSubTab] = useState<'teams' | 'categories'>('teams');
  const [teams, setTeams] = useState<Team[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedGame, setSelectedGame] = useState<number | null>(null);
  const [games, setGames] = useState<GameOption[]>([]);
  const [canManageAll, setCanManageAll] = useState(false);
  const [managedGameIds, setManagedGameIds] = useState<number[] | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [gameServers, setGameServers] = useState<GameDiscordServer[]>([]);

  useEffect(() => {
    fetchGamesAndTeams();
  }, [uniId, selectedRoleId]);

  const fetchGamesAndTeams = async () => {
    try {
      const roleParam = selectedRoleId ? `role_id=${selectedRoleId}` : undefined;
      const [gamesData, teamsData, gameServersData] = await Promise.all([
        publicService.getGames(),
        committeeService.getCommitteeTeams(uniId, roleParam),
        committeeService.getGameDiscordServers(uniId).catch(() => ({ servers: [] })),
      ]);

      setGames(gamesData.games as unknown as GameOption[]);
      setTeams(teamsData.teams as unknown as Team[]);
      setCanManageAll((teamsData as unknown as { canManageAll?: boolean }).canManageAll ?? false);
      setManagedGameIds((teamsData as unknown as { managed_game_ids?: number[] }).managed_game_ids ?? null);
      setGameServers(gameServersData.servers);
    } catch {
      // Error is non-critical - list stays empty
    } finally {
      setIsLoading(false);
    }
  };

  // Games this user can create teams for
  const creatableGames = canManageAll
    ? games
    : games.filter(g => managedGameIds?.includes(g.game_id));

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div
          className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
          style={{ borderColor: homeTheme.accents.primary }}
        ></div>
      </div>
    );
  }

  const filteredTeams = selectedGame
    ? teams.filter(t => t.game_id === selectedGame)
    : teams;

  // Group teams by game
  const teamsByGame = filteredTeams.reduce((acc, team) => {
    if (!acc[team.game_name]) {
      acc[team.game_name] = [];
    }
    acc[team.game_name].push(team);
    return acc;
  }, {} as Record<string, Team[]>);

  return (
    <div>
      {/* Sub-tab switcher */}
      <div className="flex gap-1 mb-5 p-1 rounded-lg w-fit"
        style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}33` }}>
        {(['teams', 'categories'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveSubTab(tab)}
            className="px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize"
            style={activeSubTab === tab ? {
              background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
              color: '#fff',
            } : {
              color: homeTheme.text.muted,
            }}
          >
            {tab === 'teams' ? 'Teams' : 'Categories'}
          </button>
        ))}
      </div>

      {activeSubTab === 'categories' && (
        <TeamCategoriesManager uniId={uniId} />
      )}

      {activeSubTab === 'teams' && <div>
      {/* Header with Filter + Create */}
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
            {teams.length} total {teams.length === 1 ? 'team' : 'teams'}
          </p>
          {creatableGames.length > 0 && (
            <button
              data-walkthrough="teams-create-btn"
              onClick={() => setShowCreateForm(v => !v)}
              className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
              style={{
                backgroundColor: showCreateForm ? `${homeTheme.accents.primary}33` : `${homeTheme.accents.primary}22`,
                color: homeTheme.accents.primary,
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = showCreateForm ? `${homeTheme.accents.primary}33` : `${homeTheme.accents.primary}22`; }}
            >
              {showCreateForm ? 'Cancel' : '+ Create Team'}
            </button>
          )}
        </div>

        {/* Game Filter */}
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
            Filter:
          </label>
          <GameSelect
            games={games}
            value={selectedGame ?? ''}
            onChange={id => setSelectedGame(id ? parseInt(id) : null)}
            placeholder="All Games"
            className="w-48"
            style={{
              '--gs-bg': homeTheme.background.secondary,
              '--gs-border': `${homeTheme.accents.primary}33`,
              '--gs-text': homeTheme.text.primary,
              '--gs-muted': homeTheme.text.muted,
            } as React.CSSProperties}
          />
        </div>
      </div>

      {/* Create Team Form */}
      {showCreateForm && creatableGames.length > 0 && (
        <CreateTeamForm
          uniId={uniId}
          games={creatableGames}
          onSuccess={() => { setShowCreateForm(false); fetchGamesAndTeams(); }}
          onCancel={() => setShowCreateForm(false)}
        />
      )}

      {/* Teams by Game */}
      {Object.keys(teamsByGame).length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.muted }}>No teams found</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(teamsByGame).map(([gameName, gameTeams]) => {
            const gameObj = games.find(g => g.game_name === gameName);
            return (
            <div key={gameName}>
              <h3 className="text-lg font-bold mb-3 flex items-center gap-2" style={{ color: homeTheme.text.primary }}>
                {gameObj
                  ? <GameBadge game={gameObj} size="md" />
                  : gameName}
                <span className="text-sm font-normal opacity-60">({gameTeams.length})</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {gameTeams.map((team) => (
                  <TeamCard
                    key={team.team_id}
                    team={team}
                    onUpdate={fetchGamesAndTeams}
                    uniId={uniId}
                    gameServer={gameServers.find(gs => gs.game_id === team.game_id) ?? null}
                  />
                ))}
              </div>
            </div>
          );
          })}
        </div>
      )}
      </div>}
    </div>
  );
};

interface Player {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  joined_at: string;
  days_on_team: number;
  player_role: string | null;
}

interface TeamCardProps {
  team: Team;
  onUpdate: () => void;
  uniId: number;
  gameServer: GameDiscordServer | null;
}

const TeamCard = ({ team, onUpdate, uniId, gameServer }: TeamCardProps) => {
  const dialog = useDialog();
  const [isEditing, setIsEditing] = useState(false);
  const [newName, setNewName] = useState(team.team_name);
  const [newNseLink, setNewNseLink] = useState(team.nse_link || '');
  const [newNuelLink, setNewNuelLink] = useState(team.nuel_link || '');
  const [saving, setSaving] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [editingRoleFor, setEditingRoleFor] = useState<number | null>(null);
  const [newRole, setNewRole] = useState('');

  // Discord role (main server)
  const [discordRoles, setDiscordRoles] = useState<DiscordRole[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [selectedDiscordRoleId, setSelectedDiscordRoleId] = useState<string | null>(team.discord_role_id);
  const [selectedDiscordRoleGuildId, setSelectedDiscordRoleGuildId] = useState<string | null>(team.discord_role_guild_id);
  const [savingDiscordRole, setSavingDiscordRole] = useState(false);

  // Game server roles + scrim channel
  const [gameServerRoles, setGameServerRoles] = useState<DiscordRole[]>([]);
  const [gameServerGuildId, setGameServerGuildId] = useState<string | null>(null);
  const [gameServerGuildName, setGameServerGuildName] = useState<string | null>(null);
  const [loadingGameRoles, setLoadingGameRoles] = useState(false);
  const [gameServerTextChannels, setGameServerTextChannels] = useState<{ id: string; name: string; categoryName?: string | null }[]>([]);
  const [loadingGameChannels, setLoadingGameChannels] = useState(false);
  const [mainServerTextChannels, setMainServerTextChannels] = useState<{ id: string; name: string; categoryName?: string | null }[]>([]);
  const [loadingMainChannels, setLoadingMainChannels] = useState(false);
  const [selectedScrimChannelId, setSelectedScrimChannelId] = useState<string | null>(team.scrim_channel_id);
  const [savingScrimChannel, setSavingScrimChannel] = useState(false);

  // Scrim notification config
  const [scrimNotifications, setScrimNotifications] = useState<{ open_requests: boolean; incoming_challenges: boolean }>(
    team.scrim_notifications ?? { open_requests: true, incoming_challenges: true }
  );
  const [savingScrimNotifications, setSavingScrimNotifications] = useState(false);

  // Pending invites
  const [pendingInvites, setPendingInvites] = useState<TeamPendingInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [newInviteUsername, setNewInviteUsername] = useState('');
  const [addingInvite, setAddingInvite] = useState(false);
  const [showInviteInput, setShowInviteInput] = useState(false);

  // Invite copy
  const [copied, setCopied] = useState(false);

  const fetchPlayers = async () => {
    setLoadingPlayers(true);
    try {
      const data = await committeeService.getTeamPlayers(uniId, team.team_id);
      setPlayers(data.players as unknown as Player[]);
    } catch {
      // Non-critical
    } finally {
      setLoadingPlayers(false);
    }
  };

  const fetchMainServerChannels = async () => {
    setLoadingMainChannels(true);
    try {
      const data = await committeeService.getDiscordChannels(uniId);
      setMainServerTextChannels(
        (data.textChannels || []).map(c => ({ id: c.id, name: c.name, categoryName: c.categoryName }))
      );
    } catch {
      // Main server not linked or bot unavailable
    } finally {
      setLoadingMainChannels(false);
    }
  };

  const handleExpand = () => {
    if (!isExpanded) {
      fetchPlayers();
      fetchPendingInvites();
      fetchDiscordRoles();
      fetchMainServerChannels();
      if (gameServer) {
        fetchGameServerRoles();
        fetchGameServerChannels();
      }
    }
    setIsExpanded(!isExpanded);
  };

  const handleSaveName = async () => {
    if (!newName.trim()) {
      setIsEditing(false);
      return;
    }

    setSaving(true);
    try {
      await committeeService.updateTeam(uniId, team.team_id, {
        team_name: newName.trim(),
        nse_link: newNseLink.trim() || null,
        nuel_link: newNuelLink.trim() || null,
      } as Parameters<typeof committeeService.updateTeam>[2]);
      onUpdate();
      setIsEditing(false);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update team name', variant: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const handleSetCaptain = async (userId: number | null) => {
    try {
      if (userId === null) return;
      await committeeService.setTeamCaptain(uniId, team.team_id, userId);
      onUpdate();
      fetchPlayers();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update captain', variant: 'danger' });
    }
  };

  const handleRemovePlayer = async (userId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to remove this player from the team?', variant: 'warning' });
    if (!ok) return;

    try {
      await committeeService.removeTeamPlayer(uniId, team.team_id, userId);
      fetchPlayers();
      onUpdate();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to remove player', variant: 'danger' });
    }
  };

  const handleUpdateRole = async (userId: number, role: string) => {
    try {
      await committeeService.updateTeamPlayerRole(uniId, team.team_id, userId, role || null);
      setEditingRoleFor(null);
      setNewRole('');
      fetchPlayers();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update player role', variant: 'danger' });
    }
  };

  const fetchDiscordRoles = async () => {
    if (discordRoles.length > 0) return;
    setLoadingRoles(true);
    try {
      const data = await committeeService.getDiscordRoles(uniId);
      setDiscordRoles(data.roles);
    } catch {
      // Discord not linked or bot unavailable — roles list stays empty
    } finally {
      setLoadingRoles(false);
    }
  };

  const fetchGameServerRoles = async () => {
    if (!gameServer) return;
    setLoadingGameRoles(true);
    try {
      const data = await committeeService.getGameDiscordRoles(uniId, gameServer.game_id);
      setGameServerRoles(data.roles);
      setGameServerGuildId(data.guild_id);
      setGameServerGuildName(data.guild_name);
    } catch {
      // Game server not accessible
    } finally {
      setLoadingGameRoles(false);
    }
  };

  const fetchGameServerChannels = async () => {
    if (!gameServer) return;
    setLoadingGameChannels(true);
    try {
      const data = await committeeService.getGameDiscordChannels(uniId, gameServer.game_id);
      setGameServerTextChannels(
        (data.textChannels || []).map(c => ({ id: c.id, name: c.name, categoryName: c.categoryName }))
      );
    } catch {
      // Game server not accessible
    } finally {
      setLoadingGameChannels(false);
    }
  };

  const handleSaveDiscordRole = async (roleId: string | null, guildId: string | null) => {
    setSavingDiscordRole(true);
    try {
      await committeeService.setTeamDiscordRole(uniId, team.team_id, roleId, guildId);
      setSelectedDiscordRoleId(roleId);
      setSelectedDiscordRoleGuildId(guildId);
      onUpdate();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update Discord role', variant: 'danger' });
    } finally {
      setSavingDiscordRole(false);
    }
  };

  const handleSaveScrimChannel = async (channelId: string | null) => {
    setSavingScrimChannel(true);
    try {
      await committeeService.setTeamScrimChannel(uniId, team.team_id, channelId);
      setSelectedScrimChannelId(channelId);
      onUpdate();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update scrim channel', variant: 'danger' });
    } finally {
      setSavingScrimChannel(false);
    }
  };

  const handleSaveScrimNotifications = async (notifications: { open_requests: boolean; incoming_challenges: boolean }) => {
    setSavingScrimNotifications(true);
    try {
      await committeeService.setTeamScrimNotifications(uniId, team.team_id, notifications);
      setScrimNotifications(notifications);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update scrim notifications', variant: 'danger' });
    } finally {
      setSavingScrimNotifications(false);
    }
  };

  const fetchPendingInvites = async () => {
    setLoadingInvites(true);
    try {
      const data = await committeeService.getTeamPendingInvites(uniId, team.team_id);
      setPendingInvites(data.invites);
    } catch {
      // Non-critical
    } finally {
      setLoadingInvites(false);
    }
  };

  const handleAddInvite = async () => {
    const username = newInviteUsername.trim();
    if (!username) return;
    setAddingInvite(true);
    try {
      const result = await committeeService.addTeamPendingInvite(uniId, team.team_id, username);
      setNewInviteUsername('');
      setShowInviteInput(false);
      if (result.direct_add) {
        await dialog.alert({ message: `${username} already has an account and has been added directly to the team.`, variant: 'info' });
        fetchPlayers();
        onUpdate();
      } else {
        fetchPendingInvites();
      }
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to add invite', variant: 'danger' });
    } finally {
      setAddingInvite(false);
    }
  };

  const handleRemoveInvite = async (inviteId: number) => {
    const ok = await dialog.confirm({ message: 'Remove this pending invite?', variant: 'warning' });
    if (!ok) return;
    try {
      await committeeService.removeTeamPendingInvite(uniId, team.team_id, inviteId);
      setPendingInvites(prev => prev.filter(i => i.id !== inviteId));
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to remove invite', variant: 'danger' });
    }
  };

  const handleCopyInviteLink = () => {
    const url = `${window.location.origin}/team/${team.team_id}`;
    const msg = `Join our team — ${team.team_name}!\nSign up at ${url} with your Discord account. If you're pre-invited, you'll be added automatically.`;
    navigator.clipboard.writeText(msg).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div
      className="rounded-xl border p-5 transition-all duration-200 hover:shadow-md"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
    >
      {/* Team Name */}
      {isEditing ? (
        <div className="mb-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveName();
              if (e.key === 'Escape') {
                setNewName(team.team_name);
                setNewNseLink(team.nse_link || '');
                setNewNuelLink(team.nuel_link || '');
                setIsEditing(false);
              }
            }}
            className="w-full px-3 py-2 rounded-lg border outline-none text-lg font-bold"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
            autoFocus
            disabled={saving}
          />
          <input
            type="url"
            value={newNseLink}
            onChange={(e) => setNewNseLink(e.target.value)}
            placeholder="NSE link (optional)"
            className="w-full mt-2 px-3 py-2 rounded-lg border outline-none text-sm"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
            disabled={saving}
          />
          <input
            type="url"
            value={newNuelLink}
            onChange={(e) => setNewNuelLink(e.target.value)}
            placeholder="NUEL link (optional)"
            className="w-full mt-2 px-3 py-2 rounded-lg border outline-none text-sm"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
            disabled={saving}
          />
          <div className="flex gap-2 mt-2">
            <button
              onClick={handleSaveName}
              disabled={saving}
              className="flex-1 px-3 py-1 rounded text-sm font-medium"
              style={{
                backgroundColor: `${homeTheme.accents.primary}22`,
                color: homeTheme.accents.primary,
              }}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
            <button
              onClick={() => {
                setNewName(team.team_name);
                setNewNseLink(team.nse_link || '');
                setNewNuelLink(team.nuel_link || '');
                setIsEditing(false);
              }}
              disabled={saving}
              className="px-3 py-1 rounded text-sm font-medium"
              style={{
                backgroundColor: `${homeTheme.accents.primary}11`,
                color: homeTheme.text.secondary,
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1">
            <h4 className="text-lg font-bold">
              <Link
                to={`/team/${team.team_id}`}
                className="hover:underline"
                style={{ color: homeTheme.accents.primary }}
              >
                {team.team_name}
              </Link>
            </h4>
            <div className="flex gap-2 mt-1">
              <span
                className="text-xs px-2 py-1 rounded"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}11`,
                  color: homeTheme.text.secondary,
                }}
              >
                {team.team_type}
              </span>
              {team.team_rating && (
                <span
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    backgroundColor: `${homeTheme.accents.secondary}11`,
                    color: homeTheme.accents.secondary,
                  }}
                >
                  {team.team_rating}
                </span>
              )}
              {team.is_casual && (
                <span
                  className="text-xs px-2 py-1 rounded font-medium"
                  style={{
                    backgroundColor: '#f59e0b22',
                    color: '#fbbf24',
                  }}
                >
                  Casual
                </span>
              )}
            </div>
          </div>
          <button
            onClick={() => setIsEditing(true)}
            className="p-2 rounded-lg transition-colors"
            style={{
              backgroundColor: 'transparent',
              color: homeTheme.text.muted,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
              e.currentTarget.style.color = homeTheme.accents.primary;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = homeTheme.text.muted;
            }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
          </button>
        </div>
      )}

      {/* Captain */}
      <div className="mb-3">
        <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
          Captain
        </p>
        {team.captain_name ? (
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
              {team.captain_name}
            </p>
            <p className="text-xs" style={{ color: homeTheme.text.secondary }}>
              @{team.captain_username}
            </p>
          </div>
        ) : (
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            No captain assigned
          </p>
        )}
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 mb-3">
        <div>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Players
          </p>
          <p className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
            {team.player_count}
          </p>
        </div>
      </div>

      {/* Links */}
      {(team.nse_link || team.nuel_link) && (
        <div className="flex gap-2 mb-3">
          {team.nse_link && (
            <a
              href={team.nse_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center px-2 py-1 rounded hover:opacity-80 transition-opacity"
              style={{ backgroundColor: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}
              title="View on NSE"
            >
              <img src="/public/nse_sharing.png" alt="NSE" className="h-4 w-auto" />
            </a>
          )}
          {team.nuel_link && (
            <a
              href={team.nuel_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center px-2 py-1 rounded hover:opacity-80 transition-opacity"
              style={{ backgroundColor: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)' }}
              title="View on NUEL"
            >
              <img src="/public/nuel.png" alt="NUEL" className="h-4 w-auto" />
            </a>
          )}
        </div>
      )}

      {/* Copy Invite + Expand */}
      <div className="flex gap-2">
        <button
          onClick={handleCopyInviteLink}
          className="flex-1 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: copied ? `${homeTheme.accents.secondary}22` : `${homeTheme.accents.primary}11`,
            color: copied ? homeTheme.accents.secondary : homeTheme.accents.primary,
          }}
          onMouseEnter={(e) => { if (!copied) e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
          onMouseLeave={(e) => { if (!copied) e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`; }}
          title="Copy team invite message to clipboard"
        >
          {copied ? (
            <>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Copied!
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              Copy Invite
            </>
          )}
        </button>
        <button
          onClick={handleExpand}
          className="flex-1 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{
            backgroundColor: `${homeTheme.accents.primary}11`,
            color: homeTheme.accents.primary,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`; }}
        >
          {isExpanded ? 'Hide Roster' : 'View Roster'}
        </button>
      </div>

      {/* Expanded Roster Section */}
      {isExpanded && (
        <div className="mt-4 pt-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          {loadingPlayers ? (
            <div className="text-center py-4">
              <div
                className="inline-block animate-spin rounded-full h-6 w-6 border-b-2"
                style={{ borderColor: homeTheme.accents.primary }}
              ></div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-3">
                <h5 className="font-bold text-sm" style={{ color: homeTheme.text.primary }}>
                  Roster ({players.length})
                </h5>
                <button
                  onClick={() => setShowAddPlayer(true)}
                  className="text-xs px-3 py-1 rounded-lg font-medium transition-colors"
                  style={{
                    backgroundColor: `${homeTheme.accents.secondary}22`,
                    color: homeTheme.accents.secondary,
                  }}
                >
                  + Add Player
                </button>
              </div>

              <AddPlayerModal
                isOpen={showAddPlayer}
                uniId={uniId}
                teamId={team.team_id}
                onSuccess={() => { fetchPlayers(); onUpdate(); }}
                onClose={() => setShowAddPlayer(false)}
              />

              {players.length === 0 ? (
                <p className="text-sm text-center py-4" style={{ color: homeTheme.text.muted }}>
                  No players on this team yet
                </p>
              ) : (
                <div className="space-y-2">
                  {players.map((player) => (
                    <div
                      key={player.user_id}
                      className="p-3 rounded-lg"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        border: `1px solid ${homeTheme.accents.primary}11`,
                      }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                            {player.display_name}
                          </p>
                          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                            @{player.username}
                            {player.user_id === team.captain_id && (
                              <span
                                className="ml-2 px-2 py-0.5 rounded text-xs font-semibold"
                                style={{
                                  backgroundColor: `${homeTheme.accents.secondary}22`,
                                  color: homeTheme.accents.secondary,
                                }}
                              >
                                Captain
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {player.user_id !== team.captain_id && (
                            <button
                              onClick={() => handleSetCaptain(player.user_id)}
                              className="text-xs px-2 py-1 rounded transition-colors"
                              style={{
                                backgroundColor: `${homeTheme.accents.secondary}11`,
                                color: homeTheme.accents.secondary,
                              }}
                            >
                              Make Captain
                            </button>
                          )}
                          <button
                            onClick={() => handleRemovePlayer(player.user_id)}
                            disabled={player.user_id === team.captain_id}
                            title={player.user_id === team.captain_id ? 'Assign a new captain before removing' : undefined}
                            className="text-xs px-2 py-1 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: 'rgba(239, 68, 68, 0.1)',
                              color: '#ef4444',
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {/* Player Role */}
                      {editingRoleFor === player.user_id ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newRole}
                            onChange={(e) => setNewRole(e.target.value)}
                            placeholder="Role (e.g., Tank, DPS, Support)"
                            className="flex-1 px-2 py-1 rounded text-xs outline-none"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                              border: `1px solid ${homeTheme.accents.primary}33`,
                            }}
                            autoFocus
                          />
                          <button
                            onClick={() => handleUpdateRole(player.user_id, newRole)}
                            className="text-xs px-2 py-1 rounded"
                            style={{
                              backgroundColor: `${homeTheme.accents.primary}22`,
                              color: homeTheme.accents.primary,
                            }}
                          >
                            Save
                          </button>
                          <button
                            onClick={() => {
                              setEditingRoleFor(null);
                              setNewRole('');
                            }}
                            className="text-xs px-2 py-1 rounded"
                            style={{
                              backgroundColor: `${homeTheme.accents.primary}11`,
                              color: homeTheme.text.secondary,
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                            Role:
                          </span>
                          {player.player_role ? (
                            <span
                              className="text-xs px-2 py-0.5 rounded font-medium"
                              style={{
                                backgroundColor: `${homeTheme.accents.primary}11`,
                                color: homeTheme.accents.primary,
                              }}
                            >
                              {player.player_role}
                            </span>
                          ) : (
                            <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                              No role assigned
                            </span>
                          )}
                          <button
                            onClick={() => {
                              setEditingRoleFor(player.user_id);
                              setNewRole(player.player_role || '');
                            }}
                            className="text-xs px-2 py-0.5 rounded transition-colors"
                            style={{
                              backgroundColor: `${homeTheme.accents.primary}11`,
                              color: homeTheme.accents.primary,
                            }}
                          >
                            Edit
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* ── Discord Role Picker ──────────────────────────── */}
              <div className="mt-4 pt-4 border-t overflow-hidden" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <h5 className="font-bold text-sm mb-2 flex items-center gap-2" style={{ color: homeTheme.text.primary }}>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2' }}>
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/>
                  </svg>
                  Discord Role
                </h5>
                <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
                  Members who gain this Discord role will be auto-added to the team; losing it will remove them.
                  {gameServer && ' Roles from both the main server and the game server are shown.'}
                </p>
                {(loadingRoles || loadingGameRoles) ? (
                  <div className="flex items-center gap-2 text-xs" style={{ color: homeTheme.text.muted }}>
                    <div className="animate-spin rounded-full h-3 w-3 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
                    Loading roles...
                  </div>
                ) : (discordRoles.length === 0 && gameServerRoles.length === 0) ? (
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                    No Discord server linked, or bot unavailable.
                  </p>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <select
                      value={selectedDiscordRoleId ?? ''}
                      onChange={e => {
                        const roleId = e.target.value || null;
                        // Determine which guild the selected role is from
                        const isGameRole = gameServerRoles.some(r => r.id === roleId);
                        const guildId = isGameRole ? (gameServerGuildId || null) : null;
                        handleSaveDiscordRole(roleId, guildId);
                      }}
                      disabled={savingDiscordRole}
                      className="flex-1 min-w-0 w-full px-2 py-1.5 rounded-lg border outline-none text-sm"
                      style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                    >
                      <option value="">No role linked</option>
                      {discordRoles.length > 0 && (
                        <optgroup label="Main Server">
                          {discordRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </optgroup>
                      )}
                      {gameServerRoles.length > 0 && (
                        <optgroup label={`${team.game_name} Server${gameServerGuildName ? ` — ${gameServerGuildName}` : ''}`}>
                          {gameServerRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </optgroup>
                      )}
                    </select>
                    {savingDiscordRole && (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
                    )}
                    {selectedDiscordRoleId && (
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: [...discordRoles, ...gameServerRoles].find(r => r.id === selectedDiscordRoleId)?.color || '#888' }}
                      />
                    )}
                  </div>
                )}
                {selectedDiscordRoleGuildId && gameServerGuildName && (
                  <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                    Role is from: {gameServerGuildName}
                  </p>
                )}
              </div>

              {/* ── Scrim Request Channel ────────────────────────── */}
              {(gameServer || mainServerTextChannels.length > 0 || loadingMainChannels) && (
                <div className="mt-4 pt-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                  <h5 className="font-bold text-sm mb-1" style={{ color: homeTheme.text.primary }}>Scrim Request Channel</h5>
                  <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
                    The bot will post scrim notifications here. Choose a channel from the game server or the main server.
                  </p>
                  {(loadingGameChannels || loadingMainChannels) ? (
                    <div className="flex items-center gap-2 text-xs" style={{ color: homeTheme.text.muted }}>
                      <div className="animate-spin rounded-full h-3 w-3 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
                      Loading channels...
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <select
                          value={selectedScrimChannelId ?? ''}
                          onChange={e => handleSaveScrimChannel(e.target.value || null)}
                          disabled={savingScrimChannel}
                          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border outline-none text-sm"
                          style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                        >
                          <option value="">No channel set</option>
                          {gameServerTextChannels.length > 0 && (
                            <optgroup label={`${team.game_name} Server${gameServerGuildName ? ` — ${gameServerGuildName}` : ''}`}>
                              {gameServerTextChannels.map(c => (
                                <option key={c.id} value={c.id}>
                                  {c.categoryName ? `${c.categoryName} / #${c.name}` : `#${c.name}`}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {mainServerTextChannels.length > 0 && (
                            <optgroup label="Main Server">
                              {mainServerTextChannels.map(c => (
                                <option key={c.id} value={c.id}>
                                  {c.categoryName ? `${c.categoryName} / #${c.name}` : `#${c.name}`}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                        {savingScrimChannel && (
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 shrink-0" style={{ borderColor: homeTheme.accents.primary }} />
                        )}
                      </div>
                      {!gameServer && (
                        <p className="text-xs mt-1.5" style={{ color: homeTheme.text.muted }}>
                          Link a {team.game_name} game server in Discord Settings to also pick channels from that server.
                        </p>
                      )}
                      {/* Notification config */}
                      <div className="mt-3">
                        <p className="text-xs font-semibold mb-1.5" style={{ color: homeTheme.text.primary }}>Notify on:</p>
                        <div className="flex flex-col gap-1.5">
                          {([
                            { key: 'open_requests', label: 'Open scrim requests' },
                            { key: 'incoming_challenges', label: 'Incoming challenges only' },
                          ] as const).map(({ key, label }) => (
                            <label key={key} className="flex items-center gap-2 cursor-pointer select-none" style={{ minHeight: '44px' }}>
                              <input
                                type="checkbox"
                                checked={scrimNotifications[key]}
                                onChange={e => {
                                  const updated = { ...scrimNotifications, [key]: e.target.checked };
                                  setScrimNotifications(updated);
                                  handleSaveScrimNotifications(updated);
                                }}
                                disabled={savingScrimNotifications}
                                className="rounded"
                                style={{ width: '16px', height: '16px', accentColor: homeTheme.accents.primary, cursor: 'pointer' }}
                              />
                              <span className="text-sm" style={{ color: homeTheme.text.secondary }}>{label}</span>
                              {savingScrimNotifications && (
                                <div className="animate-spin rounded-full h-3 w-3 border-b-2 ml-1" style={{ borderColor: homeTheme.accents.primary }} />
                              )}
                            </label>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ── Pending Invites ──────────────────────────────── */}
              <div className="mt-4 pt-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <div className="flex items-center justify-between mb-1">
                  <h5 className="font-bold text-sm" style={{ color: homeTheme.text.primary }}>
                    Pending Invites
                  </h5>
                  <button
                    onClick={() => setShowInviteInput(v => !v)}
                    className="text-xs px-3 py-1 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: showInviteInput ? `${homeTheme.accents.primary}33` : `${homeTheme.accents.primary}22`,
                      color: homeTheme.accents.primary,
                    }}
                  >
                    {showInviteInput ? 'Cancel' : '+ Add'}
                  </button>
                </div>
                <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
                  Members haven't signed up yet? Add their Discord username (not display name) and they'll be added automatically when they sign up.
                </p>

                {showInviteInput && (
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      value={newInviteUsername}
                      onChange={e => setNewInviteUsername(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleAddInvite()}
                      placeholder="Discord username, e.g. sneaky (not display name)"
                      autoFocus
                      style={{
                        fontSize: '16px',
                        backgroundColor: homeTheme.background.primary,
                        borderColor: `${homeTheme.accents.primary}33`,
                        color: homeTheme.text.primary,
                        border: `1px solid ${homeTheme.accents.primary}33`,
                      }}
                      className="flex-1 px-3 py-1.5 rounded-lg outline-none text-sm"
                    />
                    <button
                      onClick={handleAddInvite}
                      disabled={addingInvite || !newInviteUsername.trim()}
                      className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                      style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' }}
                    >
                      {addingInvite ? '...' : 'Add'}
                    </button>
                  </div>
                )}

                {loadingInvites ? (
                  <div className="flex items-center gap-2 text-xs" style={{ color: homeTheme.text.muted }}>
                    <div className="animate-spin rounded-full h-3 w-3 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
                  </div>
                ) : pendingInvites.length === 0 ? (
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>No pending invites</p>
                ) : (
                  <div className="space-y-1">
                    {pendingInvites.map(invite => (
                      <div
                        key={invite.id}
                        className="flex items-center justify-between px-3 py-2 rounded-lg"
                        style={{ backgroundColor: homeTheme.background.primary, border: `1px solid ${homeTheme.accents.primary}11` }}
                      >
                        <div>
                          <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                            {invite.discord_username}
                          </p>
                          {invite.invited_by_name && (
                            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                              Invited by {invite.invited_by_name}
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() => handleRemoveInvite(invite.id)}
                          className="text-xs px-2 py-1 rounded transition-colors"
                          style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444' }}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface CreateTeamFormProps {
  uniId: number;
  games: GameOption[];
  onSuccess: () => void;
  onCancel: () => void;
}

const CreateTeamForm = ({ uniId, games, onSuccess, onCancel }: CreateTeamFormProps) => {
  const dialog = useDialog();
  const [teamName, setTeamName] = useState('');
  const [gameId, setGameId] = useState<number | ''>(games.length === 1 ? games[0].game_id : '');
  const [teamType, setTeamType] = useState('student');
  const [isCasual, setIsCasual] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!teamName.trim() || !gameId) return;
    setSubmitting(true);
    try {
      await committeeService.createTeam(uniId, {
        team_name: teamName.trim(),
        game_id: gameId as number,
        team_type: teamType,
        is_casual: isCasual,
      } as Parameters<typeof committeeService.createTeam>[1]);
      onSuccess();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to create team', variant: 'danger' });
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = 'w-full px-3 py-2 rounded-lg border outline-none text-sm';
  const inputStyle = {
    backgroundColor: homeTheme.background.secondary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  return (
    <div data-walkthrough="teams-create-form" className="mb-6 rounded-xl border p-5 space-y-4"
      style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33` }}>
      <h4 className="font-semibold text-sm" style={{ color: homeTheme.text.primary }}>New Team</h4>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Team Name */}
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Team Name *</label>
          <input
            className={inputCls}
            style={inputStyle}
            value={teamName}
            onChange={e => setTeamName(e.target.value)}
            placeholder="e.g. Portsmouth Valorant A"
            onKeyDown={e => e.key === 'Enter' && handleSubmit()}
          />
        </div>

        {/* Game */}
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Game *</label>
          <GameSelect
            games={games}
            value={gameId}
            onChange={id => setGameId(id ? parseInt(id) : '')}
            placeholder="Select game..."
            style={{
              '--gs-bg': homeTheme.background.primary,
              '--gs-border': `${homeTheme.accents.primary}33`,
              '--gs-text': homeTheme.text.primary,
              '--gs-muted': homeTheme.text.muted,
            } as React.CSSProperties}
          />
        </div>

        {/* Team Type */}
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Team Type</label>
          <select
            className={inputCls}
            style={{ ...inputStyle, backgroundColor: homeTheme.background.primary }}
            value={teamType}
            onChange={e => setTeamType(e.target.value)}
          >
            {[['student', 'Student'], ['alumni', 'Alumni']].map(([val, label]) => (
              <option key={val} value={val} style={{ backgroundColor: homeTheme.background.primary }}>{label}</option>
            ))}
          </select>
        </div>

        {/* Casual toggle */}
        <div className="flex items-center gap-3 pt-5">
          <label
            className="flex items-center gap-2.5 cursor-pointer select-none"
            onClick={() => setIsCasual(v => !v)}
          >
            <div className="w-9 h-5 rounded-full transition-colors relative shrink-0"
              style={{ backgroundColor: isCasual ? homeTheme.accents.primary : 'rgba(255,255,255,0.15)' }}>
              <div className="absolute top-0.5 transition-all w-4 h-4 rounded-full bg-white shadow"
                style={{ left: isCasual ? '18px' : '2px' }} />
            </div>
            <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Mark as Casual</span>
          </label>
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <button
          onClick={handleSubmit}
          disabled={submitting || !teamName.trim() || !gameId}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50 transition-opacity"
          style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
        >
          {submitting ? 'Creating...' : 'Create Team'}
        </button>
        <button
          onClick={onCancel}
          className="px-4 py-2 rounded-lg text-sm border transition-colors"
          style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

interface AddPlayerModalProps {
  isOpen: boolean;
  uniId: number;
  teamId: number;
  onSuccess: () => void;
  onClose: () => void;
}

interface UniversityMember {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

const AddPlayerModal = ({ isOpen, uniId, teamId, onSuccess, onClose }: AddPlayerModalProps) => {
  const dialog = useDialog();
  const [users, setUsers] = useState<UniversityMember[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UniversityMember | null>(null);
  const [playerRole, setPlayerRole] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelected(null);
      setPlayerRole('');
      fetchUsers();
    }
  }, [isOpen]);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const data = await committeeService.getAllMembers(uniId);
      setUsers(data.members as unknown as UniversityMember[]);
    } catch {
      // Non-critical - list stays empty
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await committeeService.addTeamPlayer(uniId, teamId, selected.user_id, playerRole || null);
      onSuccess();
      onClose();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to add player', variant: 'danger' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    return u.display_name?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q);
  });

  const initials = (u: UniversityMember) => (u.display_name || u.username || '?').slice(0, 2).toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}>
      <div
        className="w-full max-w-lg rounded-xl shadow-2xl flex flex-col"
        style={{ backgroundColor: homeTheme.background.secondary, maxHeight: '80vh' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>Add Player</h3>
          <button onClick={onClose} style={{ color: homeTheme.text.muted }}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <div className="relative">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search players..."
              autoFocus
              className="w-full px-4 py-2 pl-10 rounded-lg border outline-none text-sm"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-center py-8 text-sm" style={{ color: homeTheme.text.muted }}>
              {search ? 'No players match your search' : 'No members in this university'}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filtered.map((u) => {
                const isSelected = selected?.user_id === u.user_id;
                return (
                  <button
                    key={u.user_id}
                    onClick={() => setSelected(isSelected ? null : u)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors"
                    style={{
                      backgroundColor: isSelected ? `${homeTheme.accents.primary}22` : homeTheme.background.primary,
                      border: `1px solid ${isSelected ? homeTheme.accents.primary : `${homeTheme.accents.primary}22`}`,
                    }}
                  >
                    {u.avatar_url ? (
                      <img src={u.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                    ) : (
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                        style={{ backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }}
                      >
                        {initials(u)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>
                        {u.display_name || u.username}
                      </p>
                      <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>@{u.username}</p>
                    </div>
                    {isSelected && (
                      <svg className="w-4 h-4 ml-auto shrink-0" fill="currentColor" viewBox="0 0 20 20" style={{ color: homeTheme.accents.primary }}>
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer - role + confirm */}
        <div className="p-4 border-t space-y-3" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          {selected && (
            <div className="flex items-center gap-2 text-sm px-1" style={{ color: homeTheme.text.secondary }}>
              <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20" style={{ color: homeTheme.accents.primary }}>
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              <span>Selected: <strong style={{ color: homeTheme.text.primary }}>{selected.display_name || selected.username}</strong></span>
            </div>
          )}
          <input
            type="text"
            value={playerRole}
            onChange={(e) => setPlayerRole(e.target.value)}
            placeholder="Role (optional, e.g. Tank, DPS, Support)"
            className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          />
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2 rounded-lg text-sm border transition-colors"
              style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!selected || submitting}
              className="flex-1 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50 transition-opacity"
              style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
            >
              {submitting ? 'Adding...' : 'Add Player'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeamManagement;
