import React, { useEffect, useState } from 'react';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';
import type { TrialDiscordMember, TrialDiscordRole } from '../../services/committeeService';

interface DiscordMemberPickerProps {
  uniId: number;
  trialSessionId: number;
  selected: TrialDiscordMember[];
  onChange: (selected: TrialDiscordMember[]) => void;
}

const SEARCH_DEBOUNCE_MS = 300;

const inputStyle = {
  backgroundColor: homeTheme.background.tertiary,
  borderColor: `${homeTheme.accents.primary}33`,
  color: homeTheme.text.primary,
  fontSize: '16px',
};

export function DiscordMemberPicker({ uniId, trialSessionId, selected, onChange }: DiscordMemberPickerProps) {
  const [roles, setRoles] = useState<TrialDiscordRole[]>([]);
  const [query, setQuery] = useState('');
  const [roleId, setRoleId] = useState('');
  const [members, setMembers] = useState<TrialDiscordMember[]>([]);
  const [total, setTotal] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    committeeService.getTrialDiscordRoles(uniId, trialSessionId)
      .then(data => setRoles(data?.roles || []))
      .catch(() => setRoles([]));
  }, [uniId, trialSessionId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await committeeService.searchTrialDiscordMembers(uniId, trialSessionId, { q: query.trim(), roleId: roleId || null });
        if (cancelled) return;
        setMembers(data?.members || []);
        setTotal(data?.total || 0);
        setTruncated(Boolean(data?.truncated));
        setError(null);
      } catch (err: unknown) {
        if (cancelled) return;
        setMembers([]);
        setError(err instanceof Error ? err.message : 'Failed to load Discord members');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [uniId, trialSessionId, query, roleId]);

  const selectedIds = new Set(selected.map(m => m.id));
  const selectable = members.filter(m => !m.already_added);
  const allShownSelected = selectable.length > 0 && selectable.every(m => selectedIds.has(m.id));

  const toggle = (member: TrialDiscordMember) => {
    onChange(selectedIds.has(member.id) ? selected.filter(m => m.id !== member.id) : [...selected, member]);
  };

  const toggleAllShown = () => {
    if (allShownSelected) {
      const shown = new Set(selectable.map(m => m.id));
      onChange(selected.filter(m => !shown.has(m.id)));
    } else {
      onChange([...selected, ...selectable.filter(m => !selectedIds.has(m.id))]);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: homeTheme.text.muted }} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search server members"
            aria-label="Search Discord server members"
            className="w-full pl-9 pr-3 py-2 rounded-lg border min-h-[44px]"
            style={inputStyle}
          />
        </div>
        <select
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
          aria-label="Filter by Discord role"
          className="sm:w-48 px-3 py-2 rounded-lg border min-h-[44px]"
          style={inputStyle}
        >
          <option value="">All roles</option>
          {roles.map(role => (
            <option key={role.id} value={role.id}>{role.name}</option>
          ))}
        </select>
      </div>

      {error ? (
        <div role="alert" className="p-3 rounded-lg border text-sm" style={{ borderColor: '#ef4444', backgroundColor: '#ef444411', color: '#ef4444' }}>
          {error}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs" style={{ color: homeTheme.text.muted }}>
            <span aria-live="polite">
              {loading ? 'Loading members...' : truncated ? `Showing ${members.length} of ${total} members, refine your search to see more` : `${total} member${total === 1 ? '' : 's'}`}
            </span>
            {selectable.length > 0 && (
              <button
                type="button"
                onClick={toggleAllShown}
                className="px-2 py-1 rounded font-medium min-h-[44px] sm:min-h-0"
                style={{ color: homeTheme.accents.primary }}
              >
                {allShownSelected ? 'Clear shown' : 'Select all shown'}
              </button>
            )}
          </div>

          <ul
            className="max-h-64 overflow-y-auto rounded-lg border divide-y"
            style={{ borderColor: `${homeTheme.accents.primary}22` }}
            aria-label="Discord server members"
            aria-busy={loading}
          >
            {!loading && members.length === 0 && (
              <li className="p-4 text-sm text-center" style={{ color: homeTheme.text.muted }}>No members match this search.</li>
            )}
            {members.map(member => {
              const checked = selectedIds.has(member.id);
              return (
                <li key={member.id} style={{ borderColor: `${homeTheme.accents.primary}11` }}>
                  <label
                    className={`flex items-center gap-3 px-3 py-2 min-h-[44px] ${member.already_added ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                    style={checked ? { backgroundColor: `${homeTheme.accents.primary}18` } : undefined}
                  >
                    <input
                      type="checkbox"
                      checked={checked || member.already_added}
                      disabled={member.already_added}
                      onChange={() => toggle(member)}
                      className="w-4 h-4 shrink-0"
                    />
                    <img src={member.avatar_url} alt="" className="w-8 h-8 rounded-full shrink-0" loading="lazy" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>{member.display_name}</span>
                      <span className="block text-xs truncate" style={{ color: homeTheme.text.muted }}>@{member.username}</span>
                    </span>
                    {member.already_added ? (
                      <span className="text-xs shrink-0" style={{ color: homeTheme.text.muted }}>On trial</span>
                    ) : member.has_platform_account ? (
                      <span className="text-xs shrink-0" style={{ color: homeTheme.accents.primary }}>Has account</span>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Selected members">
          {selected.map(member => (
            <span key={member.id} className="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-full text-xs" style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.primary }}>
              {member.display_name}
              <button
                type="button"
                onClick={() => toggle(member)}
                aria-label={`Remove ${member.display_name}`}
                className="p-1 rounded-full"
                style={{ color: homeTheme.text.muted }}
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default DiscordMemberPicker;
