import { useState } from 'react';
import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface GalleryImage {
  url: string;
  caption?: string;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const GallerySection = ({ section, accentColor = '#6366f1', subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || '';
  const images: GalleryImage[] = (section.config?.images as GalleryImage[]) || [];
  const [lightbox, setLightbox] = useState<number | null>(null);

  if (images.length === 0) return null;

  const safeImages = images.filter(img => {
    try { new URL(img.url); return true; } catch { return false; }
  });

  if (safeImages.length === 0) return null;

  return (
    <div className="py-10 px-4 max-w-5xl mx-auto">
      {title && (
        <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {safeImages.map((img, i) => (
          <button
            key={i}
            type="button"
            className="relative overflow-hidden rounded-xl aspect-video focus:outline-none focus-visible:ring-2 group"
            style={{ outlineColor: accentColor }}
            onClick={() => setLightbox(i)}
            aria-label={img.caption || `Gallery image ${i + 1}`}
          >
            <img
              src={img.url}
              alt={img.caption || ''}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            {img.caption && (
              <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity">
                <p className="text-xs text-white truncate">{img.caption}</p>
              </div>
            )}
          </button>
        ))}
      </div>

      {/* Lightbox */}
      {lightbox !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Image lightbox"
        >
          <div className="relative max-w-4xl w-full" onClick={e => e.stopPropagation()}>
            <img
              src={safeImages[lightbox].url}
              alt={safeImages[lightbox].caption || ''}
              className="w-full max-h-[80vh] object-contain rounded-xl"
            />
            {safeImages[lightbox].caption && (
              <p className="text-center text-sm mt-3 text-white/70">{safeImages[lightbox].caption}</p>
            )}
            <div className="flex justify-center gap-3 mt-4">
              <button
                type="button"
                className="p-2 rounded-lg border text-white disabled:opacity-30"
                style={{ borderColor: `${accentColor}44` }}
                disabled={lightbox === 0}
                onClick={() => setLightbox(l => (l !== null ? l - 1 : null))}
                aria-label="Previous image"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                className="p-2 rounded-lg border text-white disabled:opacity-30"
                style={{ borderColor: `${accentColor}44` }}
                disabled={lightbox === safeImages.length - 1}
                onClick={() => setLightbox(l => (l !== null ? l + 1 : null))}
                aria-label="Next image"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
              <button
                type="button"
                className="p-2 rounded-lg border text-white ml-2"
                style={{ borderColor: `${accentColor}44` }}
                onClick={() => setLightbox(null)}
                aria-label="Close lightbox"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GallerySection;
