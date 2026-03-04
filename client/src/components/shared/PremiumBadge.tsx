// PremiumBadge — shown next to premium users and universities

interface PremiumBadgeProps {
  variant?: 'user' | 'uni';
  size?: number;
  className?: string;
}

const COLOURS = {
  user: '#f59e0b', // amber
  uni:  '#8b5cf6', // purple
};

export const PremiumBadge = ({ variant = 'user', size = 14, className = '' }: PremiumBadgeProps) => {
  const colour = COLOURS[variant];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold ${className}`}
      style={{
        fontSize: size - 2,
        paddingInline: size * 0.6,
        paddingBlock: size * 0.15,
        backgroundColor: `${colour}22`,
        color: colour,
        border: `1px solid ${colour}44`,
        lineHeight: 1.4,
      }}
      title={variant === 'uni' ? 'Premium University' : 'Premium Member'}
    >
      {/* Star icon */}
      <svg
        viewBox="0 0 20 20"
        fill="currentColor"
        width={size}
        height={size}
        style={{ flexShrink: 0 }}
        aria-hidden="true"
      >
        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
      </svg>
      Premium
    </span>
  );
};

export default PremiumBadge;
