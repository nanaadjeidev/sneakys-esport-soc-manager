import { useEffect, useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import homeTheme from '../config/homeTheme';
import { useDemoTrialContext } from '../contexts/DemoTrialContext';
import {
  WALKTHROUGH_STEPS as STEPS,
  DEMO_ACTION_EVENT,
  type DemoAction,
  actionForClick,
  canSkipStep,
  resolveStepAfterAction,
  resolveStepForPage,
  stepIndexById,
} from '../utils/demoWalkthrough';

const PADDING = 14;
const TOOLTIP_W = 380;
const TOOLTIP_H_EST = 260;
const MOBILE_BREAKPOINT = 768;
const MOBILE_TOOLTIP_MAX_H = 380;
/** How long a step's target may be missing before recovering or offering help */
const MISSING_TARGET_MS = 1500;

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
  const { walkthroughStep, goToWalkthroughStep, resetWalkthrough, setSkipWalkthrough, markDemoCompleted, skipWalkthrough, demoComplete } = useDemoTrialContext();
  const location = useLocation();
  const page = location.pathname.endsWith('/organise') ? 'organise' : 'pretrial';
  const stepRef = useRef(walkthroughStep);
  stepRef.current = walkthroughStep;
  const [targetMissing, setTargetMissing] = useState(false);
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

  const handleAction = useCallback((action: DemoAction) => {
    const next = resolveStepAfterAction(STEPS, stepRef.current, action);
    if (next !== stepRef.current) goToWalkthroughStep(next);
  }, [goToWalkthroughStep]);

  // Actions reported by the trial pages (winner selected, next round, and so on)
  useEffect(() => {
    if (skipWalkthrough) return;
    const onAction = (e: Event) => handleAction((e as CustomEvent<DemoAction>).detail);
    window.addEventListener(DEMO_ACTION_EVENT, onAction);
    return () => window.removeEventListener(DEMO_ACTION_EVENT, onAction);
  }, [skipWalkthrough, handleAction]);

  // Clicks on any step's target count, not just the current step's, so the
  // walkthrough follows users who jump ahead. Capture phase so modals that stop
  // propagation cannot swallow the click.
  useEffect(() => {
    if (skipWalkthrough) return;
    const onClick = (e: MouseEvent) => {
      const action = actionForClick(STEPS, e.target as Element);
      if (action) handleAction(action);
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, [skipWalkthrough, handleAction]);

  // Keep the walkthrough on the page being viewed (reloads, back navigation, or
  // turning the walkthrough back on). Only reacts to those changes: the Start click moves the step to the organiser
  // a moment before the route changes, which must not bounce it back.
  useEffect(() => {
    if (skipWalkthrough) return;
    const synced = resolveStepForPage(STEPS, stepRef.current, page);
    if (synced !== stepRef.current) goToWalkthroughStep(synced);
  }, [page, skipWalkthrough, goToWalkthroughStep]);

  // When the highlighted element is missing (a modal closed without saving, a
  // panel collapsed), return to the step that reopens it, or offer help.
  useEffect(() => {
    setTargetMissing(false);
    if (!step) return;
    const timer = setTimeout(() => {
      if (document.querySelector(`[data-demo="${step.target}"]`)) return;
      const recoverIndex = step.recoverTo ? stepIndexById(STEPS, step.recoverTo) : -1;
      if (recoverIndex !== -1) goToWalkthroughStep(recoverIndex);
      else setTargetMissing(true);
    }, MISSING_TARGET_MS);
    return () => clearTimeout(timer);
  }, [step, goToWalkthroughStep]);

  const skipStep = () => goToWalkthroughStep(walkthroughStep + 1);
  const exitWalkthrough = () => setSkipWalkthrough(true);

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
    if (!rect || step?.clickTarget) {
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

  const isInteractive = Boolean(step.completesOn);
  const isInfoOnly = !step.completesOn && !step.allowInteraction;
  const skippable = canSkipStep(STEPS, walkthroughStep);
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

        {targetMissing && (
          <p role="status" className="text-xs leading-relaxed mb-3 px-3 py-2 rounded-lg" style={{ color: '#f59e0b', backgroundColor: '#f59e0b14' }}>
            Can't see this on screen right now? You may have moved ahead or closed something. Skip this step, or exit the walkthrough to explore freely.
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

          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={exitWalkthrough}
              className="text-xs underline underline-offset-2 min-h-[44px] sm:min-h-0"
              style={{ color: homeTheme.text.muted }}
            >
              Exit walkthrough
            </button>
            {isInteractive && skippable && (
              <button
                type="button"
                onClick={skipStep}
                className="text-xs underline underline-offset-2 min-h-[44px] sm:min-h-0"
                style={{ color: homeTheme.text.muted }}
              >
                Skip step
              </button>
            )}
            {isInteractive ? (
              <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                {window.innerWidth < MOBILE_BREAKPOINT ? 'Tap the highlighted area' : 'Click the highlighted element'}
              </span>
            ) : (
              <button
                type="button"
                onClick={skipStep}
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
