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
    description: 'Define the roles that make up your committee: President, Treasurer, Game Reps, and more. Create as many as you need, then click Next when you\'re done.',
    hint: 'Each role can have its own permissions, controlling who can manage trials, teams, events, and more.',
  },
  {
    tab: 'members',
    target: 'members-add-btn',
    title: 'Add your committee',
    description: 'Ask your committee members to sign up to the platform first, then come back here to assign them their roles. Hit the button to add your first member.',
    hint: 'Share the committee invite link below with your committee. It takes them straight to a personalised sign-in page.',
  },
  {
    tab: 'members',
    target: 'members-add-btn',
    title: 'Pre-invite by Discord',
    description: "Don't want to wait for them to sign up? Use the Pre-invite by Discord tab to enter their Discord username. The bot will DM them and they'll be auto-assigned to their role the moment they log in.",
    hint: 'This is great for sending invites to your whole committee in one go before launch.',
  },
  {
    tab: 'page',
    target: 'page-content',
    title: 'Edit your public page',
    description: 'Customise what students see when they visit your society page. Add a hero image, list your teams, post achievements, and more.',
    optional: true,
    hint: "You can skip this and come back later. Your page will be visible once you're ready.",
  },
  {
    tab: 'teams',
    target: 'teams-create-btn',
    title: 'Add your teams',
    description: 'Create the teams students can sign up for trials to join. Each team is linked to a game, and when players sign up for trials, they sign up per team.',
    optional: true,
    hint: 'Add teams now so they\'re ready when you create your first trial.',
  },
  {
    tab: 'events',
    target: 'events-create-btn',
    title: 'Any events coming up?',
    description: 'Create events for your society here: socials, tournaments, watch parties, and more. You can also import events directly from your Discord server.',
    optional: true,
    hint: 'Events can be imported from Discord or created manually at any time.',
  },
  {
    tab: 'members',
    target: 'members-copy-member-link',
    title: 'Invite your members',
    description: 'Everything is set up. Now share this link with your students on Discord, in your group chat, or pin it in your server so everyone can join.',
    hint: 'Post it in your #welcome or #general channel and tag @everyone so no one misses it.',
  },
];

interface Props {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onComplete: () => void;
  onDismiss: () => void;
  uniSlug?: string | null;
  userId?: number | null;
}

const PADDING = 12;
const TOOLTIP_W = 360;
const TOOLTIP_H = 240;
const MOBILE_BREAKPOINT = 768;
const MOBILE_TOOLTIP_MAX_H = 360;

function useTargetRect(target: string, activeTab: string) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const rafRef = useRef<number>(0);

  const measure = useCallback(() => {
    const el = document.querySelector(`[data-walkthrough="${target}"]`);
    if (!el) { setRect(null); return; }
    const isMobile = window.innerWidth < MOBILE_BREAKPOINT;
    // Use 'start' for large sections so their top is visible and the tooltip
    // doesn't end up below the fold; 'nearest' for small buttons
    const isLarge = el.getBoundingClientRect().height > window.innerHeight * 0.5;
    (el as HTMLElement).style.scrollMarginTop = isMobile ? '88px' : '32px';
    (el as HTMLElement).style.scrollMarginBottom = isMobile ? '208px' : '32px';
    el.scrollIntoView({ behavior: 'smooth', block: isMobile ? 'center' : isLarge ? 'start' : 'nearest' });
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
    const onScroll = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const el = document.querySelector(`[data-walkthrough="${target}"]`);
        setRect(el ? el.getBoundingClientRect() : null);
      });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [measure, target]);

  return rect;
}

// Indices of steps that show invite links (0-based)
const COMMITTEE_STEP = 2;  // "Add your committee"
const MEMBER_INVITE_STEP = 7; // "Invite your members" — last step

const SetupWalkthrough = ({ activeTab, onTabChange, onComplete, onDismiss, uniSlug, userId }: Props) => {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  // Map from trigger button → modal/form data-walkthrough key
  const MODAL_MAP: Record<string, string> = {
    'members-add-btn': 'members-modal',
    'roles-create-btn': 'roles-modal',
    'teams-create-btn': 'teams-create-form',
    'events-create-btn': 'events-modal',
  };

  // Detect when any create modal/form is mounted and switch spotlight to it
  const [activeModal, setActiveModal] = useState<string | null>(null);
  useEffect(() => {
    const MODAL_KEYS = Object.values(MODAL_MAP);
    const check = () => {
      const found = MODAL_KEYS.find(k => !!document.querySelector(`[data-walkthrough="${k}"]`));
      setActiveModal(found ?? null);
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow modal when the current step's trigger has an open modal
  const spotlightTarget =
    MODAL_MAP[current.target] === activeModal ? activeModal! : current.target;
  const [copied, setCopied] = useState(false);
  const [memberCopied, setMemberCopied] = useState(false);

  const committeeInviteUrl = uniSlug && userId
    ? `${window.location.origin}/login?uni=${uniSlug}&type=committee&by=${userId}`
    : `${window.location.origin}/login`;

  const memberInviteUrl = uniSlug
    ? `${window.location.origin}/login?uni=${uniSlug}`
    : `${window.location.origin}/login`;

  const handleCopyLink = useCallback(async (url: string, setCopiedFn: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const el = document.createElement('textarea');
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedFn(true);
    setTimeout(() => setCopiedFn(false), 2000);
  }, []);

  const handleCopySignupLink = useCallback(() => handleCopyLink(committeeInviteUrl, setCopied), [handleCopyLink, committeeInviteUrl]);
  const handleCopyMemberLink = useCallback(() => handleCopyLink(memberInviteUrl, setMemberCopied), [handleCopyLink, memberInviteUrl]);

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
    const isMobile = vw < MOBILE_BREAKPOINT;
    const margin = isMobile ? 12 : 16;
    const width = Math.min(TOOLTIP_W, vw - margin * 2);
    // Safe bottom margin: adds env(safe-area-inset-bottom) for iOS home indicator
    const safeBottom = 'calc(12px + env(safe-area-inset-bottom, 0px))' as unknown as number;

    if (!rect) {
      return {
        position: 'fixed',
        // Pin to top on mobile so the tooltip is never clipped below the viewport
        // (e.g. while the target element is still loading / scrolling into view)
        top: isMobile ? margin : undefined,
        bottom: isMobile ? undefined : margin,
        left: '50%',
        transform: 'translateX(-50%)',
        width,
        maxHeight: isMobile ? Math.min(MOBILE_TOOLTIP_MAX_H, vh - margin * 2) : undefined,
        zIndex: 10001,
      };
    }

    if (isMobile) {
      const maxH = Math.min(MOBILE_TOOLTIP_MAX_H, vh - margin * 2);
      const isSmallTarget = rect.height < 80; // button vs. large content section
      const spaceBelow = vh - rect.bottom - margin;
      const spaceAbove = rect.top - margin;

      if (isSmallTarget) {
        // For buttons: position below if space allows, otherwise above.
        // Never use top:margin which would extend down over the button.
        if (spaceBelow >= 160 || spaceBelow >= spaceAbove) {
          return {
            position: 'fixed',
            top: Math.min(rect.bottom + margin, vh - 160 - margin),
            left: '50%',
            transform: 'translateX(-50%)',
            width,
            maxHeight: maxH,
            zIndex: 10001,
          };
        }
        return {
          position: 'fixed',
          bottom: (vh - rect.top + margin) as unknown as number,
          left: '50%',
          transform: 'translateX(-50%)',
          width,
          maxHeight: maxH,
          zIndex: 10001,
        };
      }

      // Large content section: put tooltip at bottom when target fills most of screen
      const preferTop = rect.top > vh * 0.45;
      return {
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        width,
        maxHeight: maxH,
        top: preferTop ? margin : undefined,
        bottom: preferTop ? undefined : safeBottom,
        zIndex: 10001,
      };
    }

    // Horizontal centre on the target, clamped to viewport
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(margin, Math.min(vw - width - margin, left));

    // For large targets (taller than half the viewport), anchor tooltip to the
    // bottom of the screen so it doesn't cover the content the user must interact with
    if (rect.height > vh * 0.5) {
      return {
        position: 'fixed',
        bottom: margin,
        left,
        width,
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
      width,
      zIndex: 10001,
    };
  };

  // SVG spotlight overlay - skipped for large targets that fill the viewport
  // (spotlighting them would black out the entire screen, defeating the purpose)
  const renderOverlay = () => {
    if (!rect) return null;

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Skip spotlight for elements that dominate the viewport
    if (rect.height > vh * 0.5) return null;

    // Clamp cutout to visible viewport to avoid over-dimming
    const clampedLeft = Math.max(0, rect.left - PADDING);
    const clampedRight = Math.min(vw, rect.right + PADDING);
    const clampedTop = Math.max(0, rect.top - PADDING);
    const clampedBottom = Math.min(vh, rect.bottom + PADDING);
    const rx = clampedLeft;
    const ry = clampedTop;
    const rw = clampedRight - clampedLeft;
    const rh = clampedBottom - clampedTop;

    if (rw <= 0 || rh <= 0) return null;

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
          overflowY: 'auto',
        }}
      >
        {/* Step counter + optional badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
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
          <div className="flex items-center gap-2 ml-auto">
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

        {/* Invite link boxes */}
        {(step === COMMITTEE_STEP || step === MEMBER_INVITE_STEP) && (() => {
          const isCommittee = step === COMMITTEE_STEP;
          const url = isCommittee ? committeeInviteUrl : memberInviteUrl;
          const isCopied = isCommittee ? copied : memberCopied;
          const onCopy = isCommittee ? handleCopySignupLink : handleCopyMemberLink;
          return (
            <div className="mb-4 rounded-lg overflow-hidden" style={{ border: `1px solid ${homeTheme.accents.primary}33` }}>
              <div className="flex items-center gap-2 px-3 py-2" style={{ backgroundColor: `${homeTheme.accents.primary}0d` }}>
                <span className="flex-1 text-xs truncate font-mono" style={{ color: homeTheme.text.secondary }}>
                  {url}
                </span>
                <button
                  onClick={onCopy}
                  className="flex-shrink-0 flex items-center gap-1 text-xs px-2.5 py-1 rounded-md transition-all font-medium"
                  style={{
                    color: isCopied ? homeTheme.accents.secondary : homeTheme.accents.primary,
                    backgroundColor: isCopied ? `${homeTheme.accents.secondary}22` : `${homeTheme.accents.primary}22`,
                  }}
                  aria-label="Copy link"
                >
                  {isCopied ? (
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
          );
        })()}

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mt-4">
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

          <div className="flex justify-end">
            <button
              onClick={advance}
              className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white transition-all"
              style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
            >
              {step < STEPS.length - 1 ? 'Next' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
};

export default SetupWalkthrough;
