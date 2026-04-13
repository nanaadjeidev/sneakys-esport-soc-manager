import { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type DemoStage = 'pretrial' | 'trial-round1' | 'trial-round2' | 'trial-results';

const STAGE_SEQUENCE: DemoStage[] = ['pretrial', 'trial-round1', 'trial-round2', 'trial-results'];

interface DemoTrialContextValue {
  isDemo: boolean;
  demoStage: DemoStage;
  walkthroughStep: number;
  skipWalkthrough: boolean;
  setSkipWalkthrough: (skip: boolean) => void;
  demoMaxRounds: number;
  setDemoMaxRounds: (rounds: number) => void;
  demoComplete: boolean;
  markDemoCompleted: () => void;
  resetDemoStageForNewRun: () => void;
  advanceWalkthrough: () => void;
  resetWalkthrough: () => void;
}

const DemoTrialContext = createContext<DemoTrialContextValue>({
  isDemo: false,
  demoStage: 'pretrial',
  walkthroughStep: 0,
  skipWalkthrough: false,
  setSkipWalkthrough: () => {},
  demoMaxRounds: 2,
  setDemoMaxRounds: () => {},
  demoComplete: false,
  markDemoCompleted: () => {},
  resetDemoStageForNewRun: () => {},
  advanceWalkthrough: () => {},
  resetWalkthrough: () => {},
});

const STORAGE_KEY_STEP = 'demo_walkthrough_step';
const STORAGE_KEY_STAGE = 'demo_stage';
const STORAGE_KEY_SKIP = 'demo_skip_walkthrough';
const STORAGE_KEY_MAX_ROUNDS = 'demo_max_rounds';

export function DemoTrialProvider({ children }: { children: React.ReactNode }) {
  const [demoStage, setDemoStage] = useState<DemoStage>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_STAGE);
    return (saved as DemoStage) || 'trial-round1';
  });
  const [walkthroughStep, setWalkthroughStep] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_STEP);
    const parsed = saved !== null ? parseInt(saved, 10) : 0;
    return isNaN(parsed) ? 0 : parsed;
  });
  const [skipWalkthrough, setSkipWalkthroughState] = useState(() =>
    localStorage.getItem(STORAGE_KEY_SKIP) === 'true'
  );
  const [demoMaxRounds, setDemoMaxRoundsState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_MAX_ROUNDS);
    const parsed = saved !== null ? parseInt(saved, 10) : 2;
    return isNaN(parsed) ? 2 : Math.min(5, Math.max(1, parsed));
  });

  const setSkipWalkthrough = useCallback((skip: boolean) => {
    setSkipWalkthroughState(skip);
    localStorage.setItem(STORAGE_KEY_SKIP, skip ? 'true' : 'false');
  }, []);

  const setDemoMaxRounds = useCallback((rounds: number) => {
    const clamped = Math.min(5, Math.max(1, rounds));
    setDemoMaxRoundsState(clamped);
    localStorage.setItem(STORAGE_KEY_MAX_ROUNDS, clamped.toString());
  }, []);

  const [demoComplete, setDemoComplete] = useState(false);

  const markDemoCompleted = useCallback(() => {
    localStorage.setItem('demo_completed', 'true');
    setDemoComplete(true);
  }, []);

  // Resets only the stage + completion flag for a fresh run without touching
  // walkthroughStep (which the click handler advances independently via capture phase)
  // or skipWalkthrough (user's explicit choice).
  const resetDemoStageForNewRun = useCallback(() => {
    setDemoStage('trial-round1');
    setDemoComplete(false);
    localStorage.setItem(STORAGE_KEY_STAGE, 'trial-round1');
    localStorage.removeItem('demo_completed');
  }, []);

  const advanceWalkthrough = useCallback(() => {
    setWalkthroughStep(s => s + 1);
  }, []);

  const resetWalkthrough = useCallback(() => {
    setWalkthroughStep(0);
    setDemoStage('pretrial');
    setSkipWalkthroughState(false);
    localStorage.removeItem(STORAGE_KEY_STEP);
    localStorage.removeItem(STORAGE_KEY_STAGE);
    localStorage.removeItem(STORAGE_KEY_SKIP);
  }, []);

  // Persist walkthrough state so page refreshes don't reset progress
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_STEP, walkthroughStep.toString());
  }, [walkthroughStep]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_STAGE, demoStage);
  }, [demoStage]);

  // Advance demoStage when demo-advance-phase fires
  const advanceStage = useCallback(() => {
    setDemoStage(prev => {
      const idx = STAGE_SEQUENCE.indexOf(prev);
      return STAGE_SEQUENCE[Math.min(idx + 1, STAGE_SEQUENCE.length - 1)];
    });
  }, []);

  useEffect(() => {
    window.addEventListener('demo-advance-phase', advanceStage);
    return () => window.removeEventListener('demo-advance-phase', advanceStage);
  }, [advanceStage]);

  // Also advance walkthrough when demo-advance-phase fires (for event-based interactive steps)
  useEffect(() => {
    window.addEventListener('demo-advance-phase', advanceWalkthrough);
    return () => window.removeEventListener('demo-advance-phase', advanceWalkthrough);
  }, [advanceWalkthrough]);

  // Advance walkthrough only (not demo stage) for match-level events like win selection
  useEffect(() => {
    window.addEventListener('demo-advance-walkthrough', advanceWalkthrough);
    return () => window.removeEventListener('demo-advance-walkthrough', advanceWalkthrough);
  }, [advanceWalkthrough]);

  return (
    <DemoTrialContext.Provider value={{
      isDemo: true, demoStage, walkthroughStep,
      skipWalkthrough, setSkipWalkthrough,
      demoMaxRounds, setDemoMaxRounds,
      demoComplete, markDemoCompleted, resetDemoStageForNewRun,
      advanceWalkthrough, resetWalkthrough,
    }}>
      {children}
    </DemoTrialContext.Provider>
  );
}

export const useDemoTrialContext = () => useContext(DemoTrialContext);
export default DemoTrialContext;
