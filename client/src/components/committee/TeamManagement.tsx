import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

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
}

interface TeamManagementProps {
  uniId: number;
}

const TeamManagement = ({ uniId }: TeamManagementProps) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGame, setSelectedGame] = useState<number | null>(null);
  const [games, setGames] = useState<any[]>([]);

  useEffect(() => {
    fetchGamesAndTeams();
  }, [uniId]);

  const fetchGamesAndTeams = async () => {
    try {
      const [gamesRes, teamsRes] = await Promise.all([
        fetch('/api/admin/games', { credentials: 'include' }),
        fetch(`/api/admin/teams?uni_id=${uniId}`, { credentials: 'include' }),
      ]);

      if (gamesRes.ok) {
        const gamesData = await gamesRes.json();
        setGames(gamesData.games);
      }

      if (teamsRes.ok) {
        const teamsData = await teamsRes.json();
        setTeams(teamsData.teams);
      }
    } catch (error) {
      console.error('Error fetching teams:', error);
    } finally {
      setLoading(false);
    }
  };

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
      {/* Header with Filter */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
            {teams.length} total {teams.length === 1 ? 'team' : 'teams'}
          </p>
        </div>

        {/* Game Filter */}
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
            Filter by Game:
          </label>
          <select
            value={selectedGame || ''}
            onChange={(e) => setSelectedGame(e.target.value ? parseInt(e.target.value) : null)}
            className="px-4 py-2 rounded-lg border outline-none"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="">All Games</option>
            {games.map((game) => (
              <option key={game.game_id} value={game.game_id}>
                {game.game_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Teams by Game */}
      {Object.keys(teamsByGame).length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.muted }}>No teams found</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(teamsByGame).map(([gameName, gameTeams]) => (
            <div key={gameName}>
              <h3 className="text-lg font-bold mb-3" style={{ color: homeTheme.text.primary }}>
                {gameName} ({gameTeams.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {gameTeams.map((team) => (
                  <TeamCard key={team.team_id} team={team} onUpdate={fetchGamesAndTeams} uniId={uniId} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface TeamCardProps {
  team: Team;
  onUpdate: () => void;
  uniId: number;
}

const TeamCard = ({ team, onUpdate, uniId }: TeamCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [newName, setNewName] = useState(team.team_name);
  const [saving, setSaving] = useState(false);

  const handleSaveName = async () => {
    if (newName === team.team_name || !newName.trim()) {
      setIsEditing(false);
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/admin/teams/${team.team_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ team_name: newName.trim() }),
      });

      if (response.ok) {
        onUpdate();
        setIsEditing(false);
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to update team name');
      }
    } catch (error) {
      console.error('Error updating team name:', error);
      alert('Failed to update team name');
    } finally {
      setSaving(false);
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
            <h4 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
              {team.team_name}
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
        <div className="flex gap-2">
          {team.nse_link && (
            <a
              href={team.nse_link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs px-2 py-1 rounded transition-colors"
              style={{
                backgroundColor: `${homeTheme.accents.primary}11`,
                color: homeTheme.accents.primary,
              }}
            >
              NSE
            </a>
          )}
          {team.nuel_link && (
            <a
              href={team.nuel_link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs px-2 py-1 rounded transition-colors"
              style={{
                backgroundColor: `${homeTheme.accents.primary}11`,
                color: homeTheme.accents.primary,
              }}
            >
              NUEL
            </a>
          )}
        </div>
      )}
    </div>
  );
};

export default TeamManagement;
