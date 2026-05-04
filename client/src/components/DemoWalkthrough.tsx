import { useEffect, useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import homeTheme from '../config/homeTheme';
import { useDemoTrialContext } from '../contexts/DemoTrialContext';

interface StepDef {
  target: string;
  title: string;
  desc: string;
  hint?: string;
  /** Only show the hint on mobile viewports (< MOBILE_BREAKPOINT) */
  hintMobileOnly?: boolean;
  /** Step advances when user clicks the highlighted element */
  clickAdvances?: boolean;
  /** Step advances when demo-advance-phase event fires */
  eventBased?: boolean;
  /** Show Next button but do NOT apply the page-blocking overlay - allows interaction while reading */
  allowInteraction?: boolean;
}

const STEPS: StepDef[] = [
  {
    target: 'demo-metrics',
    title: 'Trial metrics',
    desc: "Here's where you configure what gets scored in your trial. Each metric can be weighted by importance - Communication matters more than raw mechanics for most societies. Role-specific metrics like Space Creation (Tanks) or Healing Output (Supports) only appear when that role is being rated.",
    hint: "Desktop is strongly recommended for the full demo flow. The walkthrough will adapt as much as it can, but some interactions work better with a mouse.",
    hintMobileOnly: true,
  },
  {
    target: 'demo-discord',
    title: 'Discord integration',
    desc: "Connect voice channels here and the platform automatically creates lobby voice rooms, moves players between staging and match channels, and posts round announcements, all with one click. Since this is a pretend trial, we'll skip the Discord setup.",
    hint: "Discord integration is optional. Trials work fully without it.",
  },
  {
    target: 'demo-seeding',
    title: 'Initial seeding',
    desc: "Give each player a starting rating from 1-10 before the trial begins. This makes the first round of matches fairer, before the AI has had enough data to calibrate the skill level of each player in the lobby.",
    hint: "You can skip seeding and let everyone start equal, or carry over ratings from a previous trial.",
  },
  {
    target: 'demo-start',
    title: 'Start the trial',
    desc: "When you're ready, click Start Trials to open the organiser. This locks signups and begins the session.",
    clickAdvances: true,
  },
  {
    target: 'demo-adjust',
    title: 'Open team management',
    desc: "Players are in the pool but not yet assigned to teams. Click the Adjust button to open the team management panel.",
    clickAdvances: true,
  },
  {
    target: 'demo-auto-assign',
    title: 'Auto assign teams',
    desc: "Click Auto Assign to let the system balance players by role and seeding. It will distribute players fairly across both teams.",
    hint: "You can also drag players between slots manually to fine-tune the assignments.",
    clickAdvances: true,
    allowInteraction: true,
  },
  {
    target: 'demo-modal-save',
    title: 'Save your assignments',
    desc: "Happy with the teams? Click Save to apply the assignments and close the panel.",
    clickAdvances: true,
    allowInteraction: true,
  },
  {
    target: 'demo-start-match',
    title: 'Start the match',
    desc: "Click Start Match to begin the first game. The status changes to In Progress and the Win buttons become available on each team.",
    clickAdvances: true,
  },
  {
    target: 'demo-rate',
    title: 'Open the rating panel',
    desc: "While the match is live, click Rate on either team to open the live rating panel for that team's players.",
    hint: "Multiple committee members can each claim a team and rate simultaneously, splitting the workload.",
    clickAdvances: true,
  },
  {
    target: 'demo-rate-panel',
    title: 'Score your players',
    desc: "Use the sliders to score each player on your metrics. Try clicking 'Select character played' on a player row - once you pick a hero, role-specific metrics (like Space Creation for Tanks or Healing Output for Supports) appear automatically. Close the panel when you're done.",
    eventBased: true,
  },
  {
    target: 'demo-lobby',
    title: 'Select a winner',
    desc: "When the match finishes, click Win on the team that won. This completes the match and locks in each player's rating for the round.",
    eventBased: true,
  },
  {
    target: 'demo-unassigned',
    title: 'Attendance',
    desc: "If a player didn't show up, right-click their name in the player pool to mark them as not present. They'll be excluded from auto-assign and AI recommendations.",
    hint: "Try opening player actions now. On desktop you can right-click; on mobile use the three-dot actions button on the player card.",
    allowInteraction: true,
  },
  {
    target: 'demo-dialog',
    title: 'Confirm absence',
    desc: "A confirmation appears before marking someone absent. Confirm or cancel - the choice is yours. Players not present stay visible but are flagged and can be re-included at any time.",
    allowInteraction: true,
  },
  {
    target: 'demo-lobby',
    title: 'Player history',
    desc: "Click the blue info button on any player card in the lobby to open their full trial profile: every round's scores, the heroes they played, their running rating, and space for committee notes.",
    allowInteraction: true,
  },
  {
    target: 'demo-next-round',
    title: 'Next Round',
    desc: "Once all matches are complete, click Next Round. Each player's trial rating updates from this round's scores, and the system creates new, fairer matchups for the next round.",
    eventBased: true,
  },
  {
    target: 'demo-round-controls',
    title: 'Round 2',
    desc: "You're in Round 2. Player ratings have been updated from Round 1 - stronger performers are matched against each other. When this round is done, click Finish Trial to generate team recommendations.",
    eventBased: true,
  },
  {
    target: 'demo-final-teams',
    title: 'AI team recommendations',
    desc: "The AI has generated balanced team recommendations based on all round data. It reshuffled players across the original matchups to create the fairest possible competitive teams.",
  },
  {
    target: 'demo-final-teams',
    title: 'Adjust the lineup',
    desc: "Drag players between teams to fine-tune the lineup. Average ratings update in real time as you move players. Toggle the sub checkbox on a player card to mark them as a substitute.",
    allowInteraction: true,
  },
  {
    target: 'demo-save',
    title: 'Save your teams',
    desc: "When you're happy with the lineup, click Save Teams to officially set these as your university's competitive teams.",
    eventBased: true,
  },
];

const PADDING = 14;
const TOOLTIP_W = 380;
const TOOLTIP_H_EST = 260;
const MOBILE_BREAKPOINT = 768;
const MOBILE_TOOLTIP_MAX_H = 380;

function useSpotlightRect(target: string, step: number) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const rafRef = useRef<number>(0);

  const measure = useCallback(() => {
    const el = document.querySelector(`[data-demo="${target}"]`);
    if (!el) { setRect(null); return; }
    const isMobile = window.innerWidth < MOBILE_BREAKPOINT;
    (el as HTMLElement).style.scrollMarginTop = isMobile ? '88px' : '32px';
    (el as HTMLElement).style.scrollMarginBottom = isMobile ? '220px' : '32px';
    el.scrollIntoView({ behavior: 'smooth', block: isMobile ? 'center' : 'nearest' });
    setTimeout(() => setRect(el.getBoundingClientRect()), 350);
  }, [target]);

  useEffect(() => {
    setRect(null);
    const t = setTimeout(measure, 200);
    return () => clearTimeout(t);
  }, [target, step, measure]);

  useEffect(() => {
    const onResize = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(measure);
    };
    const onScroll = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const el = document.querySelector(`[data-demo="${target}"]`);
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

const DemoWalkthrough: React.FC = () => {
  const { walkthroughStep, advanceWalkthrough, resetWalkthrough, setSkipWalkthrough, markDemoCompleted, skipWalkthrough, demoComplete } = useDemoTrialContext();
  const isWalkthroughComplete = !skipWalkthrough && walkthroughStep >= STEPS.length;

  // Track completion via local state so the "Trial complete!" screen stays visible
  // even after resetWalkthrough() clears the persisted step back to 0.
  const [showComplete, setShowComplete] = useState(false);
  useEffect(() => {
    if ((isWalkthroughComplete || demoComplete) && !showComplete) {
      setShowComplete(true);
      if (isWalkthroughComplete) {
        markDemoCompleted();
        resetWalkthrough();
      }
    }
  }, [isWalkthroughComplete, demoComplete, showComplete, resetWalkthrough, markDemoCompleted]);

  // In free-play mode (skipWalkthrough), never show step overlays - only the completion screen.
  const step = (skipWalkthrough || walkthroughStep >= STEPS.length || showComplete) ? null : STEPS[walkthroughStep];
  const rect = useSpotlightRect(step?.target ?? '', walkthroughStep);

  // Click listener for clickAdvances steps - uses document-level delegation so
  // re-rendered/remounted buttons are still captured after modal state changes.
  useEffect(() => {
    if (!step?.clickAdvances) return;
    let fired = false;
    const handler = (e: MouseEvent) => {
      if (fired) return;
      const target = e.target as Element;
      if (target.closest(`[data-demo="${step.target}"]`)) {
        fired = true;
        advanceWalkthrough();
      }
    };
    // Use capture phase so stopPropagation() inside modals doesn't swallow the event.
    document.addEventListener('click', handler, { capture: true });
    return () => document.removeEventListener('click', handler, { capture: true });
  }, [walkthroughStep, step, advanceWalkthrough]);

  const tooltipStyle = (): React.CSSProperties => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw < MOBILE_BREAKPOINT;
    const margin = isMobile ? 12 : 16;
    const width = Math.min(TOOLTIP_W, vw - margin * 2);
    // Safe bottom: adds iOS home indicator clearance when viewport-fit=cover is active
    const safeBottom = 'calc(12px + env(safe-area-inset-bottom, 0px))' as unknown as number;
    // For click-advances steps, always pin to bottom-centre so the tooltip
    // can never sit on top of the element the user needs to click.
    if (!rect || step?.clickAdvances) {
      const preferTop = !!rect && isMobile && rect.top > vh * 0.45;
      return {
        position: 'fixed',
        bottom: preferTop ? undefined : isMobile ? safeBottom : 28,
        top: preferTop ? margin : undefined,
        left: '50%',
        transform: 'translateX(-50%)',
        width,
        maxHeight: isMobile ? Math.min(MOBILE_TOOLTIP_MAX_H, vh - margin * 2) : undefined,
        zIndex: 10001,
      };
    }
    if (isMobile) {
      const maxH = Math.min(MOBILE_TOOLTIP_MAX_H, vh - margin * 2);
      const isSmallTarget = rect.height < 80;
      const spaceBelow = vh - rect.bottom - margin;
      const spaceAbove = rect.top - margin;

      if (isSmallTarget) {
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

      const preferTop = rect.top > vh * 0.45;
      return {
        position: 'fixed',
        top: preferTop ? margin : undefined,
        bottom: preferTop ? undefined : safeBottom,
        left: '50%',
        transform: 'translateX(-50%)',
        width,
        maxHeight: maxH,
        zIndex: 10001,
      };
    }
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(margin, Math.min(vw - width - margin, left));
    // For large targets, pin to bottom to avoid blocking content
    if (rect.height > vh * 0.5) {
      return { position: 'fixed', bottom: margin, left, width, zIndex: 10001 };
    }
    const spaceBelow = vh - rect.bottom - margin;
    const top =
      spaceBelow >= TOOLTIP_H_EST + PADDING
        ? rect.bottom + PADDING
        : rect.top - TOOLTIP_H_EST - PADDING;
    return {
      position: 'fixed',
      top: Math.max(margin, top),
      left,
      width,
      zIndex: 10001,
    };
  };

  const renderSpotlight = () => {
    if (!rect) return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Skip spotlight only for elements that nearly fill the entire viewport
    if (rect.height > vh * 0.85) return null;
    const clampedLeft = Math.max(0, rect.left - PADDING);
    const clampedRight = Math.min(vw, rect.right + PADDING);
    const clampedTop = Math.max(0, rect.top - PADDING);
    const clampedBottom = Math.min(vh, rect.bottom + PADDING);
    const rx = clampedLeft;
    const ry = clampedTop;
    const rw = clampedRight - clampedLeft;
    const rh = clampedBottom - clampedTop;
    if (rw <= 0 || rh <= 0) return null;
    // For allowInteraction steps, skip the dark overlay entirely - only render the
    // highlight ring so pointer/drag events on the page are never blocked.
    if (step?.allowInteraction) {
      return (
        <svg
          style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 9999, pointerEvents: 'none' }}
          aria-hidden="true"
        >
          <rect x={rx} y={ry} width={rw} height={rh} rx="10" fill="none"
            stroke={homeTheme.accents.primary} strokeWidth="2.5" opacity="0.9" />
          <rect x={rx - 4} y={ry - 4} width={rw + 8} height={rh + 8} rx="13" fill="none"
            stroke={homeTheme.accents.primary} strokeWidth="1.5" opacity="0.4"
            style={{ animation: 'demo-wt-pulse 1.8s ease-in-out infinite' }} />
        </svg>
      );
    }
    return (
      <svg
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 9999, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <defs>
          <mask id="demo-wt-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <rect x={rx} y={ry} width={rw} height={rh} rx="10" fill="black" />
          </mask>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill="rgba(0,0,0,0.55)" mask="url(#demo-wt-mask)" />
        <rect x={rx} y={ry} width={rw} height={rh} rx="10" fill="none"
          stroke={homeTheme.accents.primary} strokeWidth="2.5" opacity="0.9" />
        <rect x={rx - 4} y={ry - 4} width={rw + 8} height={rh + 8} rx="13" fill="none"
          stroke={homeTheme.accents.primary} strokeWidth="1.5" opacity="0.4"
          style={{ animation: 'demo-wt-pulse 1.8s ease-in-out infinite' }} />
      </svg>
    );
  };

  if (showComplete) {
    return createPortal(
      <div
        style={{
          position: 'fixed', inset: 0, zIndex: 10002,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: 'rgba(0,0,0,0.72)',
        }}
      >
        <div style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}44`,
          borderRadius: 20,
          padding: '40px 44px',
          maxWidth: 480,
          textAlign: 'center',
          boxShadow: `0 12px 48px rgba(0,0,0,0.6), 0 0 0 1px ${homeTheme.accents.primary}22`,
        }}>
          <div style={{
            width: 72, height: 72, borderRadius: '50%', margin: '0 auto 24px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: `linear-gradient(135deg, ${homeTheme.accents.primary}33, ${homeTheme.accents.secondary}33)`,
            border: `2px solid ${homeTheme.accents.primary}66`,
          }}>
            <svg width="36" height="36" fill="none" stroke={homeTheme.accents.primary} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
            </svg>
          </div>
          <h2 style={{ color: homeTheme.text.primary, fontSize: 22, fontWeight: 700, marginBottom: 12 }}>
            Trial complete!
          </h2>
          <p style={{ color: homeTheme.text.secondary, fontSize: 15, lineHeight: 1.6, marginBottom: 8 }}>
            You've completed the walkthrough and know how the full trial system works.
          </p>
          <p style={{ color: homeTheme.text.muted, fontSize: 13, lineHeight: 1.6, marginBottom: 32 }}>
            Head back to the Trials tab to set up a real trial and open sign-ups for your players.
          </p>
          <a
            href="/committee"
            style={{
              display: 'inline-block',
              padding: '12px 32px',
              borderRadius: 12,
              fontWeight: 600,
              fontSize: 15,
              color: 'white',
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              textDecoration: 'none',
            }}
          >
            Go to my committee
          </a>
        </div>
      </div>,
      document.body,
    );
  }

  if (!step) return null;

  const isInteractive = step.clickAdvances || step.eventBased;
  const isInfoOnly = !step.clickAdvances && !step.eventBased && !step.allowInteraction;
  const stepNum = walkthroughStep + 1;
  const totalSteps = STEPS.length;

  return createPortal(
    <>
      <style>{`
        @keyframes demo-wt-pulse {
          0%, 100% { opacity: 0.4; }
          50% { opacity: 0.1; }
        }
      `}</style>

      {/* Dim backdrop when no rect found - skip for allowInteraction steps so drag/interaction is never blocked */}
      {!rect && !step.allowInteraction && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', zIndex: 9999, pointerEvents: 'none' }}
        />
      )}

      {/* Click-blocker for info-only steps: forces user to click Next before interacting with the page */}
      {isInfoOnly && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 10000, pointerEvents: 'all', cursor: 'default' }}
          aria-hidden="true"
        />
      )}

      {renderSpotlight()}

      {/* Tooltip */}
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
        {/* Header row */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-xs font-bold px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
            >
              {stepNum} / {totalSteps}
            </span>
            {isInteractive && (
              <span
                className="text-xs px-2 py-0.5 rounded-full"
                style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary }}
              >
                Interactive
              </span>
            )}
          </div>
        </div>

        {/* Title */}
        <h3 className="text-base font-bold mb-1.5" style={{ color: homeTheme.text.primary }}>
          {step.title}
        </h3>

        {/* Description */}
        <p className="text-sm leading-relaxed mb-2" style={{ color: homeTheme.text.secondary }}>
          {step.desc}
        </p>

        {/* Hint - optionally mobile-only */}
        {step.hint && (!step.hintMobileOnly || window.innerWidth < MOBILE_BREAKPOINT) && (
          <p
            className="text-xs leading-relaxed mb-3 px-3 py-2 rounded-lg"
            style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
          >
            {step.hint}
          </p>
        )}

        {/* Footer */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mt-4">
          {/* Progress dots */}
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className="rounded-full transition-all duration-300"
                style={{
                  width: i === walkthroughStep ? 18 : 6,
                  height: 6,
                  backgroundColor:
                    i === walkthroughStep
                      ? homeTheme.accents.primary
                      : i < walkthroughStep
                      ? `${homeTheme.accents.primary}66`
                      : `${homeTheme.accents.primary}22`,
                }}
              />
            ))}
          </div>

          <div className="flex items-center justify-end gap-4">
            {walkthroughStep === 0 && (
              <button
                onClick={() => setSkipWalkthrough(true)}
                className="text-xs underline underline-offset-2"
                style={{ color: homeTheme.text.muted }}
              >
                Skip walkthrough
              </button>
            )}
            {isInteractive ? (
              <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                {window.innerWidth < MOBILE_BREAKPOINT ? 'Tap the highlighted area' : 'Click the highlighted element'}
              </span>
            ) : (
              <button
                onClick={advanceWalkthrough}
                className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white transition-all"
                style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
              >
                {walkthroughStep === STEPS.length - 1 ? 'Done' : 'Next'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
};

export default DemoWalkthrough;
