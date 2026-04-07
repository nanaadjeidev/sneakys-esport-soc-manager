import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface Props {
  section: PageSection;
  accentColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

/**
 * Premium-only custom HTML section.
 * Renders arbitrary HTML in a sandboxed iframe using srcdoc.
 * The sandbox attribute intentionally omits 'allow-same-origin' to prevent
 * the embedded content from accessing parent page resources or cookies.
 */
const CustomHtmlSection = ({ section, accentColor = '#6366f1', subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || '';
  const html = (section.config?.html as string) || '';
  const height = Math.max(100, Math.min(parseInt((section.config?.height as string) || '300', 10) || 300, 1200));

  // Only premium pages can render custom HTML
  if (!isPremium) return null;
  if (!html.trim()) return null;

  return (
    <div className="py-6 px-4 max-w-4xl mx-auto">
      {title && (
        <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-6" />
      )}
      <iframe
        srcDoc={html}
        title={title || 'Custom content'}
        width="100%"
        height={height}
        className="rounded-xl border w-full"
        style={{ borderColor: `${accentColor}22` }}
        // Intentionally no 'allow-same-origin' - prevents frame from reading cookies/localStorage
        sandbox="allow-scripts allow-popups allow-forms"
        loading="lazy"
      />
    </div>
  );
};

export default CustomHtmlSection;
