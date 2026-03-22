import { useState, useEffect } from 'react';
import homeTheme from '../../../config/homeTheme';
import {
  getPageConfig,
  updatePageConfig,
} from '../../../services/committeePageService';
import { getCommitteeTeams, getTeamPlayers } from '../../../services/committeeService';
import type { PageConfig, PageConfigPayload } from '../../../types/universityProfile';

interface CommitteeTeam {
  team_id: number;
  team_name: string;
  game_name: string;
  logo_url: string | null;
  is_visible?: boolean;
}

interface Props { uniId: number; }

type TeamVis = 'visible' | 'hidden' | 'anonymous';

const TEAM_OPTIONS: { value: TeamVis; label: string; desc: string }[] = [
  { value: 'visible',   label: 'Visible',   desc: 'Show team + all members' },
  { value: 'anonymous', label: 'Anonymous', desc: 'Show team, hide member names' },
  { value: 'hidden',    label: 'Hidden',    desc: 'Not shown publicly' },
];

interface Member { user_id: number; display_name: string; avatar_url: string | null; player_role: string | null; }

const EyeIcon = ({ open }: { open: boolean }) => open ? (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
) : (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
  </svg>
);

const TeamVisibilityManager = ({ uniId }: Props) => {
  const [teams, setTeams] = useState<CommitteeTeam[]>([]);
  const [config, setConfig] = useState<PageConfig | null>(null);
  const [teamVis, setTeamVis] = useState<Record<number, TeamVis>>({});
  const [hiddenMembers, setHiddenMembers] = useState<Record<number, number[]>>({}); // team_id → hidden user_ids
  const [expandedTeams, setExpandedTeams] = useState<Record<number, boolean>>({});
  const [members, setMembers] = useState<Record<number, Member[]>>({}); // team_id → members
  const [loadingMembers, setLoadingMembers] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([
      getCommitteeTeams(uniId),
      getPageConfig(uniId),
    ]).then(([teamsData, configData]) => {
      const teamList = teamsData.teams || [];
      setTeams(teamList);
      const cfg = configData.config;
      setConfig(cfg);
      const tv = cfg?.teams_visibility || {};
      const hiddenIds: number[] = Array.isArray(tv.hidden_team_ids) ? tv.hidden_team_ids : [];
      const anonIds: number[] = Array.isArray(tv.anonymous_team_ids) ? tv.anonymous_team_ids : [];
      const hiddenMemberMap: Record<number, number[]> = {};
      if (tv.hidden_member_ids) {
        Object.entries(tv.hidden_member_ids).forEach(([tid, uids]) => {
          hiddenMemberMap[parseInt(tid)] = uids as number[];
        });
      }
      const visMap: Record<number, TeamVis> = {};
      teamList.forEach((t: CommitteeTeam) => {
        if (hiddenIds.includes(t.team_id)) visMap[t.team_id] = 'hidden';
        else if (anonIds.includes(t.team_id)) visMap[t.team_id] = 'anonymous';
        else visMap[t.team_id] = 'visible';
      });
      setTeamVis(visMap);
      setHiddenMembers(hiddenMemberMap);
    }).finally(() => setLoading(false));
  }, [uniId]);

  const loadMembers = async (teamId: number) => {
    if (members[teamId] || loadingMembers[teamId]) return;
    setLoadingMembers(prev => ({ ...prev, [teamId]: true }));
    try {
      const data = await getTeamPlayers(uniId, teamId);
      setMembers(prev => ({ ...prev, [teamId]: (data.players || []) as Member[] }));
    } finally {
      setLoadingMembers(prev => ({ ...prev, [teamId]: false }));
    }
  };

  const toggleExpand = (teamId: number) => {
    const next = !expandedTeams[teamId];
    setExpandedTeams(prev => ({ ...prev, [teamId]: next }));
    if (next) loadMembers(teamId);
  };

  const toggleMemberHidden = (teamId: number, userId: number) => {
    setHiddenMembers(prev => {
      const cur = prev[teamId] || [];
      const next = cur.includes(userId) ? cur.filter(id => id !== userId) : [...cur, userId];
      return { ...prev, [teamId]: next };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    const hidden_team_ids = Object.entries(teamVis).filter(([, v]) => v === 'hidden').map(([k]) => parseInt(k));
    const anonymous_team_ids = Object.entries(teamVis).filter(([, v]) => v === 'anonymous').map(([k]) => parseInt(k));
    // Only include teams that actually have hidden members
    const hidden_member_ids: Record<string, number[]> = {};
    Object.entries(hiddenMembers).forEach(([tid, uids]) => {
      if (uids.length > 0) hidden_member_ids[tid] = uids;
    });
    try {
      await updatePageConfig(uniId, {
        ...(config || {}),
        social_links: config?.social_links || {},
        teams_visibility: { hidden_team_ids, anonymous_team_ids, hidden_member_ids },
      } as PageConfigPayload);
    } finally {
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  if (loading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Team Visibility</h2>
        <button onClick={handleSave} disabled={saving}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white transition-opacity"
          style={{ backgroundColor: homeTheme.accents.primary, opacity: saving ? 0.7 : 1 }}>
          {saved ? 'Saved ✓' : saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
      <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
        Control which teams and members appear on your public profile.
      </p>

      {teams.length === 0 ? (
        <p className="text-center py-12 text-sm" style={{ color: homeTheme.text.muted }}>No teams to manage.</p>
      ) : (
        <div className="space-y-3">
          {teams.map((team: CommitteeTeam) => {
            const vis = teamVis[team.team_id] || 'visible';
            const isExpanded = expandedTeams[team.team_id];
            const teamMembers = members[team.team_id] || [];
            const isLoadingM = loadingMembers[team.team_id];
            const hiddenForTeam = hiddenMembers[team.team_id] || [];
            const canShowMembers = vis !== 'hidden';

            return (
              <div key={team.team_id} className="rounded-xl border overflow-hidden"
                style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>

                {/* Team row */}
                <div className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm" style={{ color: homeTheme.text.primary }}>{team.team_name}</p>
                    <p className="text-xs" style={{ color: homeTheme.text.muted }}>{team.game_name}</p>
                  </div>

                  {/* Team-level visibility pills */}
                  <div className="flex gap-1.5">
                    {TEAM_OPTIONS.map(opt => (
                      <button key={opt.value}
                        onClick={() => setTeamVis(prev => ({ ...prev, [team.team_id]: opt.value }))}
                        title={opt.desc}
                        className="text-xs px-2.5 py-1 rounded-full transition-colors"
                        style={vis === opt.value
                          ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                          : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}>
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Expand members toggle */}
                  {canShowMembers && (
                    <button
                      onClick={() => toggleExpand(team.team_id)}
                      className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors ml-1"
                      style={{ color: homeTheme.text.muted, backgroundColor: isExpanded ? `${homeTheme.accents.primary}11` : 'transparent' }}
                      title="Show/hide member visibility controls"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                        style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                      Members
                    </button>
                  )}
                </div>

                {/* Members list */}
                {canShowMembers && isExpanded && (
                  <div className="border-t px-4 py-3 space-y-2" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
                    {isLoadingM ? (
                      <p className="text-xs text-center py-2" style={{ color: homeTheme.text.muted }}>Loading members...</p>
                    ) : teamMembers.length === 0 ? (
                      <p className="text-xs" style={{ color: homeTheme.text.muted }}>No members in this team.</p>
                    ) : (
                      <>
                        <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>
                          Click the eye to hide a member from the public page
                        </p>
                        {teamMembers.map((m: Member) => {
                          const isHidden = hiddenForTeam.includes(m.user_id);
                          return (
                            <div key={m.user_id} className="flex items-center gap-3 py-1.5 rounded-lg px-2"
                              style={{ backgroundColor: isHidden ? 'rgba(239,68,68,0.05)' : 'transparent' }}>
                              {m.avatar_url ? (
                                <img src={m.avatar_url} alt={m.display_name}
                                  className="w-7 h-7 rounded-full object-cover shrink-0" />
                              ) : (
                                <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                                  style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                                  {m.display_name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <span className="text-sm font-medium" style={{ color: isHidden ? homeTheme.text.muted : homeTheme.text.primary }}>
                                  {m.display_name}
                                </span>
                                {m.player_role && (
                                  <span className="text-xs ml-2" style={{ color: homeTheme.text.muted }}>{m.player_role}</span>
                                )}
                              </div>
                              {isHidden && (
                                <span className="text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: '#ef444422', color: '#ef4444' }}>Hidden</span>
                              )}
                              <button
                                onClick={() => toggleMemberHidden(team.team_id, m.user_id)}
                                title={isHidden ? 'Show on public page' : 'Hide from public page'}
                                className="p-1 rounded transition-colors hover:opacity-80"
                                style={{ color: isHidden ? '#ef4444' : homeTheme.text.muted }}
                              >
                                <EyeIcon open={!isHidden} />
                              </button>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TeamVisibilityManager;
