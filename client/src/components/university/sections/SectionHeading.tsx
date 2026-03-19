interface SectionHeadingProps {
  text: string;
  accentColor: string;
  headingStyle: string | null | undefined;
  isPremium: boolean;
  className?: string;
}

/**
 * Premium section heading component.
 * Renders the same heading text in one of 5 structural designs.
 * Falls back to 'plain' for non-premium pages.
 */
const SectionHeading = ({
  text,
  accentColor,
  headingStyle,
  isPremium,
  className = 'mb-8',
}: SectionHeadingProps) => {
  const style = isPremium ? (headingStyle || 'plain') : 'plain';

  switch (style) {
    case 'underline':
      return (
        <div className={className}>
          <h2 className="text-3xl font-bold text-white mb-3">{text}</h2>
          <div className="h-1 w-16 rounded-full" style={{ backgroundColor: accentColor }} />
        </div>
      );

    case 'overline':
      return (
        <div className={className}>
          <div className="h-0.5 w-10 rounded-full mb-3" style={{ backgroundColor: accentColor }} />
          <h2 className="text-2xl font-bold tracking-widest uppercase" style={{ color: 'rgba(255,255,255,0.95)' }}>
            {text}
          </h2>
        </div>
      );

    case 'pill':
      return (
        <div className={className}>
          <h2
            className="inline-block text-2xl font-bold px-6 py-2 rounded-full"
            style={{
              backgroundColor: `${accentColor}18`,
              color: accentColor,
              border: `1px solid ${accentColor}33`,
            }}
          >
            {text}
          </h2>
        </div>
      );

    case 'ruled':
      return (
        <div className={`flex items-center gap-4 ${className}`}>
          <h2 className="text-3xl font-bold text-white shrink-0">{text}</h2>
          <div className="flex-1 h-px" style={{ backgroundColor: `${accentColor}33` }} />
        </div>
      );

    case 'plain':
    default:
      return <h2 className={`text-3xl font-bold text-white ${className}`}>{text}</h2>;
  }
};

export default SectionHeading;
