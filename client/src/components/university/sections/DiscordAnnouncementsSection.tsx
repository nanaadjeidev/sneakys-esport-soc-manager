import { useState, useEffect } from 'react';
import { PageSection } from '../../../types/universityProfile';
import { getUniversityAnnouncements } from '../../../services/publicService';
import SectionHeading from './SectionHeading';

interface DiscordMessage {
  id: string;
  content: string;
  author: { username: string; avatar_url: string };
  timestamp: string;
  attachments: { url: string; content_type: string | null }[];
  embeds: {
    title: string | null;
    description: string | null;
    url: string | null;
    image: string | null;
    color: number | null;
  }[];
}

interface Channel {
  channel_id: string;
  channel_name: string;
  guild_id: string | null;
  messages: DiscordMessage[];
}

interface Props {
  section: PageSection;
  accentColor: string;
  uniSlug: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const SkeletonCard = ({ accentColor }: { accentColor: string }) => (
  <div className="rounded-xl border p-4 animate-pulse" style={{ borderColor: `${accentColor}22`, backgroundColor: `${accentColor}08` }}>
    <div className="flex items-center gap-2 mb-3">
      <div className="w-7 h-7 rounded-full" style={{ backgroundColor: `${accentColor}22` }} />
      <div className="h-3 w-24 rounded" style={{ backgroundColor: `${accentColor}22` }} />
    </div>
    <div className="space-y-2">
      <div className="h-3 w-full rounded" style={{ backgroundColor: `${accentColor}22` }} />
      <div className="h-3 w-3/4 rounded" style={{ backgroundColor: `${accentColor}22` }} />
    </div>
  </div>
);

const DiscordIcon = () => (
  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2' }}>
    <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
  </svg>
);

const DiscordAnnouncementsSection = ({ section, accentColor, uniSlug, subtitleStyle, isPremium = false }: Props) => {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  const title = (section.config?.title as string) || 'Discord News';

  useEffect(() => {
    getUniversityAnnouncements(uniSlug)
      .then(data => setChannels((data?.channels ?? []) as Channel[]))
      .catch(() => setChannels([]))
      .finally(() => setIsLoading(false));
  }, [uniSlug]);

  const allMessages = channels.flatMap(ch =>
    ch.messages.map(m => ({ ...m, channel_id: ch.channel_id, guild_id: ch.guild_id, channel_name: ch.channel_name }))
  ).slice(0, 5);

  const visibleMessages = expanded ? allMessages : allMessages.slice(0, 1);
  const hasMore = allMessages.length > 1;

  const renderMessage = (msg: typeof allMessages[0]) => {
    const imageUrl = msg.attachments.find(a => a.content_type?.startsWith('image/'))?.url
      || msg.embeds[0]?.image
      || null;
    const text = msg.content || msg.embeds[0]?.description || '';
    const truncated = text.length > 500 ? text.slice(0, 500) + '…' : text;
    const discordLink = msg.guild_id
      ? `https://discord.com/channels/${msg.guild_id}/${msg.channel_id}/${msg.id}`
      : `https://discord.com/channels/@me`;

    return (
      <div
        key={msg.id}
        className="rounded-xl border overflow-hidden flex flex-col"
        style={{ borderColor: `${accentColor}22`, backgroundColor: `${accentColor}08` }}
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            className="w-full object-cover"
            style={{ maxHeight: '180px' }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        )}
        <div className="p-4 flex flex-col flex-1">
          <div className="flex items-center gap-2 mb-2">
            {msg.author.avatar_url && (
              <img src={msg.author.avatar_url} alt="" className="w-6 h-6 rounded-full" />
            )}
            <span className="text-xs font-semibold" style={{ color: accentColor }}>{msg.author.username}</span>
            <span className="text-xs opacity-50 ml-auto">{timeAgo(msg.timestamp)}</span>
          </div>
          {msg.embeds[0]?.title && (
            <p className="font-semibold text-sm mb-1">{msg.embeds[0].title}</p>
          )}
          {truncated && (
            <p className="text-sm opacity-80 flex-1 whitespace-pre-line">{truncated}</p>
          )}
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs opacity-40">#{msg.channel_name}</span>
            <a
              href={discordLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs flex items-center gap-1 hover:opacity-70 transition-opacity"
              style={{ color: '#5865F2' }}
            >
              <DiscordIcon />
              Read in Discord
            </a>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="py-6 px-4 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <DiscordIcon />
        <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="flex-1" />
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-4">
          {[1, 2].map(i => <SkeletonCard key={i} accentColor={accentColor} />)}
        </div>
      ) : allMessages.length === 0 ? (
        <p className="text-sm opacity-60">No announcements yet.</p>
      ) : (
        <>
          <div className="flex flex-col gap-4">
            {visibleMessages.map(renderMessage)}
          </div>

          {hasMore && (
            <button
              onClick={() => setExpanded(v => !v)}
              className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all"
              style={{
                backgroundColor: `${accentColor}18`,
                border: `1px solid ${accentColor}33`,
                color: accentColor,
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${accentColor}28`; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = `${accentColor}18`; }}
            >
              <svg
                className="w-4 h-4 transition-transform duration-200"
                style={{ transform: expanded ? 'rotate(180deg)' : 'none' }}
                fill="none" stroke="currentColor" viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
              {expanded ? 'Show less' : `Show ${allMessages.length - 1} more post${allMessages.length - 1 !== 1 ? 's' : ''}`}
            </button>
          )}
        </>
      )}
    </div>
  );
};

export default DiscordAnnouncementsSection;
