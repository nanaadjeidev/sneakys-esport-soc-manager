import { useState } from 'react';
import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface FaqItem {
  question: string;
  answer: string;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const FaqSection = ({ section, accentColor = '#6366f1', subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || 'FAQ';
  const items: FaqItem[] = (section.config?.items as FaqItem[]) || [];
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (items.length === 0) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      <div className="max-w-3xl space-y-2">
        {items.map((item, i) => {
          const isOpen = openIndex === i;
          return (
            <div
              key={i}
              className="rounded-xl overflow-hidden border transition-colors"
              style={{ borderColor: isOpen ? `${accentColor}44` : `${accentColor}18` }}
            >
              <button
                type="button"
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
                style={{ backgroundColor: isOpen ? `${accentColor}12` : 'rgba(255,255,255,0.03)' }}
                onClick={() => setOpenIndex(isOpen ? null : i)}
                aria-expanded={isOpen}
              >
                <span className="font-semibold text-sm sm:text-base" style={{ color: isOpen ? accentColor : 'rgba(255,255,255,0.9)' }}>
                  {item.question}
                </span>
                <svg
                  className="w-4 h-4 shrink-0 transition-transform duration-200"
                  style={{ color: accentColor, transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {isOpen && (
                <div className="px-5 pb-4 pt-1 text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.65)' }}>
                  {item.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default FaqSection;
