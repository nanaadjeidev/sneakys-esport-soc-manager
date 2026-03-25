import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

/**
 * Extracts a safe embed URL from a YouTube or Twitch URL.
 * Only generates embed URLs for known trusted providers.
 * Returns null for any unrecognised URL.
 */
function resolveEmbedUrl(raw: string): { embedUrl: string; provider: 'youtube' | 'twitch' } | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());

    // YouTube: youtube.com/watch?v=ID or youtu.be/ID
    if (url.hostname === 'www.youtube.com' || url.hostname === 'youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) {
        return { embedUrl: `https://www.youtube-nocookie.com/embed/${v}`, provider: 'youtube' };
      }
      // youtube.com/live/ID format
      const livePath = url.pathname.match(/^\/live\/([a-zA-Z0-9_-]{11})$/);
      if (livePath) {
        return { embedUrl: `https://www.youtube-nocookie.com/embed/${livePath[1]}`, provider: 'youtube' };
      }
    }
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.slice(1);
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return { embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, provider: 'youtube' };
      }
    }

    // Twitch: twitch.tv/videos/ID (VOD) or twitch.tv/CHANNEL (stream)
    if (url.hostname === 'www.twitch.tv' || url.hostname === 'twitch.tv') {
      const vodMatch = url.pathname.match(/^\/videos\/(\d+)$/);
      if (vodMatch) {
        return { embedUrl: `https://player.twitch.tv/?video=${vodMatch[1]}&parent=${window.location.hostname}&autoplay=false`, provider: 'twitch' };
      }
      const channel = url.pathname.slice(1).replace(/\//g, '');
      if (channel && /^[a-zA-Z0-9_]{1,25}$/.test(channel)) {
        return { embedUrl: `https://player.twitch.tv/?channel=${channel}&parent=${window.location.hostname}&autoplay=false`, provider: 'twitch' };
      }
    }
  } catch {
    // Invalid URL
  }
  return null;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const VideoEmbedSection = ({ section, accentColor = '#6366f1', subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || '';
  const videoUrl = (section.config?.video_url as string) || '';

  const resolved = resolveEmbedUrl(videoUrl);

  if (!resolved) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      {title && (
        <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-6" />
      )}
      <div className="max-w-4xl">
        <div className="relative w-full rounded-xl overflow-hidden" style={{ paddingBottom: '56.25%' /* 16:9 */ }}>
          <iframe
            src={resolved.embedUrl}
            title={title || 'Video'}
            className="absolute inset-0 w-full h-full"
            allowFullScreen
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-fullscreen"
            loading="lazy"
          />
        </div>
      </div>
    </div>
  );
};

export default VideoEmbedSection;
