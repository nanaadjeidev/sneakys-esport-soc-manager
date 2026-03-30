import { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type DemoStage = 'pretrial' | 'trial-round1' | 'trial-round2' | 'trial-results';

const STAGE_SEQUENCE: DemoStage[] = ['pretrial', 'trial-round1', 'trial-round2', 'trial-results'];

interface DemoTrialContextValue {
  isDemo: boolean;
  demoStage: DemoStage;
  walkthroughStep: number;
  advanceWalkthrough: () => void;
  resetWalkthrough: () => void;
}

const DemoTrialContext = createContext<DemoTrialContextValue>({
  isDemo: false,
  demoStage: 'pretrial',
  walkthroughStep: 0,
  advanceWalkthrough: () => {},
  resetWalkthrough: () => {},
});

const STORAGE_KEY_STEP = 'demo_walkthrough_step';
const STORAGE_KEY_STAGE = 'demo_stage';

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

  const advanceWalkthrough = useCallback(() => {
    setWalkthroughStep(s => s + 1);
  }, []);

  const resetWalkthrough = useCallback(() => {
    setWalkthroughStep(0);
    setDemoStage('pretrial');
    localStorage.removeItem(STORAGE_KEY_STEP);
    localStorage.removeItem(STORAGE_KEY_STAGE);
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
    <DemoTrialContext.Provider value={{ isDemo: true, demoStage, walkthroughStep, advanceWalkthrough, resetWalkthrough }}>
      {children}
    </DemoTrialContext.Provider>
  );
}

export const useDemoTrialContext = () => useContext(DemoTrialContext);
export default DemoTrialContext;
