import ReactMarkdown from 'react-markdown';
import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface RichTextSectionProps {
  section: PageSection;
  accentColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const RichTextSection = ({ section, accentColor = '#6366f1', subtitleStyle, isPremium = false }: RichTextSectionProps) => {
  const content = (section.config?.content as string) || '';
  const heading = (section.config?.heading as string) || '';

  if (!content && !heading) return null;

  return (
    <div className="py-10 px-4 max-w-4xl mx-auto">
      {heading && (
        <SectionHeading text={heading} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-6" />
      )}
      <div
        className="prose prose-invert prose-lg max-w-none"
        style={{ '--tw-prose-links': accentColor } as React.CSSProperties}
      >
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  );
};

export default RichTextSection;
