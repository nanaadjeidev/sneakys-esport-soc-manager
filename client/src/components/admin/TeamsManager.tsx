import React, { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import Modal from './shared/Modal';
import ConfirmDialog from './shared/ConfirmDialog';
import { GameSelect, type GameOption } from '../shared/GameBadge';

interface Team {
  team_id: number;
  team_name: string;
  team_type: 'student' | 'alumni';
  is_active: boolean;
  team_rating: string | null;
  nse_link: string | null;
  nuel_link: string | null;
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  game_id: number;
  game_name: string;
  captain_id: number | null;
  captain_name: string | null;
  captain_username: string | null;
  member_count: number;
  created_at: string;
}

interface University {
  uni_id: number;
  uni_name: string;
}

interface Game {
  game_id: number;
  game_name: string;
}

interface User {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

interface TeamFormData {
  team_name: string;
  team_rating: string;
  nse_link: string;
  nuel_link: string;
  uni_id: number | null;
  game_id: number | null;
  captain_id: number | null;
}

const TeamsManager = () => {
  const dialog = useDialog();
  const [teams, setTeams] = useState<Team[]>([]);
  const [filteredTeams, setFilteredTeams] = useState<Team[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [uniFilter, setUniFilter] = useState<number | null>(null);
  const [gameFilter, setGameFilter] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [showInactive, setShowInactive] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);

  // Form state
  const [formData, setFormData] = useState<TeamFormData>({
    team_name: '',
    team_rating: '',
    nse_link: '',
    nuel_link: '',
    uni_id: null,
    game_id: null,
    captain_id: null,
  });
  const [formErrors, setFormErrors] = useState<Partial<TeamFormData>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [teams, searchQuery, uniFilter, gameFilter, typeFilter, showInactive]);

  const fetchInitialData = async () => {
    try {
      await Promise.all([fetchTeams(), fetchUniversities(), fetchGames()]);
    } catch (err) {
      setError('Failed to load data');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTeams = async (includeInactive = showInactive) => {
    try {
      const url = includeInactive ? '/api/admin/teams?include_inactive=true' : '/api/admin/teams';
      const response = await fetch(url, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch teams');
      }

      const data = await response.json();
      setTeams(data.teams);
    } catch (err) {
      throw err;
    }
  };

  const fetchUniversities = async () => {
    try {
      const response = await fetch('/api/admin/universities', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch universities');
      }

      const data = await response.json();
      setUniversities(data.universities);
    } catch (err) {
      throw err;
    }
  };

  const fetchGames = async () => {
    try {
      const response = await fetch('/api/admin/games', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch games');
      }

      const data = await response.json();
      setGames(data.games);
    } catch (err) {
      throw err;
    }
  };

  const fetchUsers = async (uniId: number) => {
    try {
      const response = await fetch(`/api/admin/university-users/${uniId}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch users');
      }

      const data = await response.json();
      setUsers(data.users);
    } catch (err) {
      console.error('Error fetching users:', err);
      setUsers([]);
    }
  };

  const applyFilters = () => {
    let filtered = [...teams];

    if (!showInactive) {
      filtered = filtered.filter((team) => team.is_active);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((team) =>
        team.team_name.toLowerCase().includes(query) ||
        team.game_name.toLowerCase().includes(query) ||
        team.uni_name.toLowerCase().includes(query)
      );
    }

    if (uniFilter !== null) {
      filtered = filtered.filter((team) => team.uni_id === uniFilter);
    }

    if (gameFilter !== null) {
      filtered = filtered.filter((team) => team.game_id === gameFilter);
    }

    if (typeFilter) {
      filtered = filtered.filter((team) => team.team_type === typeFilter);
    }

    setFilteredTeams(filtered);
  };

  const handleToggleActive = async (team: Team) => {
    try {
      const response = await fetch(`/api/admin/teams/${team.team_id}/active`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ is_active: !team.is_active }),
      });
      if (!response.ok) throw new Error('Failed to update team');
      await fetchTeams(showInactive);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update team', variant: 'danger' });
    }
  };

  const validateForm = (): boolean => {
    const errors: Partial<TeamFormData> = {};

    if (!formData.team_name.trim()) {
      errors.team_name = 'Team name is required';
    }
    if (!formData.uni_id) {
      errors.uni_id = 'University is required' as any;
    }
    if (!formData.game_id) {
      errors.game_id = 'Game is required' as any;
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddTeam = async () => {
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/admin/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          team_name: formData.team_name,
          team_rating: formData.team_rating || null,
          nse_link: formData.nse_link || null,
          nuel_link: formData.nuel_link || null,
          uni_id: formData.uni_id,
          game_id: formData.game_id,
          captain_id: formData.captain_id || null,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to create team');
      }

      await fetchTeams();
      setShowAddModal(false);
      resetForm();
    } catch (err) {
      setFormErrors({ team_name: err instanceof Error ? err.message : 'Failed to create team' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditTeam = async () => {
    if (!selectedTeam || !validateForm()) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/admin/teams/${selectedTeam.team_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          team_name: formData.team_name,
          team_rating: formData.team_rating || null,
          nse_link: formData.nse_link || null,
          nuel_link: formData.nuel_link || null,
          captain_id: formData.captain_id || null,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update team');
      }

      await fetchTeams();
      setShowEditModal(false);
      setSelectedTeam(null);
      resetForm();
    } catch (err) {
      setFormErrors({ team_name: err instanceof Error ? err.message : 'Failed to update team' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!selectedTeam) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/admin/teams/${selectedTeam.team_id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to delete team');
      }

      await fetchTeams();
      setShowDeleteDialog(false);
      setSelectedTeam(null);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to delete team', variant: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openAddModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const openEditModal = async (team: Team) => {
    setSelectedTeam(team);
    setFormData({
      team_name: team.team_name,
      team_rating: team.team_rating || '',
      nse_link: team.nse_link || '',
      nuel_link: team.nuel_link || '',
      uni_id: team.uni_id,
      game_id: team.game_id,
      captain_id: team.captain_id,
    });
    setFormErrors({});
    // Fetch users for the team's university
    await fetchUsers(team.uni_id);
    setShowEditModal(true);
  };

  const openDeleteDialog = (team: Team) => {
    setSelectedTeam(team);
    setShowDeleteDialog(true);
  };

  const resetForm = () => {
    setFormData({
      team_name: '',
      team_rating: '',
      nse_link: '',
      nuel_link: '',
      uni_id: null,
      game_id: null,
      captain_id: null,
    });
    setFormErrors({});
    setUsers([]);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setUniFilter(null);
    setGameFilter(null);
    setTypeFilter('');
    setShowInactive(false);
  };

  const handleShowInactiveToggle = async () => {
    const next = !showInactive;
    setShowInactive(next);
    await fetchTeams(next);
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Teams
          </h1>
          <p style={{ color: homeTheme.text.secondary }}>
            Manage teams across all universities
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="px-5 py-2.5 rounded-lg font-medium transition-all duration-300 hover:shadow-lg flex items-center gap-2"
          style={{
            backgroundColor: homeTheme.accents.primary,
            color: '#ffffff',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.opacity = '0.9';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.opacity = '1';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
          Add Team
        </button>
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search teams by name, game, or university..."
            className="w-full px-4 py-3 pl-12 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = homeTheme.accents.primary;
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = `${homeTheme.accents.primary}33`;
            }}
          />
          <svg
            className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            style={{ color: homeTheme.text.muted }}
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        {/* Filter Dropdowns */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {/* University Filter */}
          <select
            value={uniFilter || ''}
            onChange={(e) => setUniFilter(e.target.value ? parseInt(e.target.value) : null)}
            className="px-4 py-3 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="">All Universities</option>
            {universities.map((uni) => (
              <option key={uni.uni_id} value={uni.uni_id}>
                {uni.uni_name}
              </option>
            ))}
          </select>

          {/* Game Filter */}
          <GameSelect
            games={games as GameOption[]}
            value={gameFilter ?? ''}
            onChange={id => setGameFilter(id ? parseInt(id) : null)}
            placeholder="All Games"
            className="w-48"
            style={{
              '--gs-bg': homeTheme.background.secondary,
              '--gs-border': `${homeTheme.accents.primary}33`,
              '--gs-text': homeTheme.text.primary,
              '--gs-muted': homeTheme.text.muted,
            } as React.CSSProperties}
          />

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-3 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="">All Types</option>
            <option value="trial">Trial</option>
            <option value="main">Main</option>
            <option value="academy">Academy</option>
            <option value="casual">Casual</option>
            <option value="other">Other</option>
          </select>

          {/* Show Inactive Toggle */}
          <button
            onClick={handleShowInactiveToggle}
            className="px-4 py-3 rounded-lg border font-medium transition-colors"
            style={{
              backgroundColor: showInactive ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
              borderColor: showInactive ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
              color: showInactive ? homeTheme.accents.primary : homeTheme.text.secondary,
            }}
          >
            {showInactive ? 'Hiding inactive' : 'Show inactive'}
          </button>

          {/* Clear Filters */}
          <button
            onClick={clearFilters}
            className="px-4 py-3 rounded-lg border font-medium transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.secondary,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = homeTheme.accents.primary;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = `${homeTheme.accents.primary}33`;
            }}
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Results Count */}
      <div className="mb-4">
        <p className="text-sm" style={{ color: homeTheme.text.muted }}>
          Showing {filteredTeams.length} of {teams.length} teams
        </p>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="text-center py-12">
          <div
            className="inline-block animate-spin rounded-full h-12 w-12 border-b-2"
            style={{ borderColor: homeTheme.accents.primary }}
          ></div>
        </div>
      ) : error ? (
        <div
          className="p-4 rounded-lg border"
          style={{
            backgroundColor: `${homeTheme.accents.primary}11`,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.secondary,
          }}
        >
          Error: {error}
        </div>
      ) : filteredTeams.length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.secondary }}>
            {searchQuery || uniFilter || gameFilter || typeFilter
              ? 'No teams match your filters'
              : 'No teams found'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTeams.map((team) => (
            <TeamCard
              key={team.team_id}
              team={team}
              onEdit={openEditModal}
              onDelete={openDeleteDialog}
              onToggleActive={handleToggleActive}
            />
          ))}
        </div>
      )}

      {/* Add Team Modal */}
      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="Add Team">
        <TeamForm
          formData={formData}
          setFormData={setFormData}
          formErrors={formErrors}
          isSubmitting={isSubmitting}
          onSubmit={handleAddTeam}
          onCancel={() => setShowAddModal(false)}
          submitText="Add Team"
          universities={universities}
          games={games}
          users={users}
          onUniversityChange={(uniId) => {
            if (uniId) {
              fetchUsers(uniId);
            } else {
              setUsers([]);
              setFormData((prev) => ({ ...prev, captain_id: null }));
            }
          }}
          isEditing={false}
        />
      </Modal>

      {/* Edit Team Modal */}
      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Team">
        <TeamForm
          formData={formData}
          setFormData={setFormData}
          formErrors={formErrors}
          isSubmitting={isSubmitting}
          onSubmit={handleEditTeam}
          onCancel={() => setShowEditModal(false)}
          submitText="Save Changes"
          universities={universities}
          games={games}
          users={users}
          onUniversityChange={(uniId) => {
            if (uniId) {
              fetchUsers(uniId);
            } else {
              setUsers([]);
              setFormData((prev) => ({ ...prev, captain_id: null }));
            }
          }}
          isEditing={true}
        />
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={handleDeleteTeam}
        title="Delete Team"
        message={`Are you sure you want to delete ${selectedTeam?.team_name}? This action cannot be undone and will remove all team members.`}
        confirmText="Delete"
        cancelText="Cancel"
        isDangerous={true}
      />
    </div>
  );
};

// Team Card Component
interface TeamCardProps {
  team: Team;
  onEdit: (team: Team) => void;
  onDelete: (team: Team) => void;
  onToggleActive: (team: Team) => void;
}

const TeamCard = ({ team, onEdit, onDelete, onToggleActive }: TeamCardProps) => {
  const getTypeColor = (type: string) => {
    switch (type) {
      case 'student':
        return '#3b82f6';
      case 'alumni':
        return '#10b981';
      default:
        return homeTheme.text.muted;
    }
  };

  return (
    <div
      className="p-6 rounded-xl border transition-all duration-200 hover:shadow-lg"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: team.is_active ? `${homeTheme.accents.primary}22` : 'rgba(239,68,68,0.2)',
        opacity: team.is_active ? 1 : 0.75,
      }}
    >
      {/* Team Header */}
      <div className="mb-4">
        <div className="flex items-start justify-between mb-2 gap-2">
          <h3 className="text-lg font-bold flex-1" style={{ color: homeTheme.text.primary }}>
            {team.team_name}
          </h3>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span
              className="text-xs px-2 py-1 rounded font-medium uppercase"
              style={{
                backgroundColor: `${getTypeColor(team.team_type)}22`,
                color: getTypeColor(team.team_type),
              }}
            >
              {team.team_type}
            </span>
            {!team.is_active && (
              <span className="text-xs px-2 py-1 rounded font-medium uppercase" style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: '#ef4444' }}>
                Inactive
              </span>
            )}
          </div>
        </div>
        <p className="text-sm font-medium" style={{ color: homeTheme.accents.primary }}>
          {team.game_name}
        </p>
        <p className="text-xs mt-1" style={{ color: homeTheme.text.secondary }}>
          {team.society_name || team.uni_name}
        </p>
      </div>

      {/* Stats */}
      <div className="mb-4 pb-4 border-b space-y-2" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        <div className="flex items-center gap-2 text-sm" style={{ color: homeTheme.text.muted }}>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
          <span>{team.member_count} members</span>
        </div>
        {team.captain_name && (
          <div className="flex items-center gap-2 text-sm" style={{ color: homeTheme.text.muted }}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Captain: {team.captain_name}</span>
          </div>
        )}
        {team.team_rating && (
          <div className="flex items-center gap-2 text-sm" style={{ color: homeTheme.text.muted }}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
            </svg>
            <span>Rating: {team.team_rating}</span>
          </div>
        )}
      </div>

      {/* Links */}
      {(team.nse_link || team.nuel_link) && (
        <div className="mb-4 flex gap-2">
          {team.nse_link && (
            <a
              href={team.nse_link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs px-2 py-1 rounded border"
              style={{
                borderColor: `${homeTheme.accents.primary}33`,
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
              className="text-xs px-2 py-1 rounded border"
              style={{
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.accents.primary,
              }}
            >
              NUEL
            </a>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={() => onEdit(team)}
          className="flex-1 px-3 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: `${homeTheme.accents.primary}22`,
            color: homeTheme.accents.primary,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
        >
          Edit
        </button>
        <button
          onClick={() => onToggleActive(team)}
          className="flex-1 px-3 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: team.is_active ? 'rgba(234,179,8,0.15)' : 'rgba(34,197,94,0.15)',
            color: team.is_active ? '#ca8a04' : '#16a34a',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.8'; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
        >
          {team.is_active ? 'Deactivate' : 'Activate'}
        </button>
        <button
          onClick={() => onDelete(team)}
          className="flex-1 px-3 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.2)',
            color: '#ef4444',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.3)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)'; }}
        >
          Delete
        </button>
      </div>
    </div>
  );
};

// Player Picker Modal
interface PlayerPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  selectedId: number | null;
  onSelect: (user: User | null) => void;
}

const PlayerPickerModal = ({ isOpen, onClose, users, selectedId, onSelect }: PlayerPickerModalProps) => {
  const [search, setSearch] = React.useState('');

  if (!isOpen) return null;

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    return (
      u.display_name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q)
    );
  });

  const initials = (u: User) =>
    (u.display_name || u.username).slice(0, 2).toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}>
      <div
        className="w-full max-w-lg rounded-xl shadow-2xl flex flex-col"
        style={{ backgroundColor: homeTheme.background.secondary, maxHeight: '80vh' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>Select Captain</h3>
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
              className="w-full px-4 py-2 pl-10 rounded-lg border outline-none"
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

        {/* None option */}
        <div className="px-4 pt-3">
          <button
            onClick={() => { onSelect(null); onClose(); }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors mb-1"
            style={{
              backgroundColor: selectedId === null ? `${homeTheme.accents.primary}22` : 'transparent',
              color: selectedId === null ? homeTheme.accents.primary : homeTheme.text.secondary,
              border: `1px solid ${selectedId === null ? homeTheme.accents.primary : 'transparent'}`,
            }}
          >
            <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: `${homeTheme.accents.primary}22` }}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
            </div>
            <span className="font-medium">No captain</span>
          </button>
        </div>

        {/* Player grid */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 pt-1">
          {filtered.length === 0 ? (
            <p className="text-center py-8 text-sm" style={{ color: homeTheme.text.muted }}>
              {search ? 'No players match your search' : 'No players in this university'}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filtered.map((u) => {
                const isSelected = selectedId === u.user_id;
                return (
                  <button
                    key={u.user_id}
                    onClick={() => { onSelect(u); onClose(); }}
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
                      <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>
                        @{u.username}
                      </p>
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
      </div>
    </div>
  );
};

// Team Form Component
interface TeamFormProps {
  formData: TeamFormData;
  setFormData: React.Dispatch<React.SetStateAction<TeamFormData>>;
  formErrors: Partial<TeamFormData>;
  isSubmitting: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  submitText: string;
  universities: University[];
  games: Game[];
  users: User[];
  onUniversityChange: (uniId: number | null) => void;
  isEditing: boolean;
}

const TeamForm = ({
  formData,
  setFormData,
  formErrors,
  isSubmitting,
  onSubmit,
  onCancel,
  submitText,
  universities,
  games,
  users,
  onUniversityChange,
  isEditing,
}: TeamFormProps) => {
  const [pickerOpen, setPickerOpen] = React.useState(false);

  const handleChange = (field: keyof TeamFormData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const selectedCaptain = users.find((u) => u.user_id === formData.captain_id) ?? null;

  const initials = (u: User) => (u.display_name || u.username).slice(0, 2).toUpperCase();

  return (
    <div className="space-y-4">
      {/* Team Name */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Team Name *
        </label>
        <input
          type="text"
          value={formData.team_name}
          onChange={(e) => handleChange('team_name', e.target.value)}
          placeholder="e.g., Portsmouth Lions"
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: formErrors.team_name ? '#ef4444' : `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
        {formErrors.team_name && (
          <p className="text-xs mt-1" style={{ color: '#ef4444' }}>
            {formErrors.team_name}
          </p>
        )}
      </div>

      {/* University */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          University *
        </label>
        <select
          value={formData.uni_id || ''}
          onChange={(e) => {
            const uniId = e.target.value ? parseInt(e.target.value) : null;
            handleChange('uni_id', uniId);
            onUniversityChange(uniId);
          }}
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: formErrors.uni_id ? '#ef4444' : `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting || isEditing}
        >
          <option value="">-- Select University --</option>
          {universities.map((uni) => (
            <option key={uni.uni_id} value={uni.uni_id}>
              {uni.uni_name}
            </option>
          ))}
        </select>
        {formErrors.uni_id && (
          <p className="text-xs mt-1" style={{ color: '#ef4444' }}>
            {formErrors.uni_id}
          </p>
        )}
      </div>

      {/* Game */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Game *
        </label>
        <GameSelect
          games={games as GameOption[]}
          value={formData.game_id ?? ''}
          onChange={id => handleChange('game_id', id ? parseInt(id) : null)}
          placeholder="-- Select Game --"
          disabled={isSubmitting || isEditing}
          style={{
            '--gs-bg': homeTheme.background.primary,
            '--gs-border': formErrors.game_id ? '#ef4444' : `${homeTheme.accents.primary}33`,
            '--gs-text': homeTheme.text.primary,
            '--gs-muted': homeTheme.text.muted,
          } as React.CSSProperties}
        />
        {formErrors.game_id && (
          <p className="text-xs mt-1" style={{ color: '#ef4444' }}>
            {formErrors.game_id}
          </p>
        )}
      </div>

      {/* Team Rating */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Team Rating (Optional)
        </label>
        <input
          type="text"
          value={formData.team_rating}
          onChange={(e) => handleChange('team_rating', e.target.value)}
          placeholder="e.g., A, B, C or 1, 2, 3"
          maxLength={10}
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
        <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
          Flexible format: use "A", "B", "C" or "1", "2", "3" or any custom rating
        </p>
      </div>

      {/* Team Captain */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Team Captain (Optional)
        </label>
        <button
          type="button"
          onClick={() => formData.uni_id && setPickerOpen(true)}
          disabled={isSubmitting || !formData.uni_id}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: formData.captain_id ? homeTheme.text.primary : homeTheme.text.muted,
            cursor: formData.uni_id ? 'pointer' : 'not-allowed',
            opacity: formData.uni_id ? 1 : 0.5,
          }}
        >
          {selectedCaptain ? (
            <>
              {selectedCaptain.avatar_url ? (
                <img src={selectedCaptain.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
              ) : (
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }}
                >
                  {initials(selectedCaptain)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{selectedCaptain.display_name || selectedCaptain.username}</p>
                <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>@{selectedCaptain.username}</p>
              </div>
              <svg className="w-4 h-4 ml-auto shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </>
          ) : (
            <>
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span className="text-sm">{formData.uni_id ? 'Select a captain...' : 'Select a university first'}</span>
              <svg className="w-4 h-4 ml-auto shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </>
          )}
        </button>
      </div>

      <PlayerPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        users={users}
        selectedId={formData.captain_id}
        onSelect={(u) => handleChange('captain_id', u ? u.user_id : null)}
      />

      {/* NSE Link */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          NSE Link (Optional)
        </label>
        <input
          type="url"
          value={formData.nse_link}
          onChange={(e) => handleChange('nse_link', e.target.value)}
          placeholder="https://nationalesports.com/..."
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
      </div>

      {/* NUEL Link */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          NUEL Link (Optional)
        </label>
        <input
          type="url"
          value={formData.nuel_link}
          onChange={(e) => handleChange('nuel_link', e.target.value)}
          placeholder="https://nuel.co.uk/..."
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="flex-1 px-4 py-2 rounded-lg border font-medium transition-colors"
          style={{
            backgroundColor: homeTheme.background.secondary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors"
          style={{
            backgroundColor: homeTheme.accents.primary,
            color: '#ffffff',
          }}
        >
          {isSubmitting ? 'Saving...' : submitText}
        </button>
      </div>
    </div>
  );
};

export default TeamsManager;
