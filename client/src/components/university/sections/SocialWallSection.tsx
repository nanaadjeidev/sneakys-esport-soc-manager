import { useState, useEffect, useRef } from 'react';
import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

function loadTwitterScript() {
  if (document.getElementById('twitter-wjs')) return;
  const s = document.createElement('script');
  s.id = 'twitter-wjs';
  s.src = 'https://platform.twitter.com/widgets.js';
  s.async = true;
  s.charset = 'utf-8';
  document.head.appendChild(s);
}

interface EmbedResult {
  html: string | null;
  loading: boolean;
  error: boolean;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const SUPPORTED_PATTERNS = [
  /^https:\/\/(www\.)?(twitter\.com|x\.com)\//,
  /^https:\/\/(www\.)?tiktok\.com\//,
];

function isSupportedUrl(url: string): boolean {
  return SUPPORTED_PATTERNS.some(p => p.test(url));
}

const SocialEmbed = ({ url, accentColor }: { url: string; accentColor: string }) => {
  const [state, setState] = useState<EmbedResult>({ html: null, loading: true, error: false });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSupportedUrl(url)) {
      setState({ html: null, loading: false, error: true });
      return;
    }
    fetch(`/api/university/oembed?url=${encodeURIComponent(url)}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setState({ html: d.html || null, loading: false, error: !d.html }))
      .catch(() => setState({ html: null, loading: false, error: true }));
  }, [url]);

  // After Twitter/X HTML is injected, load the widget script and re-process the container
  useEffect(() => {
    if (!state.html || !containerRef.current) return;
    if (/twitter\.com|x\.com/i.test(url)) {
      loadTwitterScript();
      const twttr = (window as Window & { twttr?: { widgets?: { load: (el: HTMLElement) => void } } }).twttr;
      twttr?.widgets?.load(containerRef.current);
    }
  }, [state.html, url]);

  if (state.loading) {
    return (
      <div className="rounded-xl border p-6 flex justify-center" style={{ borderColor: `${accentColor}18` }}>
        <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: `${accentColor}55`, borderTopColor: 'transparent' }} />
      </div>
    );
  }

  if (state.error || !state.html) {
    return (
      <div className="rounded-xl border p-4 text-xs text-center" style={{ borderColor: `${accentColor}18`, color: 'rgba(255,255,255,0.4)' }}>
        Could not load embed
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="social-embed-container overflow-hidden rounded-xl"
      // oEmbed HTML is sanitised server-side to only forward safe fields (html, author_name, provider_name)
      // The HTML comes from official oEmbed endpoints (Twitter/TikTok) and is rendered as-is
      dangerouslySetInnerHTML={{ __html: state.html }}
    />
  );
};

const SocialWallSection = ({ section, accentColor = '#6366f1', subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || '';
  const urls: string[] = (section.config?.urls as string[]) || [];

  const validUrls = urls.filter(u => typeof u === 'string' && u.trim() && isSupportedUrl(u.trim())).slice(0, 6);

  if (validUrls.length === 0) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      {title && (
        <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {validUrls.map((url, i) => (
          <SocialEmbed key={i} url={url} accentColor={accentColor} />
        ))}
      </div>
    </div>
  );
};

export default SocialWallSection;
