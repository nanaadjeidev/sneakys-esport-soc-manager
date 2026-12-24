import { useState, useEffect } from 'react';
import { PageSection } from '../../../types/universityProfile';

interface LiveData {
  is_live: boolean;
  title?: string;
  thumbnail_url?: string;
  channel_name?: string;
  video_id?: string;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  cardColor?: string;
}

/**
 * Extracts a YouTube channel handle or ID from various URL forms:
 * - https://youtube.com/@handle
 * - https://youtube.com/channel/UCxxx
 * - https://youtube.com/c/name
 * Returns { type: 'handle'|'channel_id'|'custom', value } or null.
 */
function parseYouTubeChannel(raw: string): { type: string; value: string } | null {
  const cleaned = raw.trim();
  try {
    const url = new URL(cleaned.startsWith('http') ? cleaned : `https://${cleaned}`);
    if (url.hostname !== 'www.youtube.com' && url.hostname !== 'youtube.com') return null;
    const handleMatch = url.pathname.match(/^\/@([a-zA-Z0-9._-]+)$/);
    if (handleMatch) return { type: 'handle', value: handleMatch[1] };
    const channelMatch = url.pathname.match(/^\/channel\/(UC[a-zA-Z0-9_-]{22})$/);
    if (channelMatch) return { type: 'channel_id', value: channelMatch[1] };
    const customMatch = url.pathname.match(/^\/c\/([a-zA-Z0-9._-]+)$/);
    if (customMatch) return { type: 'custom', value: customMatch[1] };
  } catch {
    // Not a URL - treat as raw handle
  }
  // Bare handle (no URL)
  if (/^@?[a-zA-Z0-9._-]{3,50}$/.test(cleaned)) {
    return { type: 'handle', value: cleaned.replace(/^@/, '') };
  }
  return null;
}

const YouTubeLiveSection = ({ section, accentColor = '#6366f1', cardColor = 'rgba(255,255,255,0.05)' }: Props) => {
  const channelRaw = (section.config?.channel as string) || '';
  const [data, setData] = useState<LiveData | null>(null);
  const [loading, setLoading] = useState(true);

  const parsed = parseYouTubeChannel(channelRaw);

  useEffect(() => {
    if (!parsed) { setLoading(false); return; }
    fetch(`/api/university/youtube-live?type=${encodeURIComponent(parsed.type)}&value=${encodeURIComponent(parsed.value)}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setData(d))
      .catch(() => setData({ is_live: false }))
      .finally(() => setLoading(false));
  }, [channelRaw]);

  if (!parsed || loading || !data || !data.is_live) return null;

  const watchUrl = data.video_id ? `https://www.youtube.com/watch?v=${data.video_id}` : `https://www.youtube.com/@${parsed.value}`;

  return (
    <div className="py-6 px-4 max-w-lg mx-auto sm:mx-0">
      <a
        href={watchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-xl overflow-hidden border hover:opacity-90 transition-opacity"
        style={{ borderColor: '#FF000044', backgroundColor: cardColor }}
        aria-label={`Watch ${data.channel_name || parsed.value} live on YouTube`}
      >
        {data.thumbnail_url && (
          <div className="relative">
            <img src={data.thumbnail_url} alt="Live stream thumbnail" className="w-full aspect-video object-cover" />
            <span className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold text-white bg-red-600">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse inline-block" />
              LIVE
            </span>
          </div>
        )}
        <div className="px-4 py-3">
          <div className="flex items-center gap-2 mb-1">
            {/* YouTube logo */}
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#FF0000">
              <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
            </svg>
            <span className="text-sm font-semibold text-red-400">{data.channel_name || parsed.value}</span>
          </div>
          {data.title && <p className="text-sm font-medium leading-snug" style={{ color: 'rgba(255,255,255,0.9)' }}>{data.title}</p>}
        </div>
      </a>
    </div>
  );
};

export default YouTubeLiveSection;
