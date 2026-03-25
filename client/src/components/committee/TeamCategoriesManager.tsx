import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import * as committeeService from '../../services/committeeService';
import * as publicService from '../../services/publicService';

interface CategoryTeam {
  team_id: number;
  team_name: string;
  game_name: string;
  game_image_url: string | null;
  category_rank: number | null;
}

interface Category {
  category_id: number;
  name: string;
  display_order: number;
  game_id: number | null;
  scoped_game_name: string | null;
  scoped_game_image: string | null;
  teams: CategoryTeam[];
}

interface GameOption {
  game_id: number;
  game_name: string;
}

interface UnassignedTeam {
  team_id: number;
  team_name: string;
  game_name: string;
  game_id: number;
  category_id: number | null;
  category_name: string | null;
  category_rank: number | null;
}

interface TeamCategoriesManagerProps {
  uniId: number;
}

const TeamCategoriesManager = ({ uniId }: TeamCategoriesManagerProps) => {
  const dialog = useDialog();
  const [categories, setCategories] = useState<Category[]>([]);
  const [allTeams, setAllTeams] = useState<UnassignedTeam[]>([]);
  const [games, setGames] = useState<GameOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create category
  const [newCatName, setNewCatName] = useState('');
  const [newCatGameId, setNewCatGameId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Rename state
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  // Assign team modal state
  const [assignCatId, setAssignCatId] = useState<number | null>(null);
  const [assignTeamId, setAssignTeamId] = useState<string>('');
  const [assignRank, setAssignRank] = useState<string>('');
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  const fetchData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [catData, teamsData] = await Promise.all([
        committeeService.getTeamCategories(uniId),
        committeeService.getCommitteeTeams(uniId),
      ]);
      setCategories(catData.categories as unknown as Category[]);
      setAllTeams(teamsData.teams as unknown as UnassignedTeam[]);

      // Games are non-critical
      try {
        const gamesData = await publicService.getGames();
        setGames((gamesData as unknown as { games: GameOption[] }).games || []);
      } catch {
        // Non-critical
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [uniId]);

  const handleCreate = async () => {
    const name = newCatName.trim();
    if (!name) return;
    setCreating(true);
    setCreateError(null);
    const gameId = newCatGameId ? parseInt(newCatGameId, 10) : null;
    try {
      const data = await committeeService.createTeamCategory(uniId, { name, game_id: gameId });
      setCategories(prev => [...prev, data.category as unknown as Category]);
      setNewCatName('');
      setNewCatGameId('');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create');
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (categoryId: number) => {
    const name = renameDraft.trim();
    if (!name) return;
    setRenameError(null);
    try {
      const data = await committeeService.updateTeamCategory(uniId, categoryId, { name } as Parameters<typeof committeeService.updateTeamCategory>[2]);
      setCategories(prev => prev.map(c =>
        c.category_id === categoryId ? { ...c, name: (data as unknown as { category: { name: string } }).category?.name ?? name } : c
      ));
      setRenamingId(null);
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : 'Failed to rename');
    }
  };

  const handleDelete = async (categoryId: number, categoryName: string) => {
    const ok = await dialog.confirm({ message: `Delete category "${categoryName}"? Teams in this category will be unassigned.`, variant: 'danger' });
    if (!ok) return;
    try {
      await committeeService.deleteTeamCategory(uniId, categoryId);
      setCategories(prev => prev.filter(c => c.category_id !== categoryId));
      // Clear category from allTeams
      setAllTeams(prev => prev.map(t =>
        t.category_id === categoryId ? { ...t, category_id: null, category_name: null, category_rank: null } : t
      ));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete category');
    }
  };

  const handleAssign = async () => {
    if (!assignCatId || !assignTeamId) return;
    setAssigning(true);
    setAssignError(null);
    const rank = assignRank ? parseInt(assignRank, 10) : null;
    try {
      await committeeService.assignTeamCategory(uniId, parseInt(assignTeamId), assignCatId, rank);
      // Refetch to get accurate state
      await fetchData();
      setAssignCatId(null);
      setAssignTeamId('');
      setAssignRank('');
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Failed to assign');
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveFromCategory = async (teamId: number) => {
    try {
      await committeeService.assignTeamCategory(uniId, teamId, null, null);
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove team from category');
    }
  };

  const handleUpdateRank = async (teamId: number, newRank: string) => {
    const rank = newRank ? parseInt(newRank, 10) : null;
    const team = allTeams.find(t => t.team_id === teamId);
    if (!team?.category_id) return;
    try {
      await committeeService.assignTeamCategory(uniId, teamId, team.category_id, rank);
      await fetchData();
    } catch {
      // Non-critical - user can try again
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm my-4">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <span>{error}</span>
      </div>
    );
  }

  const unassignedTeams = allTeams.filter(t => !t.category_id);

  return (
    <div className="space-y-6">
      {/* Create category form */}
      <div className="rounded-xl p-4 space-y-3"
        style={{ backgroundColor: 'var(--surface)', border: `1px solid ${'var(--border)'}` }}>
        <h3 className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>
          New Category
        </h3>
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            value={newCatName}
            onChange={e => setNewCatName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
            maxLength={100}
            placeholder="e.g. NSE, 1st Teams, Casual..."
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border text-sm outline-none"
            style={{
              backgroundColor: 'var(--bg-primary)',
              borderColor: 'var(--border)',
              color: homeTheme.text.primary,
              fontSize: 16,
            }}
          />
          <select
            value={newCatGameId}
            onChange={e => setNewCatGameId(e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={{
              backgroundColor: 'var(--bg-primary)',
              borderColor: 'var(--border)',
              color: homeTheme.text.primary,
              fontSize: 14,
            }}
            title="Scope to a specific game (optional, leave blank for university-wide)"
          >
            <option value="">All games (university-wide)</option>
            {games.map(g => (
              <option key={g.game_id} value={g.game_id}>{g.game_name}</option>
            ))}
          </select>
          <button
            onClick={handleCreate}
            disabled={creating || !newCatName.trim()}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50 shrink-0"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
          >
            {creating ? 'Creating...' : 'Create'}
          </button>
        </div>
        <p className="text-xs" style={{ color: homeTheme.text.muted }}>
          Leave game blank for a university-wide category (e.g. "1st Teams"), or pick a game to scope it (e.g. "NSE" under League of Legends).
        </p>
        {createError && (
          <div className="border border-red-500 bg-red-500/10 rounded p-2 flex gap-2 text-red-400 text-xs">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <span>{createError}</span>
          </div>
        )}
      </div>

      {/* Category list */}
      {categories.length === 0 ? (
        <p className="text-sm py-4 text-center" style={{ color: homeTheme.text.muted }}>
          No categories yet. Create one above to start organising your teams.
        </p>
      ) : (
        <div className="space-y-4">
          {categories.map(cat => (
            <div key={cat.category_id} className="rounded-xl overflow-hidden"
              style={{ backgroundColor: 'var(--surface)', border: `1px solid ${'var(--border)'}` }}>
              {/* Category header */}
              <div className="px-4 py-3 flex items-center gap-2 border-b"
                style={{ borderColor: 'var(--border)' }}>
                {renamingId === cat.category_id ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={e => setRenameDraft(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleRename(cat.category_id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      maxLength={100}
                      autoFocus
                      className="flex-1 px-2 py-1 rounded border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-primary)',
                        borderColor: 'var(--border)',
                        color: homeTheme.text.primary,
                        fontSize: 16,
                      }}
                    />
                    <button
                      onClick={() => handleRename(cat.category_id)}
                      className="text-xs px-2.5 py-1 rounded font-medium text-white"
                      style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                    >
                      Save
                    </button>
                    <button
                      onClick={() => { setRenamingId(null); setRenameError(null); }}
                      className="text-xs px-2.5 py-1 rounded border"
                      style={{ borderColor: 'var(--border)', color: homeTheme.text.muted }}
                    >
                      Cancel
                    </button>
                    {renameError && (
                      <span className="text-xs" style={{ color: '#f87171' }}>{renameError}</span>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex-1 flex items-center gap-2 min-w-0">
                      {cat.scoped_game_image && (
                        <img src={cat.scoped_game_image} alt={cat.scoped_game_name || ''} className="w-4 h-4 rounded object-contain shrink-0" />
                      )}
                      <span className="font-semibold text-sm truncate" style={{ color: homeTheme.text.primary }}>
                        {cat.name}
                      </span>
                      {cat.scoped_game_name && (
                        <span className="text-xs px-1.5 py-0.5 rounded shrink-0"
                          style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}>
                          {cat.scoped_game_name}
                        </span>
                      )}
                    </div>
                    <span className="text-xs mr-2 shrink-0" style={{ color: homeTheme.text.muted }}>
                      {(cat.teams ?? []).length} team{(cat.teams ?? []).length !== 1 ? 's' : ''}
                    </span>
                    <button
                      onClick={() => { setRenamingId(cat.category_id); setRenameDraft(cat.name); setRenameError(null); }}
                      className="p-1 rounded hover:opacity-70"
                      style={{ color: homeTheme.text.muted }}
                      title="Rename category"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M15.232 5.232l3.536 3.536M9 11l6-6 3.536 3.536-6 6H9v-3.536z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDelete(cat.category_id, cat.name)}
                      className="p-1 rounded hover:opacity-70"
                      style={{ color: '#f87171' }}
                      title="Delete category"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </>
                )}
              </div>

              {/* Teams in category */}
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {(cat.teams ?? []).length === 0 ? (
                  <p className="px-4 py-3 text-xs" style={{ color: homeTheme.text.muted }}>
                    No teams assigned yet.
                  </p>
                ) : (
                  (cat.teams ?? []).map(t => (
                    <div key={t.team_id} className="px-4 py-2.5 flex items-center gap-3">
                      {/* Rank input */}
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs" style={{ color: homeTheme.text.muted }}>#</span>
                        <input
                          type="number"
                          min={1}
                          defaultValue={t.category_rank ?? ''}
                          placeholder="–"
                          onBlur={e => handleUpdateRank(t.team_id, e.target.value)}
                          className="w-12 px-1.5 py-0.5 rounded border text-xs text-center outline-none"
                          style={{
                            backgroundColor: 'var(--bg-primary)',
                            borderColor: 'var(--border)',
                            color: homeTheme.text.primary,
                            fontSize: 14,
                          }}
                          title="Rank within category"
                        />
                      </div>
                      {t.game_image_url ? (
                        <img src={t.game_image_url} alt={t.game_name} className="w-5 h-5 rounded object-contain shrink-0" />
                      ) : null}
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                          {t.team_name}
                        </span>
                        <span className="text-xs ml-2" style={{ color: homeTheme.text.muted }}>
                          {t.game_name}
                        </span>
                      </div>
                      <button
                        onClick={() => handleRemoveFromCategory(t.team_id)}
                        className="shrink-0 text-xs hover:opacity-70"
                        style={{ color: homeTheme.text.muted }}
                        title="Remove from category"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))
                )}

                {/* Assign team row */}
                {assignCatId === cat.category_id ? (
                  <div className="px-4 py-3 space-y-2">
                    <div className="flex gap-2 flex-wrap">
                      <select
                        value={assignTeamId}
                        onChange={e => setAssignTeamId(e.target.value)}
                        className="flex-1 px-2 py-1.5 rounded border text-sm outline-none min-w-0"
                        style={{
                          backgroundColor: 'var(--bg-primary)',
                          borderColor: 'var(--border)',
                          color: homeTheme.text.primary,
                          fontSize: 14,
                        }}
                      >
                        <option value="">Select a team...</option>
                        {allTeams
                          .filter(t =>
                            !(cat.teams ?? []).some(ct => ct.team_id === t.team_id) &&
                            (cat.game_id == null || t.game_id === cat.game_id)
                          )
                          .map(t => (
                            <option key={t.team_id} value={t.team_id}>
                              {t.team_name} ({t.game_name})
                              {t.category_name ? ` (currently in ${t.category_name})` : ''}
                            </option>
                          ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={assignRank}
                        onChange={e => setAssignRank(e.target.value)}
                        placeholder="Rank (optional)"
                        className="w-36 px-2 py-1.5 rounded border text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--bg-primary)',
                          borderColor: 'var(--border)',
                          color: homeTheme.text.primary,
                          fontSize: 14,
                        }}
                      />
                    </div>
                    {assignError && (
                      <div className="border border-red-500 bg-red-500/10 rounded p-2 flex gap-2 text-red-400 text-xs">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                        </svg>
                        <span>{assignError}</span>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={handleAssign}
                        disabled={assigning || !assignTeamId}
                        className="text-xs px-3 py-1.5 rounded font-medium text-white disabled:opacity-50"
                        style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                      >
                        {assigning ? 'Assigning...' : 'Assign'}
                      </button>
                      <button
                        onClick={() => { setAssignCatId(null); setAssignTeamId(''); setAssignRank(''); setAssignError(null); }}
                        className="text-xs px-3 py-1.5 rounded border"
                        style={{ borderColor: 'var(--border)', color: homeTheme.text.muted }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => { setAssignCatId(cat.category_id); setAssignTeamId(''); setAssignRank(''); setAssignError(null); }}
                    className="w-full px-4 py-2.5 text-left text-xs hover:opacity-70 flex items-center gap-1.5"
                    style={{ color: homeTheme.text.muted }}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Assign team to this category
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Unassigned teams info */}
      {unassignedTeams.length > 0 && (
        <div className="rounded-xl p-4"
          style={{ backgroundColor: 'var(--surface)', border: `1px solid ${'var(--border)'}` }}>
          <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>
            Uncategorised teams ({unassignedTeams.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {unassignedTeams.map(t => (
              <span key={t.team_id} className="text-xs px-2 py-0.5 rounded"
                style={{ backgroundColor: 'var(--bg-primary)', color: homeTheme.text.secondary, border: `1px solid ${'var(--border)'}` }}>
                {t.team_name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamCategoriesManager;
