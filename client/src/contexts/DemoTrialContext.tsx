import { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type DemoStage = 'pretrial' | 'trial-round1' | 'trial-round2' | 'trial-results';

const STAGE_SEQUENCE: DemoStage[] = ['pretrial', 'trial-round1', 'trial-round2', 'trial-results'];

interface DemoTrialContextValue {
  isDemo: boolean;
  demoStage: DemoStage;
  walkthroughStep: number;
  advanceWalkthrough: () => void;
}

const DemoTrialContext = createContext<DemoTrialContextValue>({
  isDemo: false,
  demoStage: 'pretrial',
  walkthroughStep: 0,
  advanceWalkthrough: () => {},
});

export function DemoTrialProvider({ children }: { children: React.ReactNode }) {
  const [demoStage, setDemoStage] = useState<DemoStage>('trial-round1');
  const [walkthroughStep, setWalkthroughStep] = useState(0);

  const advanceWalkthrough = useCallback(() => {
    setWalkthroughStep(s => s + 1);
  }, []);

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
    <DemoTrialContext.Provider value={{ isDemo: true, demoStage, walkthroughStep, advanceWalkthrough }}>
      {children}
    </DemoTrialContext.Provider>
  );
}

export const useDemoTrialContext = () => useContext(DemoTrialContext);
export default DemoTrialContext;
