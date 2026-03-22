import React, { useState } from 'react';
import homeTheme from '../../../config/homeTheme';
import { AchievementPayload } from '../../../types/universityProfile';
import { GameSelect, GameOption } from '../../shared/GameBadge';

interface TeamOption {
  team_id: number;
  team_name: string;
  game_id: number | null;
  game_name: string | null;
  created_at?: string | null;
}

interface Props {
  uniId: number;
  initial?: AchievementPayload;
  games: GameOption[];
  teams: TeamOption[];
  onSave: (data: AchievementPayload) => void;
  onClose: () => void;
}

const COMPETITION_PRESETS = ['NSE', 'NUEL', 'NUEL Varsity', 'Custom'];
const PLACEMENT_PRESETS = ['1st Place', '2nd Place', '3rd Place', 'Top 4', 'Top 8', 'Runners Up', 'Group Stage'];

const AchievementModal = ({ initial, games, teams, onSave, onClose }: Props) => {
  const [form, setForm] = useState<AchievementPayload>({
    competition: initial?.competition || 'NSE',
    game_id: initial?.game_id || null,
    season: initial?.season || '',
    placement: initial?.placement || '1st Place',
    team_name: initial?.team_name || '',
    team_id: initial?.team_id || null,
    link_url: initial?.link_url || '',
    display_order: initial?.display_order || 0,
    is_visible: initial?.is_visible !== false,
  });
  const [customComp, setCustomComp] = useState(!COMPETITION_PRESETS.slice(0, -1).includes(initial?.competition || 'NSE'));
  const [customPlacement, setCustomPlacement] = useState(!PLACEMENT_PRESETS.includes(initial?.placement || '1st Place'));

  const set = <K extends keyof AchievementPayload>(k: K, v: AchievementPayload[K]) => 
    setForm(prev => ({ ...prev, [k]: v }));

  const handleTeamSelect = (teamId: string) => {
    const id = teamId ? parseInt(teamId) : null;
    const team = teams.find(t => t.team_id === id);
    set('team_id', id);
    if (team) {
      set('team_name', team.team_name);
    } else {
      set('team_name', '');
    }
  };

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto" style={{ backgroundColor: homeTheme.background.secondary }}>
        <h3 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>
          {initial ? 'Edit Achievement' : 'Add Achievement'}
        </h3>

        {/* Competition */}
        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Competition</label>
          <div className="flex gap-2 flex-wrap mb-2">
            {COMPETITION_PRESETS.map(p => (
              <button key={p} onClick={() => { const isCustom = p === 'Custom'; setCustomComp(isCustom); if (!isCustom) set('competition', p); }}
                className="px-3 py-1 rounded-full text-sm transition-colors"
                style={(!customComp && form.competition === p) || (customComp && p === 'Custom')
                  ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                  : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}>
                {p}
              </button>
            ))}
          </div>
          {customComp && (
            <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
              placeholder="Competition name" value={form.competition}
              onChange={e => set('competition', e.target.value)} />
          )}
        </div>

        {/* Game */}
        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Game (optional)</label>
          <GameSelect
            games={games}
            value={form.game_id ?? ''}
            onChange={id => set('game_id', id ? parseInt(id) : null)}
            placeholder="None"
            style={{
              '--gs-bg': homeTheme.background.primary,
              '--gs-border': `${homeTheme.accents.primary}33`,
              '--gs-text': homeTheme.text.primary,
              '--gs-muted': homeTheme.text.muted,
            } as React.CSSProperties}
          />
        </div>

        {/* Season */}
        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Season (optional)</label>
          <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
            placeholder="e.g. 2024-25" value={form.season || ''} onChange={e => set('season', e.target.value)} />
        </div>

        {/* Placement */}
        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Placement</label>
          <div className="flex gap-2 flex-wrap mb-2">
            {PLACEMENT_PRESETS.map(p => (
              <button key={p} onClick={() => { setCustomPlacement(false); set('placement', p); }}
                className="px-3 py-1 rounded-full text-sm transition-colors"
                style={!customPlacement && form.placement === p
                  ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                  : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}>
                {p}
              </button>
            ))}
            <button onClick={() => setCustomPlacement(true)}
              className="px-3 py-1 rounded-full text-sm transition-colors"
              style={customPlacement
                ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}>
              Custom
            </button>
          </div>
          {customPlacement && (
            <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
              placeholder="e.g. Semi-finalist" value={form.placement}
              onChange={e => set('placement', e.target.value)} />
          )}
        </div>

        {/* Linked Team */}
        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Linked Team (optional)</label>
          <select
            className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
            style={inputStyle}
            value={form.team_id ?? ''}
            onChange={e => handleTeamSelect(e.target.value)}
          >
            <option value="">None (enter team name below)</option>
            {teams.map(t => {
              const date = t.created_at
                ? new Date(t.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                : null;
              const label = [t.game_name, date ? `created ${date}` : null].filter(Boolean).join(' · ');
              return (
                <option key={t.team_id} value={t.team_id}>
                  {t.team_name}{label ? ` (${label})` : ''}
                </option>
              );
            })}
          </select>
        </div>

        {/* Team name (manual override or auto-filled) */}
        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>
            Team Name {form.team_id ? '(auto-filled from linked team)' : '(optional)'}
          </label>
          <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
            placeholder="e.g. Varsity A" value={form.team_name || ''} onChange={e => set('team_name', e.target.value)} />
        </div>

        {/* Link */}
        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Link URL (optional)</label>
          <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
            placeholder="https://..." value={form.link_url || ''} onChange={e => set('link_url', e.target.value)} />
        </div>

        {/* Visibility */}
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" checked={form.is_visible} onChange={e => set('is_visible', e.target.checked)} className="rounded" />
          <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Visible on public page</span>
        </label>

        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border text-sm"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}>
            Cancel
          </button>
          <button onClick={() => onSave(form)}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: homeTheme.accents.primary }}>
            {initial ? 'Save Changes' : 'Add Achievement'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AchievementModal;
