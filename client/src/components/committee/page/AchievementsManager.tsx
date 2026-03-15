import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import homeTheme from '../../../config/homeTheme';
import AchievementModal from './AchievementModal';
import { PublicAchievement, AchievementPayload } from '../../../types/universityProfile';
import { GameBadge, GameOption } from '../../shared/GameBadge';
import {
  getAchievements,
  createAchievement,
  updateAchievement,
  deleteAchievement,
} from '../../../services/committeePageService';
import { getGames } from '../../../services/publicService';
import { getCommitteeTeams } from '../../../services/committeeService';

interface TeamOption {
  team_id: number;
  team_name: string;
  game_id: number | null;
  game_name: string | null;
}

interface Props { uniId: number; }

const compColor = (c: string): string => {
  const lc = c.toLowerCase();
  if (lc.includes('nse')) return '#16a34a';
  if (lc.includes('nuel varsity')) return '#7c3aed';
  if (lc.includes('nuel')) return '#2563eb';
  return '#4f46e5';
};

const AchievementsManager = ({ uniId }: Props) => {
  const [achievements, setAchievements] = useState<PublicAchievement[]>([]);
  const [games, setGames] = useState<GameOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<PublicAchievement | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      getAchievements(uniId),
      getGames().catch(() => ({ games: [] })),
      getCommitteeTeams(uniId).catch(() => ({ teams: [] })),
    ]).then(([ach, gm, tm]) => {
      setAchievements(ach.achievements || []);
      setGames(gm.games || []);
      setTeams(tm.teams || []);
    }).finally(() => setIsLoading(false));
  }, [uniId]);

  const handleSave = async (data: AchievementPayload) => {
    try {
      if (editing) {
        await updateAchievement(uniId, editing.achievement_id, data);
        setAchievements(prev => prev.map(a =>
          a.achievement_id === editing.achievement_id
            ? { ...a, ...data, game_name: games.find(g => g.game_id === data.game_id)?.game_name ?? a.game_name }
            : a
        ));
      } else {
        const json = await createAchievement(uniId, data);
        setAchievements(prev => [...prev, json.achievement as unknown as PublicAchievement]);
      }
      setShowModal(false);
      setEditing(null);
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this achievement?')) return;
    try {
      await deleteAchievement(uniId, id);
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
        <button onClick={() => { setEditing(null); setShowModal(true); }}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: homeTheme.accents.primary }}>
          + Add Achievement
        </button>
      </div>
      {error && (
        <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm mb-4">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <span>{error}</span>
        </div>
      )}
      {achievements.length === 0 ? (
        <p className="text-center py-12 text-sm" style={{ color: homeTheme.text.muted }}>No achievements yet. Add your first!</p>
      ) : (
        <div className="space-y-3">
          {achievements.map(a => (
            <div key={a.achievement_id} className="flex items-center gap-4 p-4 rounded-xl border"
              style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>
              <span className="text-xs font-bold px-2 py-1 rounded-full shrink-0"
                style={{ backgroundColor: `${compColor(a.competition)}22`, color: compColor(a.competition) }}>
                {a.competition}
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm" style={{ color: homeTheme.text.primary }}>{a.placement}</p>
                <p className="text-xs truncate flex items-center gap-1 flex-wrap" style={{ color: homeTheme.text.muted }}>
                  {a.game_name ? (
                    <GameBadge
                      game={{ game_id: a.game_id!, game_name: a.game_name, image_url: a.game_image_url }}
                      size="xs"
                    />
                  ) : 'All Games'}
                  {a.season ? ` · ${a.season}` : ''}
                  {a.team_name && (
                    <>
                      {' · '}
                      {a.team_id ? (
                        <Link
                          to={`/team/${a.team_id}`}
                          className="underline underline-offset-2 hover:opacity-80 inline-flex items-center gap-0.5"
                          style={{ color: homeTheme.accents.primary }}
                          onClick={e => e.stopPropagation()}
                        >
                          {a.team_name}
                          <svg className="w-3 h-3 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </Link>
                      ) : a.team_name}
                    </>
                  )}
                </p>
              </div>
              {!a.is_visible && (
                <span className="text-xs px-2 py-0.5 rounded-full shrink-0" style={{ backgroundColor: '#64748b22', color: '#94a3b8' }}>Hidden</span>
              )}
              <div className="flex gap-2 shrink-0">
                <button onClick={() => { setEditing(a); setShowModal(true); }}
                  className="text-xs px-3 py-1 rounded-lg"
                  style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                  Edit
                </button>
                <button onClick={() => handleDelete(a.achievement_id)}
                  className="text-xs px-3 py-1 rounded-lg"
                  style={{ backgroundColor: '#ef444422', color: '#ef4444' }}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {showModal && (
        <AchievementModal uniId={uniId} initial={editing} games={games} teams={teams}
          onSave={handleSave} onClose={() => { setShowModal(false); setEditing(null); }} />
      )}
    </div>
  );
};

export default AchievementsManager;
