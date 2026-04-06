import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

interface University {
  uni_id: number;
  uni_name: string;
  url_slug: string;
  support_server_role_id: string | null;
  accent_color: string | null;
  logo_url: string | null;
}

interface Game {
  game_id: number;
  game_name: string;
  image_url: string | null;
  discord_role_id: string | null;
}

interface SupportServerConfig {
  support_server_id: string | null;
  support_server_invite: string | null;
  support_server_name: string | null;
  support_server_committee_role_id: string | null;
  support_server_admin_role_id: string | null;
  support_server_president_role_id: string | null;
  support_server_scrim_roles_channel_id: string | null;
  support_server_scrims_channel_id: string | null;
  patch_notes_channel_id: string | null;
  patch_notes_format: 'embed' | 'plain';
  patch_notes_ping: string;
  universities: University[];
  games: Game[];
}

const SUPPORT_SERVER_ID = '1484526844429471867';

const DiscordIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
  </svg>
);

const LinkIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
  </svg>
);

const CheckIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
  </svg>
);

export default function SupportServerManager() {
  const [config, setConfig] = useState<SupportServerConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Local edit state for global config fields
  const [invite, setInvite] = useState('');
  const [serverName, setServerName] = useState('');
  const [committeeRoleId, setCommitteeRoleId] = useState('');
  const [adminRoleId, setAdminRoleId] = useState('');
  const [presidentRoleId, setPresidentRoleId] = useState('');
  const [scrimRolesChannelId, setScrimRolesChannelId] = useState('');
  const [scrimsChannelId, setScrimsChannelId] = useState('');
  const [patchNotesChannelId, setPatchNotesChannelId] = useState('');
  const [patchNotesFormat, setPatchNotesFormat] = useState<'embed' | 'plain'>('embed');
  const [patchNotesPing, setPatchNotesPing] = useState('everyone');

  // Per-university role editing
  const [uniRoles, setUniRoles] = useState<Record<number, string>>({});
  const [savingUniId, setSavingUniId] = useState<number | null>(null);
  const [uniSaveError, setUniSaveError] = useState<string | null>(null);
  const [creatingRoleForUni, setCreatingRoleForUni] = useState<number | null>(null);

  // Per-game Discord role editing
  const [gameRoles, setGameRoles] = useState<Record<number, string>>({});
  const [savingGameId, setSavingGameId] = useState<number | null>(null);
  const [gameSaveError, setGameSaveError] = useState<string | null>(null);

  // Manual sync
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  // Scrim roles message
  const [postingScrimRoles, setPostingScrimRoles] = useState(false);
  const [scrimRolesResult, setScrimRolesResult] = useState<string | null>(null);

  // Bulk create game roles
  const [creatingAllGameRoles, setCreatingAllGameRoles] = useState(false);
  const [createAllGameRolesResult, setCreateAllGameRolesResult] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/support-server', { credentials: 'include' })
      .then(r => r.json())
      .then(data => {
        setConfig(data);
        setInvite(data.support_server_invite || '');
        setServerName(data.support_server_name || '');
        setCommitteeRoleId(data.support_server_committee_role_id || '');
        setAdminRoleId(data.support_server_admin_role_id || '');
        setPresidentRoleId(data.support_server_president_role_id || '');
        setScrimRolesChannelId(data.support_server_scrim_roles_channel_id || '');
        setScrimsChannelId(data.support_server_scrims_channel_id || '');
        setPatchNotesChannelId(data.patch_notes_channel_id || '');
        setPatchNotesFormat(data.patch_notes_format === 'plain' ? 'plain' : 'embed');
        setPatchNotesPing(data.patch_notes_ping || 'everyone');
        const roles: Record<number, string> = {};
        for (const uni of data.universities || []) {
          roles[uni.uni_id] = uni.support_server_role_id || '';
        }
        setUniRoles(roles);
        const gRoles: Record<number, string> = {};
        for (const game of data.games || []) {
          gRoles[game.game_id] = game.discord_role_id || '';
        }
        setGameRoles(gRoles);
      })
      .catch(() => setError('Failed to load support server configuration'))
      .finally(() => setLoading(false));
  }, []);

  const handleSaveConfig = async () => {
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const res = await fetch('/api/admin/support-server', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          support_server_id: SUPPORT_SERVER_ID,
          support_server_invite: invite || null,
          support_server_name: serverName || null,
          support_server_committee_role_id: committeeRoleId || null,
          support_server_admin_role_id: adminRoleId || null,
          support_server_president_role_id: presidentRoleId || null,
          support_server_scrim_roles_channel_id: scrimRolesChannelId || null,
          support_server_scrims_channel_id: scrimsChannelId || null,
          patch_notes_channel_id: patchNotesChannelId || null,
          patch_notes_format: patchNotesFormat,
          patch_notes_ping: patchNotesPing || 'everyone',
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        setSaveError(data.error || 'Failed to save');
      } else {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch {
      setSaveError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRole = async (uniId: number) => {
    setCreatingRoleForUni(uniId);
    setUniSaveError(null);
    try {
      const res = await fetch(`/api/admin/support-server/university/${uniId}/create-role`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setUniSaveError(data.error || 'Failed to create role');
      } else {
        setUniRoles(r => ({ ...r, [uniId]: data.role_id }));
        setConfig(prev => prev ? {
          ...prev,
          universities: prev.universities.map(u =>
            u.uni_id === uniId ? { ...u, support_server_role_id: data.role_id } : u
          ),
        } : prev);
      }
    } catch {
      setUniSaveError('Network error. Please try again.');
    } finally {
      setCreatingRoleForUni(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await fetch('/api/admin/support-server/sync-all', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncResult(`Error: ${data.error || 'Failed to sync'}`);
      } else {
        setSyncResult(`Synced ${data.members_synced} members`);
        setTimeout(() => setSyncResult(null), 4000);
      }
    } catch {
      setSyncResult('Network error. Please try again.');
    } finally {
      setSyncing(false);
    }
  };

  const handlePostScrimRoles = async () => {
    setPostingScrimRoles(true);
    setScrimRolesResult(null);
    try {
      const res = await fetch('/api/admin/support-server/post-scrim-roles', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setScrimRolesResult(`Error: ${data.error || 'Failed to post'}`);
      } else {
        setScrimRolesResult('Message posted/updated');
        setTimeout(() => setScrimRolesResult(null), 4000);
      }
    } catch {
      setScrimRolesResult('Network error. Please try again.');
    } finally {
      setPostingScrimRoles(false);
    }
  };

  const handleCreateAllGameRoles = async () => {
    setCreatingAllGameRoles(true);
    setCreateAllGameRolesResult(null);
    try {
      const res = await fetch('/api/admin/support-server/games/create-all-roles', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateAllGameRolesResult(`Error: ${data.error || 'Failed'}`);
      } else {
        const msg = `Created ${data.created.length} role(s)${data.failed.length ? `, ${data.failed.length} failed` : ''}`;
        setCreateAllGameRolesResult(msg);
        // Refresh to show new role IDs
        const refreshed = await fetch('/api/admin/support-server', { credentials: 'include' }).then(r => r.json());
        setConfig(refreshed);
        const gRoles: Record<number, string> = {};
        for (const game of refreshed.games || []) gRoles[game.game_id] = game.discord_role_id || '';
        setGameRoles(gRoles);
        setTimeout(() => setCreateAllGameRolesResult(null), 5000);
      }
    } catch {
      setCreateAllGameRolesResult('Network error. Please try again.');
    } finally {
      setCreatingAllGameRoles(false);
    }
  };

  const handleSaveGameRole = async (gameId: number) => {
    setSavingGameId(gameId);
    setGameSaveError(null);
    try {
      const res = await fetch(`/api/admin/support-server/game/${gameId}/role`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discord_role_id: gameRoles[gameId] || null }),
      });
      if (!res.ok) {
        const data = await res.json();
        setGameSaveError(data.error || 'Failed to save');
      }
    } catch {
      setGameSaveError('Network error. Please try again.');
    } finally {
      setSavingGameId(null);
    }
  };

  const handleSaveUniRole = async (uniId: number) => {
    setSavingUniId(uniId);
    setUniSaveError(null);
    try {
      const res = await fetch(`/api/admin/support-server/university/${uniId}/role`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ support_server_role_id: uniRoles[uniId] || null }),
      });
      if (!res.ok) {
        const data = await res.json();
        setUniSaveError(data.error || 'Failed to save');
      }
    } catch {
      setUniSaveError('Network error. Please try again.');
    } finally {
      setSavingUniId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div
            key={i}
            className="h-16 rounded-xl animate-pulse"
            style={{ backgroundColor: homeTheme.background.secondary }}
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-sm" style={{ color: '#f87171' }}>{error}</p>
    );
  }

  const cardStyle = {
    backgroundColor: homeTheme.background.secondary,
    border: `1px solid ${homeTheme.accents.primary}22`,
    borderRadius: '0.75rem',
    padding: '1.5rem',
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.75rem',
    fontWeight: 600,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    marginBottom: '0.375rem',
    color: homeTheme.text.muted,
  };

  const inputStyle = {
    width: '100%',
    padding: '0.5rem 0.75rem',
    borderRadius: '0.5rem',
    fontSize: '0.875rem',
    backgroundColor: homeTheme.background.primary,
    color: homeTheme.text.primary,
    border: `1px solid ${homeTheme.accents.primary}33`,
    outline: 'none',
  };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ backgroundColor: '#5865f222' }}
        >
          <span style={{ color: '#5865f2' }}><DiscordIcon /></span>
        </div>
        <div>
          <h1 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>
            Support Server
          </h1>
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            Configure the platform Discord support server and role assignments
          </p>
        </div>
      </div>

      {/* Server info */}
      <div style={cardStyle}>
        <div className="flex items-center gap-3 mb-4 pb-4" style={{ borderBottom: `1px solid ${homeTheme.accents.primary}22` }}>
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: '#5865f222' }}
          >
            <span style={{ color: '#5865f2' }}><DiscordIcon /></span>
          </div>
          <div>
            <p className="font-semibold text-sm" style={{ color: homeTheme.text.primary }}>
              {serverName || 'Platform Support Server'}
            </p>
            <p className="text-xs font-mono" style={{ color: homeTheme.text.muted }}>
              ID: {SUPPORT_SERVER_ID}
            </p>
          </div>
          <div
            className="ml-auto text-xs px-2 py-0.5 rounded-full font-medium"
            style={{ backgroundColor: '#10b98122', color: '#10b981' }}
          >
            Configured
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label style={labelStyle}>Server Display Name</label>
            <input
              type="text"
              style={inputStyle}
              value={serverName}
              onChange={e => setServerName(e.target.value)}
              placeholder="e.g. Esport Soc Hub"
            />
          </div>

          <div>
            <label style={labelStyle}>
              <span className="flex items-center gap-1">
                <LinkIcon />
                Invite Link
              </span>
            </label>
            <input
              type="url"
              style={inputStyle}
              value={invite}
              onChange={e => setInvite(e.target.value)}
              placeholder="https://discord.gg/..."
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Shown on dashboards for users not yet in the server
            </p>
          </div>

          <div>
            <label style={labelStyle}>Committee Role ID</label>
            <input
              type="text"
              style={inputStyle}
              value={committeeRoleId}
              onChange={e => setCommitteeRoleId(e.target.value)}
              placeholder="Discord role snowflake ID"
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Assigned to any active committee member across all universities
            </p>
          </div>

          <div>
            <label style={labelStyle}>Platform Admin Role ID</label>
            <input
              type="text"
              style={inputStyle}
              value={adminRoleId}
              onChange={e => setAdminRoleId(e.target.value)}
              placeholder="Discord role snowflake ID"
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Assigned to platform admins only
            </p>
          </div>

          <div>
            <label style={labelStyle}>President Role ID</label>
            <input
              type="text"
              style={inputStyle}
              value={presidentRoleId}
              onChange={e => setPresidentRoleId(e.target.value)}
              placeholder="Discord role snowflake ID"
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Assigned to university presidents (via committee role or pre-assigned ID)
            </p>
          </div>

          <div>
            <label style={labelStyle}>Scrim Roles Channel ID</label>
            <input
              type="text"
              style={inputStyle}
              value={scrimRolesChannelId}
              onChange={e => setScrimRolesChannelId(e.target.value)}
              placeholder="Discord channel snowflake ID"
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Channel where the game ping role selection message is posted
            </p>
          </div>

          <div>
            <label style={labelStyle}>Scrims Announcements Channel ID</label>
            <input
              type="text"
              style={inputStyle}
              value={scrimsChannelId}
              onChange={e => setScrimsChannelId(e.target.value)}
              placeholder="Discord channel snowflake ID"
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Channel where new scrim requests are announced with role pings
            </p>
          </div>

          <div>
            <label style={labelStyle}>Patch Notes Channel ID</label>
            <input
              type="text"
              style={inputStyle}
              value={patchNotesChannelId}
              onChange={e => setPatchNotesChannelId(e.target.value)}
              placeholder="Discord channel snowflake ID"
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Channel where platform changelog entries are announced with @everyone
            </p>
          </div>

          <div>
            <label style={labelStyle}>Patch Notes Format</label>
            <div className="flex gap-2 mt-1">
              {(['embed', 'plain'] as const).map(opt => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPatchNotesFormat(opt)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-all"
                  style={{
                    backgroundColor: patchNotesFormat === opt ? `${homeTheme.accents.primary}22` : 'transparent',
                    borderColor: patchNotesFormat === opt ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                    color: patchNotesFormat === opt ? homeTheme.accents.primary : homeTheme.text.muted,
                  }}
                >
                  {opt === 'embed' ? 'Rich Embed' : 'Plain Message'}
                </button>
              ))}
            </div>
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Rich Embed formats sections as Discord embed fields. Plain Message sends formatted Markdown text.
            </p>
          </div>

          <div>
            <label style={labelStyle}>Patch Notes Ping</label>
            <div className="flex gap-2 mt-1 flex-wrap">
              {([['everyone', '@everyone'], ['none', 'No ping']] as const).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPatchNotesPing(val)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-all"
                  style={{
                    backgroundColor: patchNotesPing === val ? `${homeTheme.accents.primary}22` : 'transparent',
                    borderColor: patchNotesPing === val ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                    color: patchNotesPing === val ? homeTheme.accents.primary : homeTheme.text.muted,
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <input
              type="text"
              style={{ ...inputStyle, marginTop: '0.5rem' }}
              value={['everyone', 'none'].includes(patchNotesPing) ? '' : patchNotesPing}
              onChange={e => setPatchNotesPing(e.target.value || 'none')}
              placeholder="Or enter a role ID to ping that role"
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Enter a Discord role snowflake ID to ping a specific role instead of @everyone
            </p>
          </div>
        </div>

        {saveError && (
          <p className="mt-3 text-sm" style={{ color: '#f87171' }}>{saveError}</p>
        )}

        <div className="flex flex-wrap items-center gap-3 mt-4">
          <button
            onClick={handleSaveConfig}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              backgroundColor: homeTheme.accents.primary,
              color: '#fff',
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? 'Saving...' : 'Save Config'}
          </button>
          {saved && (
            <span className="flex items-center gap-1 text-sm font-medium" style={{ color: '#10b981' }}>
              <CheckIcon /> Saved
            </span>
          )}
          <button
            onClick={handleSyncAll}
            disabled={syncing}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              backgroundColor: '#5865f222',
              color: '#5865f2',
              opacity: syncing ? 0.6 : 1,
            }}
            title="Re-sync roles for all current support server members"
          >
            <DiscordIcon />
            {syncing ? 'Syncing...' : 'Sync All Roles'}
          </button>
          {syncResult && (
            <span className="text-sm font-medium" style={{ color: syncResult.startsWith('Error') ? '#f87171' : '#10b981' }}>
              {syncResult}
            </span>
          )}
        </div>
      </div>

      {/* University roles */}
      <div style={cardStyle}>
        <h2 className="font-semibold text-sm mb-1" style={{ color: homeTheme.text.primary }}>
          University Roles
        </h2>
        <p className="text-xs mb-4" style={{ color: homeTheme.text.muted }}>
          Set the Discord role each university's members receive in the support server.
          Use <strong style={{ color: homeTheme.text.primary }}>Create Role</strong> to auto-create a role using the university's page accent colour, or paste a role ID manually.
        </p>

        {uniSaveError && (
          <p className="mb-3 text-sm" style={{ color: '#f87171' }}>{uniSaveError}</p>
        )}

        <div className="space-y-3">
          {(config?.universities || []).map(uni => (
            <div key={uni.uni_id} className="flex items-start gap-3 flex-wrap sm:flex-nowrap">
              {/* University logo / colour swatch */}
              {uni.logo_url ? (
                <img
                  src={uni.logo_url}
                  alt={uni.uni_name}
                  className="w-8 h-8 rounded-lg shrink-0 mt-0.5 object-contain border"
                  style={{ borderColor: `${uni.accent_color || '#6366f1'}55`, backgroundColor: homeTheme.background.primary }}
                />
              ) : (
                <div
                  className="w-8 h-8 rounded-lg shrink-0 mt-0.5 border"
                  style={{
                    backgroundColor: uni.accent_color || '#6366f1',
                    borderColor: `${uni.accent_color || '#6366f1'}55`,
                  }}
                  title="No logo set"
                />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>
                  {uni.uni_name}
                </p>
                <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                  /{uni.url_slug}
                  {uni.accent_color && (
                    <span className="ml-2 font-mono">{uni.accent_color}</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto">
                <input
                  type="text"
                  style={{ ...inputStyle, width: '180px', flexShrink: 0 }}
                  value={uniRoles[uni.uni_id] ?? ''}
                  onChange={e => setUniRoles(r => ({ ...r, [uni.uni_id]: e.target.value }))}
                  placeholder="Role ID"
                />
                <button
                  onClick={() => handleSaveUniRole(uni.uni_id)}
                  disabled={savingUniId === uni.uni_id}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium shrink-0"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}22`,
                    color: homeTheme.accents.primary,
                    opacity: savingUniId === uni.uni_id ? 0.6 : 1,
                  }}
                >
                  {savingUniId === uni.uni_id ? 'Saving...' : 'Save'}
                </button>
                <button
                  onClick={() => handleCreateRole(uni.uni_id)}
                  disabled={creatingRoleForUni === uni.uni_id}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium shrink-0"
                  style={{
                    backgroundColor: uni.accent_color ? `${uni.accent_color}22` : '#5865f222',
                    color: uni.accent_color || '#5865f2',
                    opacity: creatingRoleForUni === uni.uni_id ? 0.6 : 1,
                  }}
                  title={uni.accent_color
                    ? `Auto-create a Discord role named "${uni.uni_name}" with colour ${uni.accent_color}`
                    : `Auto-create a Discord role named "${uni.uni_name}" (no accent colour set)`}
                >
                  {creatingRoleForUni === uni.uni_id ? 'Creating...' : 'Create Role'}
                </button>
              </div>
            </div>
          ))}
          {config?.universities?.length === 0 && (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>
              No universities found.
            </p>
          )}
        </div>
      </div>

      {/* Game ping roles */}
      <div style={cardStyle}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="font-semibold text-sm mb-1" style={{ color: homeTheme.text.primary }}>
              Game Ping Roles
            </h2>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Set a Discord role ID for each game. Members self-assign these via the scrim roles channel and are pinged when a scrim request is posted.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <button
              onClick={handleCreateAllGameRoles}
              disabled={creatingAllGameRoles}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{
                backgroundColor: '#5865f222',
                color: '#5865f2',
                opacity: creatingAllGameRoles ? 0.6 : 1,
              }}
              title="Auto-create a Discord role in the support server for every game that doesn't have one yet"
            >
              <DiscordIcon />
              {creatingAllGameRoles ? 'Creating...' : 'Auto-create all game roles'}
            </button>
            {createAllGameRolesResult && (
              <span className="text-xs font-medium" style={{ color: createAllGameRolesResult.startsWith('Error') ? '#f87171' : '#10b981' }}>
                {createAllGameRolesResult}
              </span>
            )}
          </div>
        </div>

        {gameSaveError && (
          <p className="mb-3 text-sm" style={{ color: '#f87171' }}>{gameSaveError}</p>
        )}

        <div className="space-y-3">
          {(config?.games || []).map(game => (
            <div key={game.game_id} className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
              <p className="flex-1 text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>
                {game.game_name}
              </p>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  type="text"
                  style={{ ...inputStyle, width: '180px', flexShrink: 0 }}
                  value={gameRoles[game.game_id] ?? ''}
                  onChange={e => setGameRoles(r => ({ ...r, [game.game_id]: e.target.value }))}
                  placeholder="Role ID"
                />
                <button
                  onClick={() => handleSaveGameRole(game.game_id)}
                  disabled={savingGameId === game.game_id}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium shrink-0"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}22`,
                    color: homeTheme.accents.primary,
                    opacity: savingGameId === game.game_id ? 0.6 : 1,
                  }}
                >
                  {savingGameId === game.game_id ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          ))}
          {config?.games?.length === 0 && (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>No active games found.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-4 pt-4" style={{ borderTop: `1px solid ${homeTheme.accents.primary}22` }}>
          <button
            onClick={handlePostScrimRoles}
            disabled={postingScrimRoles}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              backgroundColor: '#5865f222',
              color: '#5865f2',
              opacity: postingScrimRoles ? 0.6 : 1,
            }}
          >
            <DiscordIcon />
            {postingScrimRoles ? 'Posting...' : 'Post / Refresh Scrim Roles Message'}
          </button>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Posts or updates the button message in the configured scrim roles channel
          </p>
          {scrimRolesResult && (
            <span className="text-sm font-medium w-full" style={{ color: scrimRolesResult.startsWith('Error') ? '#f87171' : '#10b981' }}>
              {scrimRolesResult}
            </span>
          )}
        </div>
      </div>

      {/* How it works */}
      <div
        className="rounded-xl p-4 text-sm space-y-2"
        style={{ backgroundColor: `${homeTheme.accents.primary}0a`, border: `1px solid ${homeTheme.accents.primary}22` }}
      >
        <p className="font-semibold" style={{ color: homeTheme.text.primary }}>How role assignment works</p>
        <ul className="space-y-1 list-disc list-inside" style={{ color: homeTheme.text.muted }}>
          <li>When a registered user joins the support server, the bot assigns roles automatically</li>
          <li>University members receive their university role (one per uni)</li>
          <li>Committee members (any active role) receive the committee role</li>
          <li>University presidents receive the president role</li>
          <li>Platform admins receive the admin role</li>
          <li>Use <strong style={{ color: homeTheme.text.primary }}>Sync All Roles</strong> to manually reconcile every current member at once</li>
          <li>When a scrim request is posted, the relevant game role is pinged in the scrims channel</li>
        </ul>
      </div>
    </div>
  );
}
