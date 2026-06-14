import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import * as committeeService from '../../services/committeeService';
import { BotNotInGuildError } from '../../services/committeeService';
import type { GameDiscordServer, DiscordChannelEntry } from '../../services/committeeService';
import * as authService from '../../services/authService';
import * as committeePageService from '../../services/committeePageService';
import * as publicService from '../../services/publicService';

interface Guild {
  id: string;
  name: string;
  icon: string | null;
  permissions: string;
  owner?: boolean;
}

interface ChannelOption extends DiscordChannelEntry {
  id: string;
  name: string;
  parentId?: string | null;
  categoryName?: string | null;
  guild_id?: string;
  guild_name?: string;
  guild_type?: 'main' | 'game';
  game_id?: number | null;
  game_name?: string | null;
}

interface RoleOption {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface CommitteeRole {
  role_id: number;
  role_name: string;
  is_president: boolean;
  discord_role_id?: string | null;
  discord_sync_add: boolean;
  discord_sync_remove: boolean;
}

interface DiscordMessage {
  id: string;
  content: string;
  author: { username: string; avatar_url: string };
  timestamp: string;
  is_hidden?: boolean;
}

interface AnnouncementChannel {
  channel_id: string;
  channel_name: string;
  messages: DiscordMessage[];
}

interface DiscordStatus {
  linked: boolean;
  guild: { id: string; name: string | null; icon: string | null } | null;
  committeeGuild: { id: string; name: string | null; icon: string | null } | null;
  committeeLinkedAt: string | null;
  defaults: {
    categoryId: string | null;
    stagingVoiceId: string | null;
    announcementsId: string | null;
    verifiedRoleId?: string | null;
    announcementChannelIds?: string[];
    welfareForum?: string | null;
    auditLogChannel?: string | null;
    mailNotificationChannel?: string | null;
  };
  linkedAt: string | null;
  gameServers?: GameDiscordServer[];
}

interface DiscordSettingsProps {
  uniId: number;
  isPresident: boolean;
  linkGameServerGameIds?: (number | null)[];
}

const DiscordSettings = ({ uniId, isPresident, linkGameServerGameIds = [] }: DiscordSettingsProps) => {
  const dialog = useDialog();
  const [status, setStatus] = useState<DiscordStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Link flow
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [allGuilds, setAllGuilds] = useState<Guild[]>([]);
  const [showAllServers, setShowAllServers] = useState(false);
  const [guildSearch, setGuildSearch] = useState('');
  const [loadingGuilds, setLoadingGuilds] = useState(false);
  const [showGuildPicker, setShowGuildPicker] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [pendingGuildId, setPendingGuildId] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  // Committee server link flow
  const [showCommitteeGuildPicker, setShowCommitteeGuildPicker] = useState(false);
  const [committeeGuildLinkError, setCommitteeGuildLinkError] = useState<string | null>(null);
  const [committeeGuildInviteUrl, setCommitteeGuildInviteUrl] = useState<string | null>(null);
  const [linkingCommittee, setLinkingCommittee] = useState(false);
  const [committeeChannels, setCommitteeChannels] = useState<{
    textChannels: ChannelOption[];
    forumChannels: ChannelOption[];
    guildName: string;
  } | null>(null);

  // Channel config
  const [channels, setChannels] = useState<{
    categories: ChannelOption[];
    voiceChannels: ChannelOption[];
    textChannels: ChannelOption[];
    forumChannels: ChannelOption[];
    allCategories?: ChannelOption[];
    allVoiceChannels?: ChannelOption[];
    allTextChannels?: ChannelOption[];
    allForumChannels?: ChannelOption[];
  } | null>(null);

  // Game Discord Servers
  const [gameServers, setGameServers] = useState<GameDiscordServer[]>([]);
  const [allGames, setAllGames] = useState<{ game_id: number; game_name: string }[]>([]);
  const [showGameServerForm, setShowGameServerForm] = useState(false);
  const [gameServerFormGameId, setGameServerFormGameId] = useState('');
  const [gameServerLinkError, setGameServerLinkError] = useState<string | null>(null);
  const [gameServerInviteUrl, setGameServerInviteUrl] = useState<string | null>(null);
  const [gameServerInviteGuildId, setGameServerInviteGuildId] = useState<string | null>(null);
  const [gameServerInviteGuildName, setGameServerInviteGuildName] = useState<string | null>(null);
  const [linkingGameServer, setLinkingGameServer] = useState(false);
  const [unlinkingGameServerId, setUnlinkingGameServerId] = useState<number | null>(null);
  const [defaultGuildId, setDefaultGuildId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [stagingVoiceId, setStagingVoiceId] = useState('');
  const [announcementsId, setAnnouncementsId] = useState('');
  const [welfareForum, setWelfareForum] = useState('');
  const [auditLogChannel, setAuditLogChannel] = useState('');
  const [mailNotifChannel, setMailNotifChannel] = useState('');
  const [uniIsPremium, setUniIsPremium] = useState(false);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultsSaved, setDefaultsSaved] = useState(false);

  // Verified Role
  const [discordRoles, setDiscordRoles] = useState<RoleOption[]>([]);
  const [verifiedRoleId, setVerifiedRoleId] = useState('');
  const [savingVerifiedRole, setSavingVerifiedRole] = useState(false);
  const [verifiedRoleSaved, setVerifiedRoleSaved] = useState(false);

  // Announcement Channels
  const [announcementChannelIds, setAnnouncementChannelIds] = useState<string[]>([]);
  const [savingAnnChannels, setSavingAnnChannels] = useState(false);
  const [annChannelsSaved, setAnnChannelsSaved] = useState(false);
  const [annMessages, setAnnMessages] = useState<AnnouncementChannel[]>([]);
  const [loadingAnnMessages, setLoadingAnnMessages] = useState(false);
  const [showMsgModeration, setShowMsgModeration] = useState(false);

  // Role Sync
  const [committeeRoles, setCommitteeRoles] = useState<CommitteeRole[]>([]);
  const [roleMappings, setRoleMappings] = useState<Record<number, string>>({});
  const [syncAdd, setSyncAdd] = useState<Record<number, boolean>>({});
  const [syncRemove, setSyncRemove] = useState<Record<number, boolean>>({});
  const [savingMappings, setSavingMappings] = useState(false);
  const [mappingsSaved, setMappingsSaved] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [notifyingUnsigned, setNotifyingUnsigned] = useState(false);
  const [notifyUnsignedResult, setNotifyUnsignedResult] = useState<{ notified: number; already_registered: number; dm_failed: number } | null>(null);

  useEffect(() => {
    fetchStatus();
    publicService.getGames().then(d => {
      setAllGames((d as unknown as { games: { game_id: number; game_name: string }[] }).games || []);
    }).catch(() => {});
  }, [uniId]);

  const fetchStatus = async () => {
    try {
      const data = await committeeService.getDiscordStatus(uniId) as unknown as DiscordStatus;
      setStatus(data);
      // Fetch premium status alongside status (non-critical)
      committeePageService.getPageConfig(uniId)
        .then(d => { if ((d as unknown as { is_premium?: boolean }).is_premium) setUniIsPremium(true); })
        .catch(() => {});
      if (data.defaults) {
        setDefaultGuildId((data.defaults as unknown as { defaultGuildId?: string | null }).defaultGuildId || null);
        setCategoryId(data.defaults.categoryId || '');
        setStagingVoiceId(data.defaults.stagingVoiceId || '');
        setAnnouncementsId(data.defaults.announcementsId || '');
        setVerifiedRoleId(data.defaults.verifiedRoleId || '');
        setAnnouncementChannelIds(data.defaults.announcementChannelIds || []);
        setWelfareForum(data.defaults.welfareForum || '');
        setAuditLogChannel(data.defaults.auditLogChannel || '');
        setMailNotifChannel(data.defaults.mailNotificationChannel || '');
      }
      setGameServers(data.gameServers || []);
      if (data.linked) {
        fetchChannels();
        fetchDiscordRoles();
        fetchCommitteeRoles();
      }
      if (data.committeeGuild) {
        fetchCommitteeChannels();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Discord status');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchChannels = async () => {
    try {
      const data = await committeeService.getDiscordChannels(uniId);
      setChannels(data as unknown as typeof channels);
    } catch { /* non-critical */ }
  };

  const fetchCommitteeChannels = async () => {
    try {
      const data = await committeeService.getDiscordCommitteeChannels(uniId);
      setCommitteeChannels(data as unknown as typeof committeeChannels);
    } catch { /* non-critical */ }
  };

  const fetchDiscordRoles = async () => {
    try {
      const data = await committeeService.getDiscordRoles(uniId);
      setDiscordRoles(data.roles as unknown as RoleOption[]);
    } catch { /* non-critical */ }
  };

  const fetchCommitteeRoles = async () => {
    try {
      const data = await committeeService.getRoles(uniId);
      const roles: CommitteeRole[] = data.roles as unknown as CommitteeRole[];
      setCommitteeRoles(roles);
      const map: Record<number, string> = {};
      const addMap: Record<number, boolean> = {};
      const removeMap: Record<number, boolean> = {};
      roles.forEach(r => {
        map[r.role_id] = r.discord_role_id || '';
        addMap[r.role_id] = r.discord_sync_add !== false;
        removeMap[r.role_id] = r.discord_sync_remove !== false;
      });
      setRoleMappings(map);
      setSyncAdd(addMap);
      setSyncRemove(removeMap);
    } catch { /* non-critical */ }
  };

  const fetchAnnouncementMessages = async () => {
    setLoadingAnnMessages(true);
    try {
      const data = await committeeService.getDiscordAnnouncements(uniId);
      setAnnMessages((data as unknown as { channels?: AnnouncementChannel[] }).channels || []);
    } catch { /* non-critical */ }
    finally { setLoadingAnnMessages(false); }
  };

  // Fetch the user's Discord guilds - uses authService, special reconnect handling
  const fetchDiscordGuilds = async (): Promise<{ manageable: Guild[]; all: Guild[] } | null> => {
    const data = await authService.getDiscordGuilds();
    const MANAGE_GUILD = BigInt(0x20);
    const ADMINISTRATOR = BigInt(0x8);
    const all: Guild[] = (data as unknown as { guilds?: Guild[] }).guilds || [];
    const manageable = all.filter((g: Guild) => {
      if (g.owner) return true;
      const perms = BigInt(g.permissions);
      return (perms & MANAGE_GUILD) !== 0n || (perms & ADMINISTRATOR) !== 0n;
    });
    return { manageable, all };
  };

  // ---- Link flow ----
  const handleShowLinkFlow = async () => {
    setLoadingGuilds(true);
    setLinkError(null);
    setInviteUrl(null);
    setShowAllServers(false);
    setGuildSearch('');
    try {
      const result = await fetchDiscordGuilds();
      setGuilds(result?.manageable ?? []);
      setAllGuilds(result?.all ?? []);
      setShowGuildPicker(true);
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Failed to load servers');
    } finally {
      setLoadingGuilds(false);
    }
  };

  // handleLinkGuild uses raw fetch because bot_not_in_guild returns a non-ok response with
  const handleLinkGuild = async (guildId: string) => {
    setLinkError(null);
    setInviteUrl(null);
    setLinking(true);
    setPendingGuildId(guildId);
    try {
      await committeeService.linkDiscordGuild(uniId, guildId);
      setShowGuildPicker(false);
      setPendingGuildId(null);
      setInviteUrl(null);
      fetchStatus();
    } catch (err) {
      if (err instanceof BotNotInGuildError) {
        setInviteUrl(err.inviteUrl);
        window.open(err.inviteUrl, '_blank');
        return;
      }
      setLinkError(err instanceof Error ? err.message : 'Failed to link server');
    } finally {
      setLinking(false);
    }
  };

  const handleUnlink = async () => {
    if (!await dialog.confirm({ message: 'Are you sure you want to unlink this Discord server? Channel defaults will be cleared.', variant: 'warning' })) return;
    try {
      await committeeService.unlinkDiscordGuild(uniId);
      setStatus(null);
      setChannels(null);
      setCategoryId(''); setStagingVoiceId(''); setAnnouncementsId('');
      fetchStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlink');
    }
  };

  // ---- Committee guild link/unlink ----
  const handleShowCommitteeLinkFlow = async () => {
    setLinkingCommittee(true);
    setCommitteeGuildLinkError(null);
    setCommitteeGuildInviteUrl(null);
    try {
      const result = await fetchDiscordGuilds();
      setGuilds(result?.manageable ?? []);
      setAllGuilds(result?.all ?? []);
      setShowCommitteeGuildPicker(true);
    } catch (err) {
      setCommitteeGuildLinkError(err instanceof Error ? err.message : 'Failed to load servers');
    } finally {
      setLinkingCommittee(false);
    }
  };

  const handleLinkCommitteeGuild = async (guildId: string) => {
    setCommitteeGuildLinkError(null);
    setCommitteeGuildInviteUrl(null);
    setLinkingCommittee(true);
    try {
      await committeeService.linkCommitteeDiscord(uniId, guildId);
      setShowCommitteeGuildPicker(false);
      setCommitteeGuildInviteUrl(null);
      fetchStatus();
      fetchCommitteeChannels();
    } catch (err) {
      if (err instanceof BotNotInGuildError) {
        setCommitteeGuildInviteUrl(err.inviteUrl);
        window.open(err.inviteUrl, '_blank');
        return;
      }
      setCommitteeGuildLinkError(err instanceof Error ? err.message : 'Failed to link server');
    } finally {
      setLinkingCommittee(false);
    }
  };

  const handleUnlinkCommitteeGuild = async () => {
    if (!await dialog.confirm({ message: 'Unlink the committee Discord server?', variant: 'warning' })) return;
    try {
      await committeeService.unlinkCommitteeDiscord(uniId);
      setCommitteeChannels(null);
      fetchStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlink');
    }
  };

  const buildDefaultsPayload = () => ({
    defaultGuildId: defaultGuildId || null,
    categoryId: categoryId || null,
    stagingVoiceId: stagingVoiceId || null,
    announcementsId: announcementsId || null,
    verified_role_id: verifiedRoleId || null,
    announcement_channel_ids: announcementChannelIds,
    welfare_forum_channel_id: welfareForum || null,
    audit_log_channel_id: auditLogChannel || null,
    mail_notification_channel_id: mailNotifChannel || null,
  });

  // ---- Save defaults (trial channels + verified role + announcement channels) ----
  const handleSaveDefaults = async () => {
    setSavingDefaults(true);
    setDefaultsSaved(false);
    try {
      await committeeService.saveDiscordDefaults(uniId, buildDefaultsPayload());
      setDefaultsSaved(true);
      setTimeout(() => setDefaultsSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save defaults');
    } finally {
      setSavingDefaults(false);
    }
  };

  const handleSaveVerifiedRole = async () => {
    setSavingVerifiedRole(true);
    setVerifiedRoleSaved(false);
    try {
      await committeeService.saveDiscordDefaults(uniId, buildDefaultsPayload());
      setVerifiedRoleSaved(true);
      setTimeout(() => setVerifiedRoleSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save verified role');
    } finally {
      setSavingVerifiedRole(false);
    }
  };

  const handleSaveAnnChannels = async () => {
    setSavingAnnChannels(true);
    setAnnChannelsSaved(false);
    try {
      await committeeService.saveDiscordDefaults(uniId, buildDefaultsPayload());
      setAnnChannelsSaved(true);
      setTimeout(() => setAnnChannelsSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save announcement channels');
    } finally {
      setSavingAnnChannels(false);
    }
  };

  const handleSaveMappings = async () => {
    setSavingMappings(true);
    setMappingsSaved(false);
    try {
      const mappings = committeeRoles
        .filter(r => !r.is_president)
        .map(r => ({
          role_id: r.role_id,
          discord_role_id: roleMappings[r.role_id] || null,
          discord_sync_add: syncAdd[r.role_id] !== false,
          discord_sync_remove: syncRemove[r.role_id] !== false,
        }));
      await committeeService.saveDiscordRoleMappings(uniId, mappings);
      setMappingsSaved(true);
      setTimeout(() => setMappingsSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save mappings');
    } finally {
      setSavingMappings(false);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const data = await committeeService.syncAllDiscordUsers(uniId);
      await dialog.confirm({ message: `Synced ${data.synced} user(s) successfully.`, variant: 'info' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleNotifyUnsigned = async () => {
    setNotifyingUnsigned(true);
    setNotifyUnsignedResult(null);
    try {
      const data = await committeeService.notifyUnsignedMembers(uniId);
      setNotifyUnsignedResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to notify');
    } finally {
      setNotifyingUnsigned(false);
    }
  };

  const toggleHideMessage = async (channelId: string, messageId: string, currentlyHidden: boolean) => {
    try {
      if (currentlyHidden) {
        await committeeService.unhideDiscordMessage(uniId, messageId);
      } else {
        await committeeService.hideDiscordMessageWithChannel(uniId, channelId, messageId);
      }
      // Refresh messages
      await fetchAnnouncementMessages();
    } catch { /* non-critical */ }
  };

  const toggleAnnChannel = (id: string) => {
    setAnnouncementChannelIds(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  // ---- Game server link/unlink ----
  const handleLinkGameServer = async (guildId: string) => {
    if (!gameServerFormGameId) return;
    setGameServerLinkError(null);
    setGameServerInviteUrl(null);
    setLinkingGameServer(true);
    try {
      await committeeService.linkGameDiscordServer(uniId, parseInt(gameServerFormGameId), guildId);
      setShowGameServerForm(false);
      setGameServerFormGameId('');
      setGameServerInviteGuildId(null);
      setGameServerInviteGuildName(null);
      fetchStatus();
      fetchChannels(); // Refresh channels to include new game server
    } catch (err) {
      if (err instanceof BotNotInGuildError) {
        setGameServerInviteUrl(err.inviteUrl);
        setGameServerInviteGuildId(guildId);
        // Find guild name from loaded guilds
        const g = [...guilds, ...allGuilds].find(gld => gld.id === guildId);
        setGameServerInviteGuildName(g?.name || null);
        window.open(err.inviteUrl, '_blank');
        return;
      }
      setGameServerLinkError(err instanceof Error ? err.message : 'Failed to link server');
    } finally {
      setLinkingGameServer(false);
    }
  };

  const handleRetryGameServerLink = async () => {
    if (!gameServerInviteGuildId) return;
    await handleLinkGameServer(gameServerInviteGuildId);
  };

  const handleUnlinkGameServer = async (gameId: number, gameName: string) => {
    if (!await dialog.confirm({ message: `Unlink the ${gameName} Discord server? Teams using roles from this server will lose their role assignments.`, variant: 'warning' })) return;
    setUnlinkingGameServerId(gameId);
    try {
      await committeeService.unlinkGameDiscordServer(uniId, gameId);
      setGameServers(prev => prev.filter(gs => gs.game_id !== gameId));
      fetchChannels(); // Refresh channels
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlink game server');
    } finally {
      setUnlinkingGameServerId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
      </div>
    );
  }

  const isLinked = !!status?.linked;
  const canLinkAllGameServers = isPresident || linkGameServerGameIds.includes(null);
  const canLinkGameServer = (gameId: number) =>
    canLinkAllGameServers || linkGameServerGameIds.includes(gameId);
  const hasAnyLinkGameServerAccess = canLinkAllGameServers || linkGameServerGameIds.length > 0;
  const selectStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };
  const sectionCardStyle = {
    backgroundColor: homeTheme.background.secondary,
    borderColor: `${homeTheme.accents.primary}22`,
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 rounded-lg border" style={{ backgroundColor: '#dc262622', borderColor: '#dc2626', color: '#fca5a5' }}>
          {error}
          <button className="ml-2 text-xs underline" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {/* Discord Integration Card */}
      <div className="rounded-xl border p-6" style={sectionCardStyle}>
        <div className="flex items-center gap-3 mb-4">
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2' }}>
            <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
          </svg>
          <h3 className="text-lg font-semibold" style={{ color: homeTheme.text.primary }}>
            Discord Integration
          </h3>
        </div>

        {!isLinked ? (
          /* Unlinked State */
          <div>
            <p className="mb-4" style={{ color: homeTheme.text.secondary }}>
              Link your Discord server to enable trial channel automation, voice presence tracking, and round announcements.
            </p>

            {!isPresident ? (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                Only the president can link a Discord server.
              </p>
            ) : !showGuildPicker ? (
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

                {/* Search */}
                <input
                  type="text"
                  placeholder="Search servers..."
                  value={guildSearch}
                  onChange={e => setGuildSearch(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border"
                  style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: 16 }}
                />

                {/* Show all toggle */}
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showAllServers}
                    onChange={e => setShowAllServers(e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                    Show servers without Manage Server permission
                  </span>
                </label>

                {(() => {
                  const MANAGE_GUILD = BigInt(0x20);
                  const ADMINISTRATOR = BigInt(0x8);
                  const pool = showAllServers ? allGuilds : guilds;
                  const filtered = guildSearch.trim()
                    ? pool.filter(g => g.name.toLowerCase().includes(guildSearch.toLowerCase()))
                    : pool;

                  if (filtered.length === 0) {
                    return (
                      <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                        {guildSearch.trim() ? 'No servers match your search.' : 'No servers found.'}
                      </p>
                    );
                  }

                  return (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {filtered.map((guild) => {
                        const hasPerms = guild.owner || (() => { const p = BigInt(guild.permissions); return (p & MANAGE_GUILD) !== 0n || (p & ADMINISTRATOR) !== 0n; })();
                        return (
                          <button
                            key={guild.id}
                            onClick={() => hasPerms ? handleLinkGuild(guild.id) : undefined}
                            disabled={!hasPerms}
                            className="w-full flex items-center gap-3 p-3 rounded-lg border transition-colors text-left"
                            style={{
                              backgroundColor: homeTheme.background.primary,
                              borderColor: `${homeTheme.accents.primary}22`,
                              color: hasPerms ? homeTheme.text.primary : homeTheme.text.muted,
                              opacity: hasPerms ? 1 : 0.55,
                              cursor: hasPerms ? 'pointer' : 'not-allowed',
                            }}
                          >
                            {guild.icon ? (
                              <img src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=32`} alt="" className="w-8 h-8 rounded-full flex-shrink-0" />
                            ) : (
                              <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{ backgroundColor: '#5865F2', color: '#fff' }}>
                                {guild.name.charAt(0)}
                              </div>
                            )}
                            <span className="font-medium flex-1 truncate">{guild.name}</span>
                            {!hasPerms && (
                              <span className="text-xs flex-shrink-0" style={{ color: homeTheme.text.muted }}>No permission</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}

                <button onClick={() => { setShowGuildPicker(false); setGuildSearch(''); setShowAllServers(false); }} className="text-sm underline" style={{ color: homeTheme.text.muted }}>
                  Cancel
                </button>
              </div>
            )}

            {isPresident && inviteUrl && pendingGuildId && (
              <div className="mt-3 p-4 rounded-lg text-sm space-y-3" style={{ backgroundColor: '#5865F222', border: '1px solid #5865F244' }}>
                <p style={{ color: homeTheme.text.primary }}>Add the bot to your server, then click below to finish linking.</p>
                <div className="flex items-center gap-3">
                  <button onClick={() => handleLinkGuild(pendingGuildId)} disabled={linking} className="px-4 py-2 rounded-lg font-medium" style={{ backgroundColor: '#5865F2', color: '#fff' }}>
                    {linking ? 'Linking...' : "I've Added the Bot"}
                  </button>
                  <a href={inviteUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline" style={{ color: '#5865F2' }}>
                    Open invite link again
                  </a>
                </div>
              </div>
            )}
            {isPresident && linkError && !inviteUrl && (
              <div className="mt-3 p-3 rounded-lg text-sm" style={{ backgroundColor: '#f59e0b22', color: '#fbbf24' }}>{linkError}</div>
            )}
          </div>
        ) : (
          /* Linked State */
          <div>
            <div className="flex items-center gap-3 mb-6 p-4 rounded-lg" style={{ backgroundColor: `${homeTheme.accents.primary}11` }}>
              {status!.guild?.icon ? (
                <img src={status!.guild.icon} alt="" className="w-10 h-10 rounded-full" />
              ) : (
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold" style={{ backgroundColor: '#5865F2', color: '#fff' }}>
                  {status!.guild?.name?.charAt(0) || '?'}
                </div>
              )}
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold" style={{ color: homeTheme.text.primary }}>
                    {status!.guild?.name || status!.guild?.id || 'Unknown Server'}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: '#22c55e22', color: '#4ade80' }}>Linked</span>
                </div>
                {status!.linkedAt && (
                  <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                    Linked {new Date(status!.linkedAt).toLocaleDateString()}
                  </p>
                )}
              </div>
              {isPresident && (
                <button onClick={handleUnlink} className="px-3 py-1.5 rounded-lg text-sm font-medium" style={{ backgroundColor: '#dc262622', color: '#fca5a5' }}>
                  Unlink
                </button>
              )}
            </div>

            {/* Default Trial Channels */}
            <h4 className="font-medium mb-3" style={{ color: homeTheme.text.primary }}>Default Trial Channels</h4>
            <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>Set defaults used when starting trials. Can be overridden per-trial.</p>

            {channels ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Trial Category</label>
                  <select value={categoryId} onChange={(e) => {
                    const newId = e.target.value;
                    setCategoryId(newId);
                    const cat = (channels.allCategories || channels.categories).find(c => c.id === newId);
                    setDefaultGuildId(cat?.guild_id || null);
                    setStagingVoiceId('');
                    setAnnouncementsId('');
                  }} className="w-full px-3 py-2 rounded-lg border outline-none" style={selectStyle}>
                    <option value="">None</option>
                    {(channels.allCategories || channels.categories).map((c) => {
                      const label = c.guild_type === 'game' && c.game_name ? `[${c.game_name}] ${c.name}` : c.name;
                      return <option key={c.id} value={c.id}>{label}</option>;
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Staging Voice Channel</label>
                  <select value={stagingVoiceId} onChange={(e) => setStagingVoiceId(e.target.value)} className="w-full px-3 py-2 rounded-lg border outline-none" style={selectStyle}>
                    <option value="">None</option>
                    {(channels.allVoiceChannels || channels.voiceChannels)
                      .filter(c => !defaultGuildId || c.guild_id === defaultGuildId || !c.guild_id)
                      .map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Trial Announcements Channel</label>
                  <select value={announcementsId} onChange={(e) => setAnnouncementsId(e.target.value)} className="w-full px-3 py-2 rounded-lg border outline-none" style={selectStyle}>
                    <option value="">None</option>
                    {(channels.allTextChannels || channels.textChannels)
                      .filter(c => !defaultGuildId || c.guild_id === defaultGuildId || !c.guild_id)
                      .map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
                  </select>
                </div>
                <button onClick={handleSaveDefaults} disabled={savingDefaults} className="px-4 py-2 rounded-lg font-medium transition-colors" style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}>
                  {savingDefaults ? 'Saving...' : defaultsSaved ? 'Saved!' : 'Save Defaults'}
                </button>
              </div>
            ) : (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading channels...</p>
            )}
          </div>
        )}
      </div>

      {/* ---- Game Discord Servers ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <div className="flex items-center justify-between mb-1 gap-3 flex-wrap">
            <h4 className="font-semibold" style={{ color: homeTheme.text.primary }}>Game Discord Servers</h4>
            {hasAnyLinkGameServerAccess && !showGameServerForm && (
              <button
                onClick={async () => {
                  if (guilds.length === 0) {
                    setLoadingGuilds(true);
                    try {
                      const result = await fetchDiscordGuilds();
                      setGuilds(result?.manageable ?? []);
                      setAllGuilds(result?.all ?? []);
                    } catch { /* non-critical */ }
                    finally { setLoadingGuilds(false); }
                  }
                  setShowGameServerForm(true);
                  setGameServerLinkError(null);
                  setGameServerInviteUrl(null);
                  setGameServerInviteGuildId(null);
                  setGuildSearch('');
                  setShowAllServers(false);
                }}
                className="px-3 py-1.5 rounded-lg text-sm font-medium"
                style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
              >
                {loadingGuilds ? 'Loading...' : '+ Add Game Server'}
              </button>
            )}
          </div>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            Link a separate Discord server for each game. Teams can use roles and channels from their game server.
          </p>

          {/* Linked game servers list */}
          {gameServers.length > 0 && (
            <div className="space-y-2 mb-4">
              {gameServers.map(gs => (
                <div key={gs.game_id} className="flex items-center gap-3 p-3 rounded-lg" style={{ backgroundColor: homeTheme.background.primary, border: `1px solid ${homeTheme.accents.primary}22` }}>
                  {gs.guild_icon ? (
                    <img src={gs.guild_icon} alt="" className="w-8 h-8 rounded-full flex-shrink-0" />
                  ) : (
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{ backgroundColor: '#5865F2', color: '#fff' }}>
                      {(gs.guild_name || gs.game_name).charAt(0)}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>{gs.guild_name || gs.guild_id}</p>
                    <p className="text-xs" style={{ color: homeTheme.text.muted }}>{gs.game_name}</p>
                  </div>
                  {canLinkGameServer(gs.game_id) && (
                    <button
                      onClick={() => handleUnlinkGameServer(gs.game_id, gs.game_name)}
                      disabled={unlinkingGameServerId === gs.game_id}
                      className="text-xs px-2.5 py-1 rounded-lg flex-shrink-0"
                      style={{ backgroundColor: '#dc262622', color: '#fca5a5' }}
                    >
                      {unlinkingGameServerId === gs.game_id ? '...' : 'Unlink'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {gameServers.length === 0 && !showGameServerForm && (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>No game servers linked yet.</p>
          )}

          {/* Add game server form */}
          {showGameServerForm && hasAnyLinkGameServerAccess && (
            <div className="space-y-3 p-4 rounded-lg border" style={{ borderColor: `${homeTheme.accents.primary}33`, backgroundColor: `${homeTheme.accents.primary}08` }}>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Game</label>
                <select
                  value={gameServerFormGameId}
                  onChange={e => setGameServerFormGameId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                  style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: 16 }}
                >
                  <option value="">Select a game...</option>
                  {allGames
                    .filter(g => !gameServers.find(gs => gs.game_id === g.game_id))
                    .filter(g => canLinkGameServer(g.game_id))
                    .map(g => <option key={g.game_id} value={g.game_id}>{g.game_name}</option>)}
                </select>
              </div>

              {gameServerFormGameId && (
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Discord Server</label>

                  {gameServerInviteUrl && gameServerInviteGuildId ? (
                    <div className="p-3 rounded-lg text-sm space-y-2" style={{ backgroundColor: '#5865F222', border: '1px solid #5865F244' }}>
                      <p style={{ color: homeTheme.text.primary }}>
                        Add the bot to {gameServerInviteGuildName || 'that server'}, then click below to finish linking.
                      </p>
                      <div className="flex items-center gap-3 flex-wrap">
                        <button onClick={handleRetryGameServerLink} disabled={linkingGameServer} className="px-3 py-1.5 rounded-lg text-sm font-medium" style={{ backgroundColor: '#5865F2', color: '#fff' }}>
                          {linkingGameServer ? 'Linking...' : "I've Added the Bot"}
                        </button>
                        <a href={gameServerInviteUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline" style={{ color: '#5865F2' }}>
                          Open invite again
                        </a>
                      </div>
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        placeholder="Search servers..."
                        value={guildSearch}
                        onChange={e => setGuildSearch(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-sm border mb-2"
                        style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: 16 }}
                      />
                      <label className="flex items-center gap-2 cursor-pointer select-none mb-2">
                        <input type="checkbox" checked={showAllServers} onChange={e => setShowAllServers(e.target.checked)} className="rounded" />
                        <span className="text-xs" style={{ color: homeTheme.text.muted }}>Show servers without Manage Server permission</span>
                      </label>
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {(() => {
                          const pool = showAllServers ? allGuilds : guilds;
                          const MANAGE_GUILD = BigInt(0x20);
                          const ADMINISTRATOR = BigInt(0x8);
                          const filtered = guildSearch.trim()
                            ? pool.filter(g => g.name.toLowerCase().includes(guildSearch.toLowerCase()))
                            : pool;
                          if (filtered.length === 0) {
                            return <p className="text-xs" style={{ color: homeTheme.text.muted }}>No servers found.</p>;
                          }
                          return filtered.map(g => {
                            const hasPerms = g.owner || (() => { const p = BigInt(g.permissions); return (p & MANAGE_GUILD) !== 0n || (p & ADMINISTRATOR) !== 0n; })();
                            return (
                              <button
                                key={g.id}
                                onClick={() => hasPerms ? handleLinkGameServer(g.id) : undefined}
                                disabled={!hasPerms || linkingGameServer}
                                className="w-full flex items-center gap-2 p-2.5 rounded-lg border text-left"
                                style={{
                                  backgroundColor: homeTheme.background.primary,
                                  borderColor: `${homeTheme.accents.primary}22`,
                                  color: hasPerms ? homeTheme.text.primary : homeTheme.text.muted,
                                  opacity: hasPerms ? 1 : 0.55,
                                  cursor: hasPerms ? 'pointer' : 'not-allowed',
                                }}
                              >
                                {g.icon
                                  ? <img src={`https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=32`} alt="" className="w-7 h-7 rounded-full flex-shrink-0" />
                                  : <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{ backgroundColor: '#5865F2', color: '#fff' }}>{g.name.charAt(0)}</div>
                                }
                                <span className="text-sm flex-1 truncate">{g.name}</span>
                                {!hasPerms && <span className="text-xs flex-shrink-0" style={{ color: homeTheme.text.muted }}>No permission</span>}
                              </button>
                            );
                          });
                        })()}
                      </div>
                    </>
                  )}
                </div>
              )}

              {gameServerLinkError && (
                <p className="text-xs" style={{ color: '#f87171' }}>{gameServerLinkError}</p>
              )}
              <button
                onClick={() => { setShowGameServerForm(false); setGameServerLinkError(null); setGameServerInviteUrl(null); setGameServerInviteGuildId(null); setGameServerFormGameId(''); }}
                className="text-sm underline"
                style={{ color: homeTheme.text.muted }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* ---- Section 1: Verified Role ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <h4 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Verified Role</h4>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            Automatically assigned to a user when they join the server and their account is linked to this university.
          </p>
          <div className="flex items-center gap-3">
            <select
              value={verifiedRoleId}
              onChange={(e) => setVerifiedRoleId(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border outline-none"
              style={selectStyle}
            >
              <option value="">None</option>
              {discordRoles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <button
              onClick={handleSaveVerifiedRole}
              disabled={savingVerifiedRole}
              className="px-4 py-2 rounded-lg font-medium shrink-0"
              style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
            >
              {savingVerifiedRole ? 'Saving...' : verifiedRoleSaved ? 'Saved!' : 'Save'}
            </button>
          </div>
          {discordRoles.length === 0 && (
            <p className="text-xs mt-2" style={{ color: homeTheme.text.muted }}>No roles found. Make sure the bot has the right permissions.</p>
          )}
        </div>
      )}

      {/* ---- Section 2: Announcement Channels ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <h4 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Announcement Channels</h4>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            Messages from these channels appear as news cards on your public page (add a <code>discord_announcements</code> section in the Page Builder).
            Channels from all linked servers are shown, grouped by server.
          </p>

          {channels ? (
            <div className="space-y-3">
              {/* Multi-server grouped channel picker */}
              {(() => {
                const allChs: ChannelOption[] = channels.allTextChannels ?? channels.textChannels ?? [];
                if (allChs.length === 0) {
                  return <p className="text-sm" style={{ color: homeTheme.text.muted }}>No text channels found.</p>;
                }
                // Group by guild_id
                const grouped: Record<string, { guildName: string; guildType: string; gameName: string | null | undefined; channels: ChannelOption[] }> = {};
                for (const ch of allChs) {
                  const gid = ch.guild_id || 'main';
                  if (!grouped[gid]) {
                    grouped[gid] = {
                      guildName: ch.guild_name || (ch.guild_type === 'main' ? 'Main Server' : 'Unknown Server'),
                      guildType: ch.guild_type || 'main',
                      gameName: ch.game_name,
                      channels: [],
                    };
                  }
                  grouped[gid].channels.push(ch);
                }

                return (
                  <div className="rounded-lg border overflow-hidden" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                    {Object.entries(grouped).map(([gid, group], gi) => (
                      <div key={gid}>
                        {/* Server header */}
                        <div className="px-3 py-2 flex items-center gap-2" style={{ backgroundColor: `${homeTheme.accents.primary}11`, borderBottom: `1px solid ${homeTheme.accents.primary}22` }}>
                          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2' }}>
                            <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
                          </svg>
                          <span className="text-xs font-semibold" style={{ color: homeTheme.text.secondary }}>
                            {group.guildType === 'main' ? group.guildName : `${group.gameName} - ${group.guildName}`}
                          </span>
                        </div>
                        {/* Channels in this server */}
                        <div className={`p-2 space-y-0.5 max-h-40 overflow-y-auto${gi < Object.keys(grouped).length - 1 ? ' border-b' : ''}`} style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                          {group.channels.map(c => (
                            <label key={c.id} className="flex items-center gap-2 cursor-pointer px-2 py-1 rounded hover:bg-white/5">
                              <input
                                type="checkbox"
                                checked={announcementChannelIds.includes(c.id)}
                                onChange={() => toggleAnnChannel(c.id)}
                                className="rounded flex-shrink-0"
                              />
                              <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                                {c.categoryName ? (
                                  <><span style={{ color: homeTheme.text.muted }}>{c.categoryName} /</span> #{c.name}</>
                                ) : (
                                  `#${c.name}`
                                )}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Selected chips */}
              {announcementChannelIds.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {announcementChannelIds.map((id) => {
                    const allChs: ChannelOption[] = channels.allTextChannels ?? channels.textChannels ?? [];
                    const ch = allChs.find(c => c.id === id);
                    const label = ch
                      ? (ch.categoryName ? `${ch.guild_type === 'game' ? `${ch.game_name} / ` : ''}${ch.categoryName} / #${ch.name}` : `${ch.guild_type === 'game' ? `${ch.game_name} / ` : ''}#${ch.name}`)
                      : id;
                    return (
                      <span key={id} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full" style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                        {label}
                        <button onClick={() => toggleAnnChannel(id)} className="ml-1 hover:opacity-70">×</button>
                      </span>
                    );
                  })}
                </div>
              )}

              <button
                onClick={handleSaveAnnChannels}
                disabled={savingAnnChannels}
                className="px-4 py-2 rounded-lg font-medium"
                style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
              >
                {savingAnnChannels ? 'Saving...' : annChannelsSaved ? 'Saved!' : 'Save Channel Selection'}
              </button>
            </div>
          ) : (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading channels...</p>
          )}

          {/* Message moderation panel */}
          {announcementChannelIds.length > 0 && (
            <div className="mt-4 pt-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <button
                onClick={() => {
                  setShowMsgModeration(!showMsgModeration);
                  if (!showMsgModeration) fetchAnnouncementMessages();
                }}
                className="text-sm font-medium flex items-center gap-2"
                style={{ color: homeTheme.text.secondary }}
              >
                <span>{showMsgModeration ? '▾' : '▸'}</span>
                Manage Visible Messages
              </button>

              {showMsgModeration && (
                <div className="mt-3 space-y-4">
                  {loadingAnnMessages ? (
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading messages...</p>
                  ) : annMessages.length === 0 ? (
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>No messages found.</p>
                  ) : (
                    annMessages.map((ch) => (
                      <div key={ch.channel_id}>
                        <p className="text-xs font-semibold mb-2" style={{ color: homeTheme.text.secondary }}>#{ch.channel_name}</p>
                        <div className="space-y-2">
                          {ch.messages.map((msg) => (
                            <div key={msg.id} className="flex items-start gap-3 p-3 rounded-lg" style={{ backgroundColor: homeTheme.background.primary }}>
                              {msg.author.avatar_url && (
                                <img src={msg.author.avatar_url} alt="" className="w-7 h-7 rounded-full shrink-0" />
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-0.5">
                                  <span className="text-xs font-semibold" style={{ color: homeTheme.text.primary }}>{msg.author.username}</span>
                                  <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                                    {new Date(msg.timestamp).toLocaleDateString()}
                                  </span>
                                  {msg.is_hidden && (
                                    <span className="text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: '#dc262622', color: '#fca5a5' }}>Hidden</span>
                                  )}
                                </div>
                                <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>
                                  {msg.content ? msg.content.slice(0, 100) + (msg.content.length > 100 ? '…' : '') : '(no text)'}
                                </p>
                              </div>
                              <button
                                onClick={() => toggleHideMessage(ch.channel_id, msg.id, !!msg.is_hidden)}
                                className="shrink-0 text-xs px-2 py-1 rounded"
                                style={msg.is_hidden
                                  ? { backgroundColor: '#22c55e22', color: '#4ade80' }
                                  : { backgroundColor: '#64748b22', color: '#94a3b8' }
                                }
                                title={msg.is_hidden ? 'Unhide' : 'Hide from public page'}
                              >
                                {msg.is_hidden ? 'Show' : 'Hide'}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---- Section 3: Role Sync ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <h4 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Role Sync</h4>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            Two-way sync between committee roles and Discord roles. Assigning a committee role will grant the Discord role (and vice versa).
          </p>

          {committeeRoles.length === 0 ? (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>No committee roles found.</p>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border overflow-hidden" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ backgroundColor: `${homeTheme.accents.primary}11` }}>
                      <th className="text-left px-4 py-2 text-xs font-semibold" style={{ color: homeTheme.text.secondary }}>Committee Role</th>
                      <th className="text-left px-4 py-2 text-xs font-semibold" style={{ color: homeTheme.text.secondary }}>Discord Role &amp; Sync Options</th>
                    </tr>
                  </thead>
                  <tbody>
                    {committeeRoles.map((role) => (
                      <tr key={role.role_id} className="border-t" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
                        <td className="px-4 py-3 font-medium align-top" style={{ color: homeTheme.text.primary }}>{role.role_name}</td>
                        <td className="px-4 py-3">
                          {role.is_president ? (
                            <div className="flex items-center gap-2 py-1">
                              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                              </svg>
                              <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                                Presidency can only be transferred, not synced from Discord
                              </span>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <select
                                value={roleMappings[role.role_id] || ''}
                                onChange={(e) => setRoleMappings(prev => ({ ...prev, [role.role_id]: e.target.value }))}
                                className="w-full px-2 py-1 rounded border text-sm outline-none"
                                style={selectStyle}
                              >
                                <option value="">None</option>
                                {discordRoles.map((dr) => (
                                  <option key={dr.id} value={dr.id}>{dr.name}</option>
                                ))}
                              </select>
                              {roleMappings[role.role_id] && (
                                <div className="flex flex-col gap-1 pt-1">
                                  <label className="flex items-center gap-2 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={syncAdd[role.role_id] !== false}
                                      onChange={(e) => setSyncAdd(prev => ({ ...prev, [role.role_id]: e.target.checked }))}
                                      style={{ accentColor: homeTheme.accents.primary }}
                                    />
                                    <span className="text-xs" style={{ color: homeTheme.text.secondary }}>Give role on site if role given in Discord</span>
                                  </label>
                                  <label className="flex items-center gap-2 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={syncRemove[role.role_id] !== false}
                                      onChange={(e) => setSyncRemove(prev => ({ ...prev, [role.role_id]: e.target.checked }))}
                                      style={{ accentColor: homeTheme.accents.primary }}
                                    />
                                    <span className="text-xs" style={{ color: homeTheme.text.secondary }}>Remove role on site if removed on Discord</span>
                                  </label>
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <button
                  onClick={handleSaveMappings}
                  disabled={savingMappings}
                  className="px-4 py-2 rounded-lg font-medium"
                  style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
                >
                  {savingMappings ? 'Saving...' : mappingsSaved ? 'Saved!' : 'Save Mappings'}
                </button>
                <button
                  onClick={handleSyncAll}
                  disabled={syncingAll}
                  className="px-4 py-2 rounded-lg font-medium"
                  style={{ backgroundColor: '#5865F222', color: '#5865F2' }}
                >
                  {syncingAll ? 'Syncing...' : 'Sync All Now'}
                </button>
                {isPresident && (
                  <button
                    onClick={handleNotifyUnsigned}
                    disabled={notifyingUnsigned}
                    className="px-4 py-2 rounded-lg font-medium"
                    style={{ backgroundColor: '#f59e0b22', color: '#fbbf24' }}
                  >
                    {notifyingUnsigned ? 'Notifying...' : 'Notify Unsigned Members'}
                  </button>
                )}
              </div>
              {notifyUnsignedResult && (
                <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                  Notified {notifyUnsignedResult.notified} member(s) ({notifyUnsignedResult.already_registered} already registered, {notifyUnsignedResult.dm_failed} DM failed)
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---- Section: Committee Discord Server ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <h4 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Committee Discord Server</h4>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            Link a separate private committee server for welfare discussions and committee-only channels.
            The welfare forum channel will be sourced from this server if linked.
            The /welfare slash commands will also work in this server.
          </p>

          {status?.committeeGuild ? (
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                {status.committeeGuild.icon && (
                  <img src={status.committeeGuild.icon} alt="" className="w-6 h-6 rounded-full" />
                )}
                <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                  {status.committeeGuild.name || status.committeeGuild.id}
                </span>
              </div>
              <button
                onClick={handleUnlinkCommitteeGuild}
                className="text-sm px-3 py-1.5 rounded-lg font-medium"
                style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#f87171' }}
              >
                Unlink
              </button>
            </div>
          ) : (
            <div>
              {showCommitteeGuildPicker ? (
                <div className="space-y-2">
                  {guilds.length === 0 ? (
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>No manageable servers found.</p>
                  ) : (
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {guilds.map(g => (
                        <button
                          key={g.id}
                          onClick={() => handleLinkCommitteeGuild(g.id)}
                          disabled={linkingCommittee}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors disabled:opacity-50"
                          style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.primary }}
                        >
                          {g.icon && <img src={`https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=32`} alt="" className="w-5 h-5 rounded-full" />}
                          <span className="text-sm">{g.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {committeeGuildInviteUrl && (
                    <p className="text-xs" style={{ color: '#fbbf24' }}>
                      Bot not in that server. Once invited, click the server again.
                    </p>
                  )}
                  {committeeGuildLinkError && (
                    <p className="text-xs" style={{ color: '#f87171' }}>{committeeGuildLinkError}</p>
                  )}
                  <button
                    onClick={() => setShowCommitteeGuildPicker(false)}
                    className="text-xs px-3 py-1.5 rounded-lg"
                    style={{ color: homeTheme.text.muted }}
                  >
                    Cancel
                  </button>
                </div>
              ) : uniIsPremium ? (
                <button
                  onClick={handleShowCommitteeLinkFlow}
                  disabled={linkingCommittee}
                  className="px-4 py-2 rounded-lg text-sm font-medium"
                  style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                >
                  {linkingCommittee ? 'Loading...' : 'Link Committee Server'}
                </button>
              ) : (
                <p className="text-sm px-3 py-2 rounded-lg border border-dashed" style={{ borderColor: '#8b5cf688', color: '#a78bfa', backgroundColor: '#8b5cf611' }}>
                  Linking a committee server is a premium feature. Contact a platform admin to upgrade.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---- Section: Welfare Forum Channel ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <h4 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Welfare Forum Channel</h4>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            When a welfare ticket is created, the bot opens a forum thread here for welfare officers to discuss it (premium).
            You can also import existing threads as tickets (premium).
            {status?.committeeGuild ? ' Channels shown are from your committee server.' : ''}
          </p>

          {(committeeChannels || channels) ? (
            <div className="flex items-center gap-3 flex-wrap">
              <select
                value={welfareForum}
                onChange={(e) => setWelfareForum(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border outline-none"
                style={selectStyle}
              >
                <option value="">None</option>
                {(committeeChannels?.forumChannels || channels?.forumChannels || []).map((c) => (
                  <option key={c.id} value={c.id}>#{c.name}</option>
                ))}
                {(committeeChannels?.textChannels || channels?.textChannels || []).map((c) => (
                  <option key={c.id} value={c.id}>#{c.name} (text)</option>
                ))}
              </select>
              <button
                onClick={handleSaveDefaults}
                disabled={savingDefaults}
                className="px-4 py-2 rounded-lg font-medium shrink-0"
                style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
              >
                {savingDefaults ? 'Saving...' : defaultsSaved ? 'Saved!' : 'Save'}
              </button>
            </div>
          ) : (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading channels...</p>
          )}
        </div>
      )}

      {/* ---- Section: Audit Log Channel ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <h4 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Audit Log Channel</h4>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            Post a message whenever a key action happens: welfare tickets, trial events, team changes, tasks.
            Can be a channel in your main server or your committee server.
          </p>

          {(committeeChannels || channels) ? (
            <div className="flex items-center gap-3 flex-wrap">
              <select
                value={auditLogChannel}
                onChange={(e) => setAuditLogChannel(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border outline-none"
                style={selectStyle}
              >
                <option value="">Disabled</option>
                {committeeChannels?.textChannels && committeeChannels.textChannels.length > 0 && (
                  <optgroup label={`Committee: ${committeeChannels.guildName}`}>
                    {committeeChannels.textChannels.map((c) => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </optgroup>
                )}
                {channels?.textChannels && channels.textChannels.length > 0 && (
                  <optgroup label="Main Server">
                    {channels.textChannels.map((c) => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button
                onClick={handleSaveDefaults}
                disabled={savingDefaults}
                className="px-4 py-2 rounded-lg font-medium shrink-0"
                style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
              >
                {savingDefaults ? 'Saving...' : defaultsSaved ? 'Saved!' : 'Save'}
              </button>
            </div>
          ) : (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading channels...</p>
          )}
        </div>
      )}

      {/* ---- Section: Society Mail Notifications ---- */}
      {isLinked && (
        <div className="rounded-xl border p-6" style={sectionCardStyle}>
          <h4 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Society Mail Notifications</h4>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            When another society sends you a message, the bot will post a rich embed here with the sender, subject, and body.
            Can be a channel in your main server or your committee server.
          </p>

          {(committeeChannels || channels) ? (
            <div className="flex items-center gap-3 flex-wrap">
              <select
                value={mailNotifChannel}
                onChange={(e) => setMailNotifChannel(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border outline-none"
                style={selectStyle}
              >
                <option value="">Disabled</option>
                {committeeChannels?.textChannels && committeeChannels.textChannels.length > 0 && (
                  <optgroup label={`Committee: ${committeeChannels.guildName}`}>
                    {committeeChannels.textChannels.map((c) => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </optgroup>
                )}
                {channels?.textChannels && channels.textChannels.length > 0 && (
                  <optgroup label="Main Server">
                    {channels.textChannels.map((c) => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button
                onClick={handleSaveDefaults}
                disabled={savingDefaults}
                className="px-4 py-2 rounded-lg font-medium shrink-0"
                style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
              >
                {savingDefaults ? 'Saving...' : defaultsSaved ? 'Saved!' : 'Save'}
              </button>
            </div>
          ) : (
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading channels...</p>
          )}
        </div>
      )}
    </div>
  );
};

export default DiscordSettings;
