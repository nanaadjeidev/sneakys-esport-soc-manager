import { PageSection } from '../../../types/universityProfile';

interface Props {
  section: PageSection;
  accentColor?: string;
  bgColor?: string;
}

/** Returns true when a hex colour is perceived as light (brightness > 128). */
function isLightHex(hex: string): boolean {
  const h = hex.replace('#', '');
  if (h.length < 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  // Standard perceived-brightness formula (ITU-R BT.601)
  return (r * 299 + g * 587 + b * 114) / 1000 > 128;
}

/** Replace or add the `theme` query param in a Discord widget URL. */
function withTheme(url: string, theme: 'light' | 'dark'): string {
  try {
    const u = new URL(url);
    u.searchParams.set('theme', theme);
    return u.toString();
  } catch {
    // Fallback: naive replace
    return url.replace(/theme=(dark|light)/, `theme=${theme}`);
  }
}

const DiscordWidgetSection = ({ section, accentColor = '#6366f1', bgColor = '#0f172a' }: Props) => {
  const rawUrl = (section.config?.widget_url as string) || '';
  if (!rawUrl) return null;

  const theme = isLightHex(bgColor) ? 'light' : 'dark';
  const widgetUrl = withTheme(rawUrl, theme);

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <iframe
        src={widgetUrl}
        width="350"
        height="500"
        allowTransparency={true}
        frameBorder={0}
        sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"
        className="rounded-xl block"
        style={{ border: `1px solid ${accentColor}33`, width: '350px', maxWidth: '100%', minWidth: '0' }}
        title="Discord Widget"
      />
    </div>
  );
};

export default DiscordWidgetSection;
