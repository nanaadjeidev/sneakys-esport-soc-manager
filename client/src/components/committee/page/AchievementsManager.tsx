import { useState, useEffect } from 'react';
import { useDialog } from '../../../contexts/DialogContext';
import homeTheme from '../../../config/homeTheme';
import AchievementModal from './AchievementModal';
import NseImportModal from './NseImportModal';
import { PublicAchievement, AchievementPayload } from '../../../types/universityProfile';
import { GameBadge, GameOption } from '../../shared/GameBadge';
import {
  getPageAchievements,
  createPageAchievement,
  updatePageAchievement,
  deletePageAchievement,
  bulkDeleteAchievements,
} from '../../../services/committeePageService';
import { getGames } from '../../../services/publicService';
import { getCommitteeTeams } from '../../../services/committeeService';

interface TeamOption {
  team_id: number;
  team_name: string;
  game_id: number | null;
  game_name: string | null;
  created_at?: string | null;
}

interface Props { uniId: number; }

const AchievementsManager = ({ uniId }: Props) => {
  const dialog = useDialog();
  const [achievements, setAchievements] = useState<PublicAchievement[]>([]);
  const [games, setGames] = useState<GameOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState<PublicAchievement | null>(null);
  const [error, setError] = useState('');
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    Promise.all([
      getPageAchievements(uniId),
      getGames().catch(() => ({ games: [] })),
      getCommitteeTeams(uniId).catch(() => ({ teams: [] })),
    ]).then(([ach, gm, tm]) => {
      setAchievements(ach.achievements || []);
      setGames((gm.games || []).map((g: any) => ({
        game_id: g.game_id,
        game_name: g.game_name,
        image_url: g.image_url
      })));
      setTeams((tm.teams || []).map((t: any) => ({
        team_id: t.team_id,
        team_name: t.team_name,
        game_id: t.game_id,
        game_name: t.game_name,
        created_at: t.created_at,
      })));
    }).finally(() => setIsLoading(false));
  }, [uniId]);

  const handleSave = async (data: AchievementPayload) => {
    try {
      if (editing) {
        await updatePageAchievement(uniId, editing.achievement_id, data as any);
      } else {
        await createPageAchievement(uniId, data as any);
      }
      setShowModal(false);
      setEditing(null);
      const ach = await getPageAchievements(uniId);
      setAchievements(ach.achievements || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleToggleVisibility = async (ach: PublicAchievement) => {
    try {
      await updatePageAchievement(uniId, ach.achievement_id, {
        competition: ach.competition,
        game_id: ach.game_id,
        season: ach.season,
        placement: ach.placement,
        team_name: ach.team_name,
        team_id: ach.team_id,
        link_url: ach.link_url,
        display_order: ach.display_order,
        is_visible: !ach.is_visible,
      } as any);
      setAchievements(prev => prev.map(a =>
        a.achievement_id === ach.achievement_id ? { ...a, is_visible: !ach.is_visible } : a
      ));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update visibility');
    }
  };

  const handleDelete = async (id: number) => {
    if (!await dialog.confirm({ message: 'Delete this achievement?', variant: 'danger' })) return;
    try {
      await deletePageAchievement(uniId, id);
      setAchievements(prev => prev.filter(a => a.achievement_id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!await dialog.confirm({ message: `Delete ${selectedIds.size} achievement${selectedIds.size !== 1 ? 's' : ''}? This cannot be undone.`, variant: 'danger' })) return;
    try {
      await bulkDeleteAchievements(uniId, [...selectedIds]);
      setAchievements(prev => prev.filter(a => !selectedIds.has(a.achievement_id)));
      setSelectedIds(new Set());
      setIsSelectMode(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === achievements.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(achievements.map(a => a.achievement_id)));
    }
  };

  const exitSelectMode = () => {
    setIsSelectMode(false);
    setSelectedIds(new Set());
  };

  if (isLoading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Achievements</h2>
        <div className="flex gap-2 flex-wrap justify-end">
          {isSelectMode ? (
            <>
              <button
                onClick={toggleSelectAll}
                className="px-3 py-2 rounded-lg text-sm border"
                style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
              >
                {selectedIds.size === achievements.length ? 'Deselect all' : 'Select all'}
              </button>
              {selectedIds.size > 0 && (
                <button
                  onClick={handleBulkDelete}
                  className="px-3 py-2 rounded-lg text-sm font-semibold"
                  style={{ backgroundColor: '#ef444422', color: '#ef4444' }}
                >
                  Delete {selectedIds.size} selected
                </button>
              )}
              <button
                onClick={exitSelectMode}
                className="px-3 py-2 rounded-lg text-sm"
                style={{ color: homeTheme.text.muted }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              {achievements.length > 0 && (
                <button
                  onClick={() => setIsSelectMode(true)}
                  className="px-4 py-2 rounded-lg text-sm border"
                  style={{ borderColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.muted }}
                >
                  Select
                </button>
              )}
              <button
                onClick={() => setShowImport(true)}
                className="px-4 py-2 rounded-lg text-sm font-semibold border"
                style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary, backgroundColor: `${homeTheme.accents.primary}11` }}
              >
                Import from NSE
              </button>
              <button
                onClick={() => { setEditing(null); setShowModal(true); }}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
                style={{ backgroundColor: homeTheme.accents.primary }}
              >
                + Add Achievement
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-sm mb-4">
          {error}
        </div>
      )}

      {achievements.length > 0 ? (
        <div className="grid grid-cols-1 gap-3">
          {achievements.sort((a, b) => a.display_order - b.display_order).map((ach) => (
            <div
              key={ach.achievement_id}
              className="flex items-center gap-4 p-4 rounded-xl border group"
              style={{
                backgroundColor: isSelectMode && selectedIds.has(ach.achievement_id)
                  ? `${homeTheme.accents.primary}11`
                  : homeTheme.background.primary,
                borderColor: isSelectMode && selectedIds.has(ach.achievement_id)
                  ? `${homeTheme.accents.primary}44`
                  : `${homeTheme.accents.primary}22`,
                cursor: isSelectMode ? 'pointer' : 'default',
              }}
              onClick={() => isSelectMode && toggleSelect(ach.achievement_id)}
            >
              {isSelectMode && (
                <input
                  type="checkbox"
                  checked={selectedIds.has(ach.achievement_id)}
                  onChange={() => toggleSelect(ach.achievement_id)}
                  onClick={e => e.stopPropagation()}
                  className="flex-shrink-0"
                />
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-bold text-sm" style={{ color: homeTheme.text.primary }}>{ach.placement}</span>
                  <span style={{ color: homeTheme.text.muted }}>·</span>
                  <span className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>{ach.competition}</span>
                  {ach.season && (
                    <span className="text-xs px-2 py-0.5 rounded bg-white/5" style={{ color: homeTheme.text.muted }}>{ach.season}</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {ach.game_id && (
                    <GameBadge game={{ game_id: ach.game_id, game_name: ach.game_name || '', image_url: ach.game_image_url }} size="xs" />
                  )}
                  <p className="text-sm truncate" style={{ color: homeTheme.text.secondary }}>
                    {ach.team_name || 'Individual'}
                  </p>
                </div>
              </div>

              {!isSelectMode && (
                <>
                  <button
                    onClick={e => { e.stopPropagation(); handleToggleVisibility(ach); }}
                    title={ach.is_visible ? 'Visible — click to hide' : 'Hidden — click to show'}
                    className="flex-shrink-0 flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full transition-colors"
                    style={ach.is_visible
                      ? { backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }
                      : { backgroundColor: '#64748b22', color: '#94a3b8' }
                    }
                  >
                    {ach.is_visible ? (
                      <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor"><path d="M10 12a2 2 0 100-4 2 2 0 000 4z"/><path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd"/></svg>
                    ) : (
                      <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3.707 2.293a1 1 0 00-1.414 1.414l14 14a1 1 0 001.414-1.414l-1.473-1.473A10.014 10.014 0 0019.542 10C18.268 5.943 14.478 3 10 3a9.958 9.958 0 00-4.512 1.074l-1.78-1.781zm4.261 4.26l1.514 1.515a2.003 2.003 0 012.45 2.45l1.514 1.514a4 4 0 00-5.478-5.478z" clipRule="evenodd"/><path d="M12.454 16.697L9.75 13.992a4 4 0 01-3.742-3.741L2.335 6.578A9.98 9.98 0 00.458 10c1.274 4.057 5.064 7 9.542 7 .847 0 1.669-.105 2.454-.303z"/></svg>
                    )}
                    {ach.is_visible ? 'Visible' : 'Hidden'}
                  </button>

                  <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => { setEditing(ach); setShowModal(true); }}
                      className="text-xs px-3 py-1 rounded-lg"
                      style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(ach.achievement_id)}
                      className="text-xs px-3 py-1 rounded-lg"
                      style={{ backgroundColor: '#ef444422', color: '#ef4444' }}
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 border-2 border-dashed rounded-2xl" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>No achievements listed yet.</p>
        </div>
      )}

      {showModal && (
        <AchievementModal uniId={uniId} initial={editing || undefined} games={games} teams={teams}
          onSave={handleSave} onClose={() => { setShowModal(false); setEditing(null); }} />
      )}

      {showImport && (
        <NseImportModal
          uniId={uniId}
          games={games}
          onImported={async () => {
            const ach = await getPageAchievements(uniId);
            setAchievements(ach.achievements || []);
            setShowImport(false);
          }}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
};

export default AchievementsManager;
