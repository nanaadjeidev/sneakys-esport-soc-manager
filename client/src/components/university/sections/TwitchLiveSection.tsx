import { useState, useEffect } from 'react';
import { PageSection } from '../../../types/universityProfile';

interface LiveData {
  is_live: boolean;
  title?: string;
  game_name?: string;
  viewer_count?: number;
  thumbnail_url?: string;
  error?: string;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  cardColor?: string;
}

const TwitchLiveSection = ({ section, accentColor = '#6366f1', cardColor = 'rgba(255,255,255,0.05)' }: Props) => {
  const channel = ((section.config?.channel as string) || '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '');
  const [data, setData] = useState<LiveData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!channel) { setLoading(false); return; }
    fetch(`/api/university/twitch-live?channel=${encodeURIComponent(channel)}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setData(d))
      .catch(() => setData({ is_live: false }))
      .finally(() => setLoading(false));
  }, [channel]);

  if (!channel || loading) return null;

  if (!data || data.error === 'Twitch not configured') {
    return (
      <div className="py-4 px-4 max-w-lg mx-auto sm:mx-0">
        <div className="rounded-xl border border-dashed px-4 py-3 flex items-center gap-3" style={{ borderColor: 'rgba(145,70,255,0.3)', backgroundColor: 'rgba(145,70,255,0.05)' }}>
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="#9146FF" opacity="0.6">
            <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
          </svg>
          <p className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>
            Twitch integration is not configured. Add <code className="font-mono">TWITCH_CLIENT_ID</code> and <code className="font-mono">TWITCH_CLIENT_SECRET</code> to your server environment.
          </p>
        </div>
      </div>
    );
  }

  if (!data.is_live) return null;

  const thumbUrl = data.thumbnail_url
    ? data.thumbnail_url.replace('{width}', '640').replace('{height}', '360')
    : null;

  const channelUrl = `https://www.twitch.tv/${channel}`;

  return (
    <div className="py-6 px-4 max-w-lg mx-auto sm:mx-0">
      <a
        href={channelUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-xl overflow-hidden border hover:opacity-90 transition-opacity"
        style={{ borderColor: '#9146FF44', backgroundColor: cardColor }}
        aria-label={`Watch ${channel} live on Twitch`}
      >
        {thumbUrl && (
          <div className="relative">
            <img src={thumbUrl} alt="Stream thumbnail" className="w-full aspect-video object-cover" />
            <span className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold text-white" style={{ backgroundColor: '#9146FF' }}>
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse inline-block" />
              LIVE
            </span>
            {data.viewer_count !== undefined && (
              <span className="absolute top-2 right-2 px-2 py-0.5 rounded text-xs font-medium text-white bg-black/60">
                {data.viewer_count.toLocaleString()} viewers
              </span>
            )}
          </div>
        )}
        <div className="px-4 py-3">
          <div className="flex items-center gap-2 mb-1">
            {/* Twitch logo */}
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#9146FF">
              <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
            </svg>
            <span className="text-sm font-semibold" style={{ color: '#9146FF' }}>{channel}</span>
          </div>
          {data.title && <p className="text-sm font-medium leading-snug" style={{ color: 'rgba(255,255,255,0.9)' }}>{data.title}</p>}
          {data.game_name && <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>Playing: {data.game_name}</p>}
        </div>
      </a>
    </div>
  );
};

export default TwitchLiveSection;
