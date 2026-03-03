import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import { GameBadge, GameSelect, type GameOption } from '../shared/GameBadge';
import TeamCategoriesManager from './TeamCategoriesManager';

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
}

interface TeamManagementProps {
  uniId: number;
  selectedRoleId?: number | null;
}

const TeamManagement = ({ uniId, selectedRoleId }: TeamManagementProps) => {
  const [activeSubTab, setActiveSubTab] = useState<'teams' | 'categories'>('teams');
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGame, setSelectedGame] = useState<number | null>(null);
  const [games, setGames] = useState<GameOption[]>([]);
  const [canManageAll, setCanManageAll] = useState(false);
  const [managedGameIds, setManagedGameIds] = useState<number[] | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    fetchGamesAndTeams();
  }, [uniId, selectedRoleId]);

  const fetchGamesAndTeams = async () => {
    try {
      const roleParam = selectedRoleId ? `?role_id=${selectedRoleId}` : '';
      const [gamesRes, teamsRes] = await Promise.all([
        fetch('/api/games'),
        fetch(`/api/committee/${uniId}/teams${roleParam}`, { credentials: 'include' }),
      ]);

      if (gamesRes.ok) {
        const gamesData = await gamesRes.json();
        setGames(gamesData.games);
      }

      if (teamsRes.ok) {
        const teamsData = await teamsRes.json();
        setTeams(teamsData.teams);
        setCanManageAll(teamsData.canManageAll ?? false);
        setManagedGameIds(teamsData.managed_game_ids ?? null);
      }
    } catch (error) {
      console.error('Error fetching teams:', error);
    } finally {
      setLoading(false);
    }
  };

  // Games this user can create teams for
  const creatableGames = canManageAll
    ? games
    : games.filter(g => managedGameIds?.includes(g.game_id));

  if (loading) {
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
              onClick={() => setShowCreateForm(v => !v)}
              className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
              style={{
                backgroundColor: showCreateForm ? `${homeTheme.accents.primary}33` : `${homeTheme.accents.primary}22`,
                color: homeTheme.accents.primary,
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = showCreateForm ? `${homeTheme.accents.primary}33` : `${homeTheme.accents.primary}22`; }}
            >
              {showCreateForm ? '✕ Cancel' : '+ Create Team'}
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
                  <TeamCard key={team.team_id} team={team} onUpdate={fetchGamesAndTeams} uniId={uniId} />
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
}

const TeamCard = ({ team, onUpdate, uniId }: TeamCardProps) => {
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

  const fetchPlayers = async () => {
    setLoadingPlayers(true);
    try {
      const response = await fetch(`/api/committee/${uniId}/teams/${team.team_id}/players`, {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setPlayers(data.players);
      }
    } catch (error) {
      console.error('Error fetching players:', error);
    } finally {
      setLoadingPlayers(false);
    }
  };

  const handleExpand = () => {
    if (!isExpanded) {
      fetchPlayers();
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
      const response = await fetch(`/api/committee/${uniId}/teams/${team.team_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          team_name: newName.trim(),
          nse_link: newNseLink.trim() || null,
          nuel_link: newNuelLink.trim() || null,
        }),
      });

      if (response.ok) {
        onUpdate();
        setIsEditing(false);
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to update team name', variant: 'danger' });
      }
    } catch (error) {
      console.error('Error updating team name:', error);
      await dialog.alert({ message: 'Failed to update team name', variant: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const handleSetCaptain = async (userId: number | null) => {
    try {
      const response = await fetch(`/api/committee/${uniId}/teams/${team.team_id}/captain`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ user_id: userId }),
      });

      if (response.ok) {
        onUpdate();
        fetchPlayers();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to update captain', variant: 'danger' });
      }
    } catch (error) {
      console.error('Error updating captain:', error);
      await dialog.alert({ message: 'Failed to update captain', variant: 'danger' });
    }
  };

  const handleRemovePlayer = async (userId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to remove this player from the team?', variant: 'warning' });
    if (!ok) return;

    try {
      const response = await fetch(`/api/committee/${uniId}/teams/${team.team_id}/players/${userId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (response.ok) {
        fetchPlayers();
        onUpdate();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to remove player', variant: 'danger' });
      }
    } catch (error) {
      console.error('Error removing player:', error);
      await dialog.alert({ message: 'Failed to remove player', variant: 'danger' });
    }
  };

  const handleUpdateRole = async (userId: number, role: string) => {
    try {
      const response = await fetch(`/api/committee/${uniId}/teams/${team.team_id}/players/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ player_role: role || null }),
      });

      if (response.ok) {
        setEditingRoleFor(null);
        setNewRole('');
        fetchPlayers();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to update player role', variant: 'danger' });
      }
    } catch (error) {
      console.error('Error updating player role:', error);
      await dialog.alert({ message: 'Failed to update player role', variant: 'danger' });
    }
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

      {/* Expand/Collapse Button */}
      <button
        onClick={handleExpand}
        className="w-full py-2 rounded-lg text-sm font-medium transition-colors"
        style={{
          backgroundColor: `${homeTheme.accents.primary}11`,
          color: homeTheme.accents.primary,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
        }}
      >
        {isExpanded ? 'Hide Roster' : 'View Roster'}
      </button>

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
                            className="text-xs px-2 py-1 rounded transition-colors"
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
      const res = await fetch(`/api/committee/${uniId}/teams`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          team_name: teamName.trim(),
          game_id: gameId,
          team_type: teamType,
          is_casual: isCasual,
        }),
      });
      if (res.ok) {
        onSuccess();
      } else {
        const data = await res.json();
        await dialog.alert({ message: data.error || 'Failed to create team', variant: 'danger' });
      }
    } catch {
      await dialog.alert({ message: 'Failed to create team', variant: 'danger' });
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
    <div className="mb-6 rounded-xl border p-5 space-y-4"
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
          {submitting ? 'Creating…' : 'Create Team'}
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

const AddPlayerModal = ({ isOpen, uniId, teamId, onSuccess, onClose }: AddPlayerModalProps) => {
  const dialog = useDialog();
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<any | null>(null);
  const [playerRole, setPlayerRole] = useState('');
  const [loading, setLoading] = useState(false);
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
    setLoading(true);
    try {
      const res = await fetch(`/api/committee/${uniId}/all-members`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users);
      }
    } catch (err) {
      console.error('Error fetching members:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/players`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ user_id: selected.user_id, player_role: playerRole || null }),
      });
      if (res.ok) {
        onSuccess();
        onClose();
      } else {
        const data = await res.json();
        await dialog.alert({ message: data.error || 'Failed to add player', variant: 'danger' });
      }
    } catch {
      await dialog.alert({ message: 'Failed to add player', variant: 'danger' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    return u.display_name?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q);
  });

  const initials = (u: any) => (u.display_name || u.username || '?').slice(0, 2).toUpperCase();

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
          {loading ? (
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

        {/* Footer — role + confirm */}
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
            placeholder="Role (optional — e.g. Tank, DPS, Support)"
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
