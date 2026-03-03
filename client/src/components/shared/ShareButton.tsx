import { useState } from 'react';

interface ShareButtonProps {
  url: string;
  title: string;
  className?: string;
  style?: React.CSSProperties;
  variant?: 'icon' | 'button';
}

const ShareButton = ({ url, title, className = '', style, variant = 'icon' }: ShareButtonProps) => {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const fullUrl = `${window.location.origin}${url}`;

    if (navigator.share) {
      try {
        await navigator.share({ title, url: fullUrl });
        return;
      } catch {
        // User cancelled or share failed — fall through to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API not available
    }
  };

  if (variant === 'button') {
    return (
      <button
        onClick={handleShare}
        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${className}`}
        style={style}
      >
        {copied ? 'Copied!' : 'Share'}
      </button>
    );
  }

  return (
    <button
      onClick={handleShare}
      className={`p-2 rounded-lg transition-colors hover:bg-black/10 dark:hover:bg-white/10 ${className}`}
      style={style}
      title="Share"
    >
      {copied ? (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
        </svg>
      )}
    </button>
  );
};

export default ShareButton;
