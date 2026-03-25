import { useState } from 'react';
import homeTheme from '../../../config/homeTheme';
import { previewNseAchievements, NsePreviewAchievement, bulkCreateAchievements, AchievementPayload } from '../../../services/committeePageService';
import { GameOption } from '../../shared/GameBadge';

interface Props {
  uniId: number;
  games: GameOption[];
  onImported: () => void;
  onClose: () => void;
}

const NseImportModal = ({ uniId, games, onImported, onClose }: Props) => {
  const [url, setUrl] = useState('');
  const [previews, setPreviews] = useState<NsePreviewAchievement[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  // Per-item game overrides: index → game_id (number) or null (no game)
  const [gameOverrides, setGameOverrides] = useState<Record<number, number | null>>({});
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [skippedCount, setSkippedCount] = useState(0);

  const handlePreview = async () => {
    setError('');
    setLoading(true);
    setGameOverrides({});
    try {
      const result = await previewNseAchievements(uniId, url.trim());
      setPreviews(result.achievements);
      setSelected(new Set(result.achievements.map((_, i) => i)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch NSE page');
    } finally {
      setLoading(false);
    }
  };

  const toggleAll = () => {
    if (!previews) return;
    if (selected.size === previews.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(previews.map((_, i) => i)));
    }
  };

  const toggle = (i: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  };

  const setGameOverride = (i: number, value: string) => {
    setGameOverrides(prev => ({
      ...prev,
      [i]: value === '' ? null : Number(value),
    }));
  };

  const resolvedGameId = (item: NsePreviewAchievement, i: number): number | null => {
    return i in gameOverrides ? gameOverrides[i] : item.game_id;
  };

  const handleImport = async () => {
    if (!previews || selected.size === 0) return;
    setImporting(true);
    setError('');
    try {
      const payloads: AchievementPayload[] = [...selected].map(i => {
        const item = previews[i];
        return {
          competition: item.competition,
          game_id: resolvedGameId(item, i),
          season: item.season,
          placement: item.placement,
          team_name: null,
          team_id: null,
          link_url: item.link_url,
          display_order: 0,
          is_visible: false,
        };
      });
      const result = await bulkCreateAchievements(uniId, payloads);
      setImportedCount(result.count);
      setSkippedCount(result.skipped ?? 0);
      onImported();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const overlay: React.CSSProperties = {
    position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 50, padding: '1rem',
  };
  const modal: React.CSSProperties = {
    backgroundColor: homeTheme.background.secondary,
    border: `1px solid ${homeTheme.accents.primary}33`,
    borderRadius: '1rem', padding: '1.5rem',
    width: '100%', maxWidth: '580px',
    maxHeight: '90vh', overflowY: 'auto',
  };

  return (
    <div style={overlay} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={modal}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>Import from NSE</h2>
          <button onClick={onClose} style={{ color: homeTheme.text.muted }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>

        {importedCount !== null ? (
          <div className="text-center py-8">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" className="mx-auto mb-3" stroke="#22c55e" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="font-semibold text-lg" style={{ color: homeTheme.text.primary }}>
              {importedCount} achievement{importedCount !== 1 ? 's' : ''} imported
            </p>
            <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
              {skippedCount > 0 && `${skippedCount} duplicate${skippedCount !== 1 ? 's' : ''} skipped. `}
              All imported achievements are hidden — enable them from the achievements list.
            </p>
            <button
              onClick={onClose}
              className="mt-5 px-5 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: homeTheme.accents.primary }}
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
              Paste your university's NSE page URL to preview and import achievements. Review before confirming — unmatched games can be mapped below.
            </p>

            <div className="flex gap-2 mb-4">
              <input
                type="url"
                value={url}
                onChange={e => { setUrl(e.target.value); setPreviews(null); setError(''); }}
                placeholder="https://nse.gg/universities/university-of-portsmouth/"
                className="flex-1 px-3 py-2 rounded-lg text-sm border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                  fontSize: '16px',
                }}
                onKeyDown={e => { if (e.key === 'Enter' && url.trim()) handlePreview(); }}
              />
              <button
                onClick={handlePreview}
                disabled={loading || !url.trim()}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: homeTheme.accents.primary, whiteSpace: 'nowrap' }}
              >
                {loading ? 'Fetching...' : 'Preview'}
              </button>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-sm mb-4">
                {error}
              </div>
            )}

            {previews !== null && (
              <>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                    {previews.length} achievement{previews.length !== 1 ? 's' : ''} found
                  </p>
                  <button onClick={toggleAll} className="text-xs" style={{ color: homeTheme.accents.primary }}>
                    {selected.size === previews.length ? 'Deselect all' : 'Select all'}
                  </button>
                </div>

                <div className="space-y-2 mb-5 max-h-72 overflow-y-auto pr-1">
                  {previews.map((item, i) => {
                    const hasOverride = i in gameOverrides;
                    const effectiveGameId = resolvedGameId(item, i);
                    const effectiveGame = games.find(g => g.game_id === effectiveGameId);
                    const needsMapping = !item.game_id && item.game_name && !hasOverride;

                    return (
                      <div
                        key={i}
                        className="p-3 rounded-lg"
                        style={{
                          backgroundColor: selected.has(i) ? `${homeTheme.accents.primary}11` : homeTheme.background.primary,
                          border: `1px solid ${selected.has(i) ? homeTheme.accents.primary + '44' : homeTheme.accents.primary + '11'}`,
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={selected.has(i)}
                            onChange={() => toggle(i)}
                            className="mt-1 flex-shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>{item.placement}</p>
                            <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                              {effectiveGame ? effectiveGame.game_name : (item.game_name || 'No game')}
                              {item.season && ` · ${item.season}`}
                            </p>
                          </div>
                        </div>

                        {/* Game mapping row for unmatched games */}
                        {(needsMapping || hasOverride) && (
                          <div className="mt-2 ml-6 flex items-center gap-2">
                            {needsMapping && (
                              <span className="text-xs text-amber-400 flex-shrink-0">
                                "{item.game_name}" not matched —
                              </span>
                            )}
                            <select
                              value={effectiveGameId ?? ''}
                              onChange={e => setGameOverride(i, e.target.value)}
                              onClick={e => e.stopPropagation()}
                              className="flex-1 text-xs px-2 py-1 rounded border"
                              style={{
                                backgroundColor: homeTheme.background.primary,
                                borderColor: `${homeTheme.accents.primary}44`,
                                color: homeTheme.text.primary,
                                fontSize: '13px',
                              }}
                            >
                              <option value="">No game</option>
                              {games.map(g => (
                                <option key={g.game_id} value={g.game_id}>{g.game_name}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-4" style={{ borderTop: `1px solid ${homeTheme.accents.primary}22` }}>
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                    {selected.size} of {previews.length} selected
                  </p>
                  <div className="flex gap-2">
                    <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm" style={{ color: homeTheme.text.muted }}>
                      Cancel
                    </button>
                    <button
                      onClick={handleImport}
                      disabled={importing || selected.size === 0}
                      className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                      style={{ backgroundColor: homeTheme.accents.primary }}
                    >
                      {importing ? 'Importing...' : `Import ${selected.size} selected`}
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default NseImportModal;
