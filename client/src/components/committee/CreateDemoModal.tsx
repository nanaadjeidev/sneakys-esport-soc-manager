import React, { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';
import * as publicService from '../../services/publicService';
import TemplateSelector from '../templates/TemplateSelector';

interface Game {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
}

interface CreateDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  uniId: number;
  onDemoCreated: (trialSessionId: number) => void;
}

const CreateDemoModal: React.FC<CreateDemoModalProps> = ({ isOpen, onClose, uniId, onDemoCreated }) => {
  const [games, setGames] = useState<Game[]>([]);
  const [gameId, setGameId] = useState<string>('');
  const [playerCount, setPlayerCount] = useState<number>(12);
  const [title, setTitle] = useState<string>('');
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setLoadingGames(true);
    Promise.all([
      committeeService.getMyPermissions(uniId),
      publicService.getGames(),
    ])
      .then(([permData, gamesData]) => {
        const permissions = (permData as any).permissions || [];
        const managedIds = new Set<number>();
        permissions.forEach((p: any) => {
          if (p.permission_type === 'admin') managedIds.add(-1);
          else if (p.permission_type === 'manage_teams') {
            if (p.game_id) managedIds.add(p.game_id);
            else managedIds.add(-1);
          }
        });
        const allGames: Game[] = (gamesData as any).games || [];
        const filtered = managedIds.has(-1) ? allGames : allGames.filter(g => managedIds.has(g.game_id));
        setGames(filtered);
        if (filtered.length === 1) setGameId(filtered[0].game_id.toString());
      })
      .catch(err => setError(err.message || 'Failed to load games'))
      .finally(() => setLoadingGames(false));
  }, [isOpen, uniId]);

  const handleTemplateSelect = (template: any) => {
    if (template) {
      setTemplateId(template.template_id);
      setGameId(template.game_id.toString());
    } else {
      setTemplateId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameId) { setError('Please select a game'); return; }
    setLoading(true);
    setError(null);
    try {
      const payload: { game_id: number; player_count: number; title?: string; template_id?: number | null } = {
        game_id: parseInt(gameId),
        player_count: playerCount,
        template_id: templateId || null,
      };
      if (title.trim()) payload.title = title.trim();
      const result = await committeeService.createDemoTrial(uniId, payload);
      onDemoCreated(result.trial_session_id);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create demo session');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (loading) return;
    setGameId('');
    setPlayerCount(12);
    setTitle('');
    setTemplateId(null);
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  const selectedGameId = gameId ? parseInt(gameId) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}>
      <div
        className="w-full max-w-md rounded-xl shadow-2xl flex flex-col"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}33`,
          maxHeight: '90vh',
        }}
      >
        {/* Header — fixed */}
        <div className="flex items-start justify-between px-5 py-4 flex-shrink-0" style={{ borderBottom: `1px solid ${homeTheme.accents.primary}22` }}>
          <div>
            <h2 className="text-base font-bold" style={{ color: homeTheme.text.primary }}>Create Demo Session</h2>
            <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
              Practise trial running with synthetic players. Multiple committee members can join simultaneously.
            </p>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg ml-3 flex-shrink-0 transition-colors"
            style={{ color: homeTheme.text.muted }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 px-5 py-4 space-y-4">
          {error && (
            <div className="p-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)' }}>
              {error}
            </div>
          )}

          {/* Game selector */}
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: homeTheme.text.secondary }}>
              Game
            </label>
            {loadingGames ? (
              <div className="text-sm" style={{ color: homeTheme.text.muted }}>Loading...</div>
            ) : games.length === 0 ? (
              <div className="text-sm" style={{ color: homeTheme.text.muted }}>
                No games available. You need manage_teams permission for at least one game.
              </div>
            ) : (
              <select
                value={gameId}
                onChange={e => { setGameId(e.target.value); setTemplateId(null); }}
                className="w-full px-3 py-2 rounded-lg text-sm"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  border: `1px solid ${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                  fontSize: '16px',
                }}
                required
              >
                <option value="">Select a game...</option>
                {games.map(g => (
                  <option key={g.game_id} value={g.game_id}>{g.game_name}</option>
                ))}
              </select>
            )}
          </div>

          {/* Template selector — shown once a game is chosen */}
          {selectedGameId > 0 && (
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: homeTheme.text.secondary }}>
                Template <span style={{ color: homeTheme.text.muted }}>(optional)</span>
              </label>
              <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
                Using a template pre-configures roles, metrics, and character mappings for the demo session.
              </p>
              <TemplateSelector
                gameId={selectedGameId}
                onSelect={handleTemplateSelect}
                selectedTemplateId={templateId}
              />
            </div>
          )}

          {/* Player count */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                Synthetic players
              </label>
              <span className="text-sm font-bold" style={{ color: homeTheme.accents.primary }}>
                {playerCount}
              </span>
            </div>
            <input
              type="range"
              min={4}
              max={32}
              step={1}
              value={playerCount}
              onChange={e => setPlayerCount(parseInt(e.target.value))}
              className="w-full"
              style={{ accentColor: homeTheme.accents.primary }}
            />
            <div className="flex justify-between text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
              <span>4</span>
              <span>32</span>
            </div>
          </div>

          {/* Optional title */}
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: homeTheme.text.secondary }}>
              Session name <span style={{ color: homeTheme.text.muted }}>(optional)</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. OW2 Committee Practice"
              maxLength={200}
              className="w-full px-3 py-2 rounded-lg text-sm"
              style={{
                backgroundColor: homeTheme.background.primary,
                border: `1px solid ${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
                fontSize: '16px',
              }}
            />
          </div>

          {/* Info note */}
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Sessions expire after 24 hours. Metrics, lobby mode, and rank bias are configured on the pre-trial page before starting.
          </p>

          {/* Actions — inside form so they scroll with content on very small screens */}
          <div className="flex gap-3 pt-1 pb-1">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors"
              style={{ backgroundColor: `${homeTheme.accents.primary}15`, color: homeTheme.text.secondary }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !gameId || loadingGames}
              className="flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors"
              style={{
                backgroundColor: loading || !gameId ? `${homeTheme.accents.secondary}55` : homeTheme.accents.secondary,
                color: 'white',
              }}
            >
              {loading ? 'Creating...' : 'Create Demo Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateDemoModal;
