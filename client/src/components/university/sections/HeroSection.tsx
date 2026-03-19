import React from 'react';
import { PageSection, PageConfig } from '../../../types/universityProfile';

interface HeroSectionProps {
  section: PageSection;
  config: PageConfig | null;
  uniName: string;
  logoUrl?: string | null;
  isPremium?: boolean;
}

function getTitleStyle(titleStyle: string | null | undefined, accentColor: string): React.CSSProperties {
  switch (titleStyle) {
    case 'gradient':
      return {
        background: `linear-gradient(135deg, #ffffff 20%, ${accentColor})`,
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
      };
    case 'glow':
      return {
        color: '#ffffff',
        textShadow: `0 0 20px ${accentColor}99, 0 0 50px ${accentColor}55, 0 0 80px ${accentColor}33`,
      };
    case 'metallic':
      return {
        background: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 25%, #f8fafc 50%, #94a3b8 75%, #e2e8f0 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
      };
    default:
      return { color: '#ffffff' };
  }
}

const HeroSection = ({ section, config, uniName, logoUrl, isPremium }: HeroSectionProps) => {
  const title = (section.config?.title as string) || config?.hero_title || uniName;
  const subtitle = (section.config?.subtitle as string) || config?.hero_subtitle || '';
  const hasSectionBg = !!(section.config?.bg_image as string);
  const bgImage = (section.config?.bg_image as string) || config?.hero_image_url || '';
  const accentColor = config?.accent_color || '#6366f1';
  const titleStyle = isPremium ? getTitleStyle(config?.title_style, accentColor) : { color: '#ffffff' };
  // Section-level focal point overrides page-level; page-level used when section has no own bg
  const focalX = hasSectionBg
    ? ((section.config?.focal_x as number) ?? 50)
    : ((config?.hero_focal_x as number) ?? (section.config?.focal_x as number) ?? 50);
  const focalY = hasSectionBg
    ? ((section.config?.focal_y as number) ?? 50)
    : ((config?.hero_focal_y as number) ?? (section.config?.focal_y as number) ?? 50);

  return (
    <div
      className="relative w-full min-h-[340px] flex items-center justify-center overflow-hidden"
      style={bgImage ? {
        backgroundImage: `linear-gradient(rgba(0,0,0,0.55), rgba(0,0,0,0.55)), url(${bgImage})`,
        backgroundSize: 'cover',
        backgroundPosition: `${focalX}% ${focalY}%`,
        backgroundRepeat: 'no-repeat',
      } : {
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
      }}
    >
      <div className="relative z-10 text-center px-6 py-16 max-w-3xl mx-auto">
        {logoUrl && (
          <img
            src={logoUrl}
            alt={uniName}
            className="w-24 h-24 object-contain rounded-xl mx-auto mb-6 shadow-2xl"
          />
        )}
        <h1
          className="text-4xl md:text-6xl font-extrabold mb-4 tracking-tight"
          style={titleStyle}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="text-lg md:text-xl font-light" style={{ color: 'rgba(255,255,255,0.8)' }}>
            {subtitle}
          </p>
        )}
        <div
          className="mt-6 mx-auto w-20 h-1 rounded-full"
          style={{ backgroundColor: accentColor }}
        />
      </div>
    </div>
  );
};

export default HeroSection;
