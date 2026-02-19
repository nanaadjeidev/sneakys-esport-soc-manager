import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';

interface Guild {
  id: string;
  name: string;
  icon: string | null;
  permissions: string;
}

interface ChannelOption {
  id: string;
  name: string;
  parentId?: string | null;
}

interface DiscordStatus {
  linked: boolean;
  guild: { id: string; name: string | null; icon: string | null } | null;
  defaults: {
    categoryId: string | null;
    stagingVoiceId: string | null;
    announcementsId: string | null;
  };
  linkedAt: string | null;
}

interface DiscordSettingsProps {
  uniId: number;
}

const DiscordSettings = ({ uniId }: DiscordSettingsProps) => {
  const dialog = useDialog();
  const [status, setStatus] = useState<DiscordStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Link flow
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [loadingGuilds, setLoadingGuilds] = useState(false);
  const [showGuildPicker, setShowGuildPicker] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [pendingGuildId, setPendingGuildId] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  // Channel config
  const [channels, setChannels] = useState<{
    categories: ChannelOption[];
    voiceChannels: ChannelOption[];
    textChannels: ChannelOption[];
  } | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [stagingVoiceId, setStagingVoiceId] = useState('');
  const [announcementsId, setAnnouncementsId] = useState('');
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultsSaved, setDefaultsSaved] = useState(false);

  useEffect(() => {
    fetchStatus();
  }, [uniId]);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`/api/committee/${uniId}/discord/status`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch status');
      const data: DiscordStatus = await res.json();
      setStatus(data);
      if (data.defaults) {
        setCategoryId(data.defaults.categoryId || '');
        setStagingVoiceId(data.defaults.stagingVoiceId || '');
        setAnnouncementsId(data.defaults.announcementsId || '');
      }
      if (data.linked) {
        fetchChannels();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchChannels = async () => {
    try {
      const res = await fetch(`/api/committee/${uniId}/discord/channels`, { credentials: 'include' });
      if (res.ok) {
        setChannels(await res.json());
      }
    } catch {
      // Non-critical
    }
  };

  const handleShowLinkFlow = async () => {
    setLoadingGuilds(true);
    setLinkError(null);
    setInviteUrl(null);
    try {
      const res = await fetch('/api/auth/discord-guilds', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch your Discord servers');
      const data = await res.json();
      // Filter to guilds where user has MANAGE_GUILD (0x20)
      const MANAGE_GUILD = 0x20;
      const manageable = (data.guilds || []).filter(
        (g: Guild) => (parseInt(g.permissions) & MANAGE_GUILD) !== 0
      );
      setGuilds(manageable);
      setShowGuildPicker(true);
    } catch (err: any) {
      setLinkError(err.message);
    } finally {
      setLoadingGuilds(false);
    }
  };

  const handleLinkGuild = async (guildId: string) => {
    setLinkError(null);
    setInviteUrl(null);
    setLinking(true);
    setPendingGuildId(guildId);
    try {
      const res = await fetch(`/api/committee/${uniId}/discord/link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ guild_id: guildId }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error === 'bot_not_in_guild') {
          // Open invite URL automatically, show retry
          setInviteUrl(data.inviteUrl);
          window.open(data.inviteUrl, '_blank');
          return;
        }
        throw new Error(data.error || 'Failed to link');
      }
      setShowGuildPicker(false);
      setPendingGuildId(null);
      setInviteUrl(null);
      fetchStatus();
    } catch (err: any) {
      setLinkError(err.message);
    } finally {
      setLinking(false);
    }
  };

  const handleUnlink = async () => {
    if (!await dialog.confirm({ message: 'Are you sure you want to unlink this Discord server? Channel defaults will be cleared.', variant: 'warning' })) return;
    try {
      const res = await fetch(`/api/committee/${uniId}/discord/link`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to unlink');
      }
      setStatus(null);
      setChannels(null);
      setCategoryId('');
      setStagingVoiceId('');
      setAnnouncementsId('');
      fetchStatus();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveDefaults = async () => {
    setSavingDefaults(true);
    setDefaultsSaved(false);
    try {
      const res = await fetch(`/api/committee/${uniId}/discord/defaults`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          categoryId: categoryId || null,
          stagingVoiceId: stagingVoiceId || null,
          announcementsId: announcementsId || null,
        }),
      });
      if (!res.ok) throw new Error('Failed to save');
      setDefaultsSaved(true);
      setTimeout(() => setDefaultsSaved(false), 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingDefaults(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 rounded-lg border" style={{ backgroundColor: '#dc262622', borderColor: '#dc2626', color: '#fca5a5' }}>
          {error}
        </div>
      )}

      {/* Discord Integration Card */}
      <div className="rounded-xl border p-6" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
        <div className="flex items-center gap-3 mb-4">
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2' }}>
            <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
          </svg>
          <h3 className="text-lg font-semibold" style={{ color: homeTheme.text.primary }}>
            Discord Integration
          </h3>
        </div>

        {!status?.linked ? (
          /* Unlinked State */
          <div>
            <p className="mb-4" style={{ color: homeTheme.text.secondary }}>
              Link your Discord server to enable trial channel automation, voice presence tracking, and round announcements.
            </p>

            {!showGuildPicker ? (
              <button
                onClick={handleShowLinkFlow}
                disabled={loadingGuilds}
                className="px-4 py-2 rounded-lg font-medium transition-colors"
                style={{ backgroundColor: '#5865F2', color: '#fff' }}
              >
                {loadingGuilds ? 'Loading...' : 'Link Discord Server'}
              </button>
            ) : (
              <div className="space-y-3">
                <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                  Select a server you manage:
                </p>
                {guilds.length === 0 ? (
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    No servers found where you have Manage Server permission.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {guilds.map((guild) => (
                      <button
                        key={guild.id}
                        onClick={() => handleLinkGuild(guild.id)}
                        className="w-full flex items-center gap-3 p-3 rounded-lg border transition-colors text-left"
                        style={{
                          backgroundColor: homeTheme.background.primary,
                          borderColor: `${homeTheme.accents.primary}22`,
                          color: homeTheme.text.primary,
                        }}
                      >
                        {guild.icon ? (
                          <img
                            src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=32`}
                            alt=""
                            className="w-8 h-8 rounded-full"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold" style={{ backgroundColor: '#5865F2', color: '#fff' }}>
                            {guild.name.charAt(0)}
                          </div>
                        )}
                        <span className="font-medium">{guild.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => setShowGuildPicker(false)}
                  className="text-sm underline"
                  style={{ color: homeTheme.text.muted }}
                >
                  Cancel
                </button>
              </div>
            )}

            {inviteUrl && pendingGuildId && (
              <div className="mt-3 p-4 rounded-lg text-sm space-y-3" style={{ backgroundColor: '#5865F222', borderColor: '#5865F2', border: '1px solid #5865F244' }}>
                <p style={{ color: homeTheme.text.primary }}>
                  Add the bot to your server, then click below to finish linking.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleLinkGuild(pendingGuildId)}
                    disabled={linking}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{ backgroundColor: '#5865F2', color: '#fff' }}
                  >
                    {linking ? 'Linking...' : "I've Added the Bot"}
                  </button>
                  <a
                    href={inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm underline"
                    style={{ color: '#5865F2' }}
                  >
                    Open invite link again
                  </a>
                </div>
              </div>
            )}
            {linkError && !inviteUrl && (
              <div className="mt-3 p-3 rounded-lg text-sm" style={{ backgroundColor: '#f59e0b22', color: '#fbbf24' }}>
                {linkError}
              </div>
            )}
          </div>
        ) : (
          /* Linked State */
          <div>
            <div className="flex items-center gap-3 mb-6 p-4 rounded-lg" style={{ backgroundColor: `${homeTheme.accents.primary}11` }}>
              {status.guild?.icon ? (
                <img src={status.guild.icon} alt="" className="w-10 h-10 rounded-full" />
              ) : (
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold" style={{ backgroundColor: '#5865F2', color: '#fff' }}>
                  {status.guild?.name?.charAt(0) || '?'}
                </div>
              )}
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold" style={{ color: homeTheme.text.primary }}>
                    {status.guild?.name || status.guild?.id || 'Unknown Server'}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: '#22c55e22', color: '#4ade80' }}>
                    Linked
                  </span>
                </div>
                {status.linkedAt && (
                  <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                    Linked {new Date(status.linkedAt).toLocaleDateString()}
                  </p>
                )}
              </div>
              <button
                onClick={handleUnlink}
                className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                style={{ backgroundColor: '#dc262622', color: '#fca5a5' }}
              >
                Unlink
              </button>
            </div>

            {/* Default Channels */}
            <h4 className="font-medium mb-3" style={{ color: homeTheme.text.primary }}>
              Default Trial Channels
            </h4>
            <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
              Set defaults used when starting trials. Can be overridden per-trial.
            </p>

            {channels ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                    Trial Category
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border outline-none"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  >
                    <option value="">None</option>
                    {channels.categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                    Staging Voice Channel
                  </label>
                  <select
                    value={stagingVoiceId}
                    onChange={(e) => setStagingVoiceId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border outline-none"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  >
                    <option value="">None</option>
                    {channels.voiceChannels.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                    Announcements Channel
                  </label>
                  <select
                    value={announcementsId}
                    onChange={(e) => setAnnouncementsId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border outline-none"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  >
                    <option value="">None</option>
                    {channels.textChannels.map((c) => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={handleSaveDefaults}
                  disabled={savingDefaults}
                  className="px-4 py-2 rounded-lg font-medium transition-colors"
                  style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
                >
                  {savingDefaults ? 'Saving...' : defaultsSaved ? 'Saved!' : 'Save Defaults'}
                </button>
              </div>
            ) : (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                Loading channels...
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DiscordSettings;
