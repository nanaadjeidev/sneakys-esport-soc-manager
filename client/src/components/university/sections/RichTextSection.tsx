import ReactMarkdown from 'react-markdown';
import { PageSection } from '../../../types/universityProfile';

interface RichTextSectionProps {
  section: PageSection;
  accentColor?: string;
}

const RichTextSection = ({ section, accentColor = '#6366f1' }: RichTextSectionProps) => {
  const content = (section.config?.content as string) || '';
  const heading = (section.config?.heading as string) || '';

  if (!content && !heading) return null;

  return (
    <div className="py-10 px-4 max-w-4xl mx-auto">
      {heading && (
        <h2 className="text-3xl font-bold text-white mb-6">{heading}</h2>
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
