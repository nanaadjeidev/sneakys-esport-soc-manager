import { PageSection } from '../../../types/universityProfile';

interface CustomImageSectionProps {
  section: PageSection;
  accentColor?: string;
}

const CustomImageSection = ({ section, accentColor = '#6366f1' }: CustomImageSectionProps) => {
  const imageUrl = (section.config?.image_url as string) || '';
  const caption = (section.config?.caption as string) || '';
  const linkUrl = (section.config?.link_url as string) || '';

  if (!imageUrl) return null;

  const inner = (
    <div className="relative">
      <img
        src={imageUrl}
        alt={caption || 'Section image'}
        className="w-full rounded-xl object-cover max-h-[500px]"
      />
      {caption && (
        <p className="mt-3 text-sm text-center text-gray-400">{caption}</p>
      )}
    </div>
  );

  return (
    <div className="py-10 px-4 max-w-5xl mx-auto">
      {linkUrl ? (
        <a
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block hover:opacity-90 transition-opacity"
          style={{ color: accentColor }}
        >
          {inner}
          <span className="text-xs mt-1 inline-block hover:underline" style={{ color: accentColor }}>
            {linkUrl}
          </span>
        </a>
      ) : inner}
    </div>
  );
};

export default CustomImageSection;
