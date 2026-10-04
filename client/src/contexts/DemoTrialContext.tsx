import { createContext, useContext, useState, useCallback } from 'react';
import { WALKTHROUGH_STEPS } from '../utils/demoWalkthrough';

interface DemoTrialContextValue {
  isDemo: boolean;
  walkthroughStep: number;
  /** id of the current walkthrough step, or null when the walkthrough is not showing a step */
  walkthroughStepId: string | null;
  skipWalkthrough: boolean;
  setSkipWalkthrough: (skip: boolean) => void;
  demoMaxRounds: number;
  setDemoMaxRounds: (rounds: number) => void;
  demoComplete: boolean;
  markDemoCompleted: () => void;
  resetDemoStageForNewRun: () => void;
  goToWalkthroughStep: (step: number) => void;
  resetWalkthrough: () => void;
}

const DemoTrialContext = createContext<DemoTrialContextValue>({
  isDemo: false,
  walkthroughStep: 0,
  walkthroughStepId: null,
  skipWalkthrough: false,
  setSkipWalkthrough: () => {},
  demoMaxRounds: 2,
  setDemoMaxRounds: () => {},
  demoComplete: false,
  markDemoCompleted: () => {},
  resetDemoStageForNewRun: () => {},
  goToWalkthroughStep: () => {},
  resetWalkthrough: () => {},
});

const STORAGE_KEY_SKIP = 'demo_skip_walkthrough';
const STORAGE_KEY_MAX_ROUNDS = 'demo_max_rounds';
const STORAGE_KEY_COMPLETED = 'demo_completed';

function readStorage(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); preferences then last for the session only.
  }
}

/**
 * The walkthrough step lives in memory only. Demo page state (lobbies, matches)
 * is not persisted, so restoring a saved step after a reload would point the
 * walkthrough at things that no longer exist. DemoWalkthrough re-syncs the step
 * to the page being viewed instead.
 */
export function DemoTrialProvider({ children }: { children: React.ReactNode }) {
  const [walkthroughStep, setWalkthroughStep] = useState(0);
  const [skipWalkthrough, setSkipWalkthroughState] = useState(() => readStorage(STORAGE_KEY_SKIP) === 'true');
  const [demoMaxRounds, setDemoMaxRoundsState] = useState(() => {
    const parsed = parseInt(readStorage(STORAGE_KEY_MAX_ROUNDS) ?? '', 10);
    return isNaN(parsed) ? 2 : Math.min(5, Math.max(1, parsed));
  });
  const [demoComplete, setDemoComplete] = useState(false);

  const setSkipWalkthrough = useCallback((skip: boolean) => {
    setSkipWalkthroughState(skip);
    writeStorage(STORAGE_KEY_SKIP, skip ? 'true' : 'false');
  }, []);

  const setDemoMaxRounds = useCallback((rounds: number) => {
    const clamped = Math.min(5, Math.max(1, rounds));
    setDemoMaxRoundsState(clamped);
    writeStorage(STORAGE_KEY_MAX_ROUNDS, clamped.toString());
  }, []);

  const markDemoCompleted = useCallback(() => {
    writeStorage(STORAGE_KEY_COMPLETED, 'true');
    setDemoComplete(true);
  }, []);

  // Clears the completion flag for a fresh run without touching the walkthrough
  // position or the user's walkthrough on/off choice.
  const resetDemoStageForNewRun = useCallback(() => {
    setDemoComplete(false);
    writeStorage(STORAGE_KEY_COMPLETED, null);
  }, []);

  const goToWalkthroughStep = useCallback((step: number) => {
    setWalkthroughStep(Math.max(0, Math.min(step, WALKTHROUGH_STEPS.length)));
  }, []);

  const resetWalkthrough = useCallback(() => {
    setWalkthroughStep(0);
    setSkipWalkthrough(false);
  }, [setSkipWalkthrough]);

  const walkthroughStepId = skipWalkthrough ? null : WALKTHROUGH_STEPS[walkthroughStep]?.id ?? null;

  return (
    <DemoTrialContext.Provider value={{
      isDemo: true, walkthroughStep, walkthroughStepId,
      skipWalkthrough, setSkipWalkthrough,
      demoMaxRounds, setDemoMaxRounds,
      demoComplete, markDemoCompleted, resetDemoStageForNewRun,
      goToWalkthroughStep, resetWalkthrough,
    }}>
      {children}
    </DemoTrialContext.Provider>
  );
}

export const useDemoTrialContext = () => useContext(DemoTrialContext);
export default DemoTrialContext;
