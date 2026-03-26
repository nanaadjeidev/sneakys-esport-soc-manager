import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import homeTheme from '../../config/homeTheme';

interface Step {
  tab: string;
  target: string;
  title: string;
  description: string;
  hint?: string;
  optional?: boolean;
}

const STEPS: Step[] = [
  {
    tab: 'settings',
    target: 'settings-content',
    title: 'Set up your university',
    description: 'Start here. Connect your Discord server and add contact information so students can find and reach your society.',
    hint: 'Fill in at least one contact method and connect your Discord server.',
  },
  {
    tab: 'roles',
    target: 'roles-create-btn',
    title: 'Add your committee positions',
    description: 'Define the roles that make up your committee — President, Treasurer, Game Reps, and more. You can set permissions for each one.',
    hint: 'Set up your roles before adding members so you can assign them straight away.',
  },
  {
    tab: 'members',
    target: 'members-add-btn',
    title: 'Add your committee',
    description: 'Ask your committee members to sign up to the platform first, then come back here to assign them their roles. Hit the button to add your first member.',
    hint: 'Share your sign-up page link with your committee before adding them here.',
  },
  {
    tab: 'page',
    target: 'page-content',
    title: 'Edit your public page',
    description: 'Customise what students see when they visit your society page. Add a hero image, list your teams, post achievements, and more.',
    optional: true,
    hint: "You can skip this and come back later — your page will be visible once you're ready.",
  },
  {
    tab: 'teams',
    target: 'teams-create-btn',
    title: 'Add your teams',
    description: 'Set up your esports teams here. Each team can have its own roster, trial sign-ups, and match records.',
    optional: true,
    hint: 'Come back to this whenever your team structure is ready.',
  },
  {
    tab: 'events',
    target: 'events-create-btn',
    title: 'Any events coming up?',
    description: 'Create events for your society here — socials, tournaments, watch parties, and more. You can also import events directly from your Discord server.',
    optional: true,
    hint: 'Events can be imported from Discord or created manually at any time.',
  },
];

interface Props {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onComplete: () => void;
  onDismiss: () => void;
}

const PADDING = 12;
const TOOLTIP_W = 360;
const TOOLTIP_H = 240;

function useTargetRect(target: string, activeTab: string) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const rafRef = useRef<number>(0);

  const measure = useCallback(() => {
    const el = document.querySelector(`[data-walkthrough="${target}"]`);
    if (!el) { setRect(null); return; }
    // Use 'start' for large sections so their top is visible and the tooltip
    // doesn't end up below the fold; 'nearest' for small buttons
    const isLarge = el.getBoundingClientRect().height > window.innerHeight * 0.5;
    el.scrollIntoView({ behavior: 'smooth', block: isLarge ? 'start' : 'nearest' });
    // Wait for scroll to settle before measuring
    setTimeout(() => {
      const r = el.getBoundingClientRect();
      setRect(r);
    }, 400);
  }, [target]);

  useEffect(() => {
    // Delay to let tab content render
    const t = setTimeout(measure, 300);
    return () => clearTimeout(t);
  }, [target, activeTab, measure]);

  // Re-measure on window resize
  useEffect(() => {
    const onResize = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [measure]);

  return rect;
}

// Index of the "Add your committee" step (used to show sign-up link + modal follow)
const COMMITTEE_STEP = 2;

const SetupWalkthrough = ({ activeTab, onTabChange, onComplete, onDismiss }: Props) => {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  // Detect when AddMemberModal is open so the spotlight can follow it
  const [modalInDom, setModalInDom] = useState(false);
  useEffect(() => {
    const check = () =>
      setModalInDom(!!document.querySelector('[data-walkthrough="members-modal"]'));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  // On the members step, spotlight the modal when it's open
  const spotlightTarget =
    current.target === 'members-add-btn' && modalInDom ? 'members-modal' : current.target;
  const [copied, setCopied] = useState(false);

  const signupUrl = 'https://www.esportsunihub.com';

  const handleCopySignupLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(signupUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers without clipboard API
      const el = document.createElement('textarea');
      el.value = signupUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [signupUrl]);

  const rect = useTargetRect(spotlightTarget, activeTab);

  // Navigate to the correct tab whenever the step changes
  useEffect(() => {
    if (activeTab !== current.tab) {
      onTabChange(current.tab);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const advance = () => {
    if (step < STEPS.length - 1) {
      setStep(s => s + 1);
    } else {
      onComplete();
    }
  };

  // Tooltip positioning
  const tooltipStyle = (): React.CSSProperties => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 16;

    if (!rect) {
      return {
        position: 'fixed',
        bottom: margin,
        left: '50%',
        transform: 'translateX(-50%)',
        width: TOOLTIP_W,
        zIndex: 10001,
      };
    }

    // Horizontal centre on the target, clamped to viewport
    let left = rect.left + rect.width / 2 - TOOLTIP_W / 2;
    left = Math.max(margin, Math.min(vw - TOOLTIP_W - margin, left));

    // For large targets (taller than half the viewport), anchor tooltip to the
    // bottom of the screen so it doesn't cover the content the user must interact with
    if (rect.height > vh * 0.5) {
      return {
        position: 'fixed',
        bottom: margin,
        left,
        width: TOOLTIP_W,
        zIndex: 10001,
      };
    }

    // Prefer below; fall back to above if not enough space
    const spaceBelow = vh - rect.bottom - margin;
    const top =
      spaceBelow >= TOOLTIP_H + PADDING
        ? rect.bottom + PADDING
        : rect.top - TOOLTIP_H - PADDING;

    return {
      position: 'fixed',
      top: Math.max(margin, top),
      left,
      width: TOOLTIP_W,
      zIndex: 10001,
    };
  };

  // SVG spotlight overlay — skipped for large targets that fill the viewport
  // (spotlighting them would black out the entire screen, defeating the purpose)
  const renderOverlay = () => {
    if (!rect) return null;

    const vh = window.innerHeight;

    // Skip spotlight for elements that dominate the viewport
    if (rect.height > vh * 0.5) return null;

    // Clamp cutout to visible viewport to avoid over-dimming
    const clampedTop = Math.max(0, rect.top - PADDING);
    const clampedBottom = Math.min(vh, rect.bottom + PADDING);
    const rx = rect.left - PADDING;
    const ry = clampedTop;
    const rw = rect.width + PADDING * 2;
    const rh = clampedBottom - clampedTop;

    if (rh <= 0) return null;

    return (
      <svg
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 9999, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <defs>
          <mask id="wt-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <rect x={rx} y={ry} width={rw} height={rh} rx="10" fill="black" />
          </mask>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill="rgba(0,0,0,0.68)" mask="url(#wt-mask)" />
        {/* Highlight ring */}
        <rect
          x={rx} y={ry} width={rw} height={rh} rx="10"
          fill="none"
          stroke={homeTheme.accents.primary}
          strokeWidth="2.5"
          opacity="0.9"
        />
        {/* Animated pulse ring */}
        <rect
          x={rx - 4} y={ry - 4} width={rw + 8} height={rh + 8} rx="13"
          fill="none"
          stroke={homeTheme.accents.primary}
          strokeWidth="1.5"
          opacity="0.4"
          style={{ animation: 'wt-pulse 1.8s ease-in-out infinite' }}
        />
      </svg>
    );
  };

  return createPortal(
    <>
      <style>{`
        @keyframes wt-pulse {
          0%, 100% { opacity: 0.4; transform-box: fill-box; transform: scale(1); }
          50% { opacity: 0.15; transform: scale(1.02); }
        }
      `}</style>

      {/* Backdrop (blocks pointer events when no spotlight rect yet) */}
      {!rect && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.68)', zIndex: 9999, pointerEvents: 'all' }}
          onClick={e => e.stopPropagation()}
        />
      )}

      {/* SVG spotlight */}
      {renderOverlay()}

      {/* Tooltip card */}
      <div
        style={{
          ...tooltipStyle(),
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}44`,
          borderRadius: 16,
          boxShadow: `0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px ${homeTheme.accents.primary}22`,
          padding: '20px 22px',
          pointerEvents: 'all',
        }}
      >
        {/* Step counter + optional badge */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span
              className="text-xs font-bold px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
            >
              Step {step + 1} of {STEPS.length}
            </span>
            {current.optional && (
              <span
                className="text-xs px-2 py-0.5 rounded-full"
                style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary }}
              >
                Optional
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onDismiss}
              className="text-xs px-2.5 py-1 rounded-lg transition-colors"
              style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
            >
              Skip tutorial
            </button>
            <button
              onClick={onDismiss}
              className="p-1 rounded-lg transition-colors"
              style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
              aria-label="Exit setup guide"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Title */}
        <h3 className="text-base font-bold mb-1.5" style={{ color: homeTheme.text.primary }}>
          {current.title}
        </h3>

        {/* Description */}
        <p className="text-sm leading-relaxed mb-2" style={{ color: homeTheme.text.secondary }}>
          {current.description}
        </p>

        {/* Hint */}
        {current.hint && (
          <p className="text-xs leading-relaxed mb-3 px-3 py-2 rounded-lg"
            style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}>
            {current.hint}
          </p>
        )}

        {/* Committee step: sign-up link */}
        {step === COMMITTEE_STEP && (
          <div className="mb-4 rounded-lg overflow-hidden" style={{ border: `1px solid ${homeTheme.accents.primary}33` }}>
            <div className="flex items-center gap-2 px-3 py-2" style={{ backgroundColor: `${homeTheme.accents.primary}0d` }}>
              <span className="flex-1 text-xs truncate font-mono" style={{ color: homeTheme.text.secondary }}>
                {signupUrl}
              </span>
              <button
                onClick={handleCopySignupLink}
                className="flex-shrink-0 flex items-center gap-1 text-xs px-2.5 py-1 rounded-md transition-all font-medium"
                style={{
                  color: copied ? homeTheme.accents.secondary : homeTheme.accents.primary,
                  backgroundColor: copied ? `${homeTheme.accents.secondary}22` : `${homeTheme.accents.primary}22`,
                }}
                aria-label="Copy sign-up link"
              >
                {copied ? (
                  <>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                    Copied
                  </>
                ) : (
                  <>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between mt-4">
          {/* Progress dots */}
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className="rounded-full transition-all duration-300"
                style={{
                  width: i === step ? 18 : 6,
                  height: 6,
                  backgroundColor: i === step
                    ? homeTheme.accents.primary
                    : i < step
                    ? `${homeTheme.accents.primary}66`
                    : `${homeTheme.accents.primary}22`,
                }}
              />
            ))}
          </div>

          <button
            onClick={advance}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white transition-all"
            style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
          >
            {step < STEPS.length - 1 ? 'Next' : 'Done'}
          </button>
        </div>
      </div>
    </>,
    document.body
  );
};

export default SetupWalkthrough;
