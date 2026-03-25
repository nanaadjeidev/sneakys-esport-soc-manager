import { useState, useEffect } from 'react';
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
  const [achievements, setAchievements] = useState<PublicAchievement[]>([]);
  const [games, setGames] = useState<GameOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState<PublicAchievement | null>(null);
  const [error, setError] = useState('');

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
      // Refresh list
      const ach = await getPageAchievements(uniId);
      setAchievements(ach.achievements || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this achievement?')) return;
    try {
      await deletePageAchievement(uniId, id);
      setAchievements(prev => prev.filter(a => a.achievement_id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  if (isLoading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Achievements</h2>
        <div className="flex gap-2">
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
            <div key={ach.achievement_id} className="flex items-center gap-4 p-4 rounded-xl border group"
              style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-bold text-sm" style={{ color: homeTheme.text.primary }}>{ach.placement}</span>
                  <span style={{ color: homeTheme.text.muted }}>·</span>
                  <span className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>{ach.competition}</span>
                  {ach.season && (
                    <span className="text-xs px-2 py-0.5 rounded bg-white/5" style={{ color: homeTheme.text.muted }}>{ach.season}</span>
                  )}
                </div>
                <div className="flex items-center gap-3" style={{ color: homeTheme.text.secondary }}>
                  {ach.game_id && (
                    <GameBadge game={{ game_id: ach.game_id, game_name: ach.game_name || '', image_url: ach.game_image_url }} size="xs" />
                  )}
                  <p className="text-sm truncate" style={{ color: homeTheme.text.secondary }}>
                    {ach.team_name || 'Individual'}
                  </p>
                </div>
              </div>

              {!ach.is_visible && (
                <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: '#64748b22', color: '#94a3b8' }}>Hidden</span>
              )}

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
