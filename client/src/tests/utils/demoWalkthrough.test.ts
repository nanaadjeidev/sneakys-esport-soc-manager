import { describe, it, expect, vi } from 'vitest';
import {
  WALKTHROUGH_STEPS as STEPS,
  DEMO_ACTION_EVENT,
  actionForClick,
  canSkipStep,
  emitDemoAction,
  resolveStepAfterAction,
  resolveStepForPage,
  stepIndexById,
  type WalkthroughStep,
} from '../../utils/demoWalkthrough';

const idx = (id: string) => stepIndexById(STEPS, id);

describe('walkthrough step definitions', () => {
  it('has unique ids', () => {
    expect(new Set(STEPS.map(s => s.id)).size).toBe(STEPS.length);
  });

  it('only recovers to steps that exist', () => {
    for (const step of STEPS.filter(s => s.recoverTo)) {
      expect(idx(step.recoverTo!)).toBeGreaterThanOrEqual(0);
    }
  });

  it('only marks steps with an action as click targets', () => {
    for (const step of STEPS.filter(s => s.clickTarget)) {
      expect(step.completesOn).toBeDefined();
    }
  });
});

describe('stepIndexById', () => {
  it('returns -1 for unknown ids', () => {
    expect(stepIndexById(STEPS, 'nope')).toBe(-1);
  });
});

describe('resolveStepAfterAction', () => {
  it('advances past the current step when its action happens', () => {
    expect(resolveStepAfterAction(STEPS, idx('adjust'), 'adjust-opened')).toBe(idx('adjust') + 1);
  });

  it('jumps ahead when a later step is done out of order', () => {
    expect(resolveStepAfterAction(STEPS, idx('adjust'), 'match-started')).toBe(idx('start-match') + 1);
    expect(resolveStepAfterAction(STEPS, idx('winner'), 'trial-finished')).toBe(idx('round-controls') + 1);
  });

  it('ignores actions that only belong to steps already passed', () => {
    expect(resolveStepAfterAction(STEPS, idx('next-round'), 'adjust-opened')).toBe(idx('next-round'));
  });

  it('stays on later-round steps when Next Round is pressed again', () => {
    expect(resolveStepAfterAction(STEPS, idx('round-controls'), 'next-round')).toBe(idx('round-controls'));
  });

  it('completes the walkthrough when the final action happens', () => {
    expect(resolveStepAfterAction(STEPS, idx('save'), 'teams-saved')).toBe(STEPS.length);
  });

  it('treats a negative position as the start', () => {
    expect(resolveStepAfterAction(STEPS, -3, 'trial-started')).toBe(idx('start') + 1);
  });
});

describe('actionForClick', () => {
  const host = (target: string) => {
    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-demo', target);
    const inner = document.createElement('span');
    wrapper.appendChild(inner);
    return inner;
  };

  it('maps clicks inside a click target to its action', () => {
    expect(actionForClick(STEPS, host('demo-start-match'))).toBe('match-started');
    expect(actionForClick(STEPS, host('demo-save'))).toBe('teams-saved');
  });

  it('ignores elements that are not click targets', () => {
    expect(actionForClick(STEPS, host('demo-lobby'))).toBeNull();
    expect(actionForClick(STEPS, document.createElement('button'))).toBeNull();
  });

  it('ignores click targets without an action', () => {
    const steps: WalkthroughStep[] = [{ id: 'x', page: 'organise', target: 'demo-x', title: '', desc: '', clickTarget: true }];
    expect(actionForClick(steps, host('demo-x'))).toBeNull();
  });
});

describe('resolveStepForPage', () => {
  it('keeps the step when it belongs to the current page', () => {
    expect(resolveStepForPage(STEPS, idx('winner'), 'organise')).toBe(idx('winner'));
  });

  it('moves to the first organiser step after a reload on the organiser', () => {
    expect(resolveStepForPage(STEPS, 0, 'organise')).toBe(idx('adjust'));
  });

  it('restarts the pre-trial steps when navigating back', () => {
    expect(resolveStepForPage(STEPS, idx('winner'), 'pretrial')).toBe(0);
  });

  it('moves onto the page once the walkthrough has finished', () => {
    expect(resolveStepForPage(STEPS, STEPS.length, 'organise')).toBe(idx('adjust'));
  });

  it('leaves the step alone when the page has no steps', () => {
    const steps = STEPS.filter(s => s.page === 'pretrial');
    expect(resolveStepForPage(steps, 1, 'organise')).toBe(1);
  });
});

describe('canSkipStep', () => {
  it('allows skipping within a page', () => {
    expect(canSkipStep(STEPS, idx('adjust'))).toBe(true);
  });

  it('does not allow skipping onto another page', () => {
    expect(canSkipStep(STEPS, idx('start'))).toBe(false);
  });

  it('allows skipping the final step', () => {
    expect(canSkipStep(STEPS, STEPS.length - 1)).toBe(true);
  });

  it('returns false past the end', () => {
    expect(canSkipStep(STEPS, STEPS.length)).toBe(false);
  });
});

describe('emitDemoAction', () => {
  it('dispatches the action on window', () => {
    const listener = vi.fn();
    window.addEventListener(DEMO_ACTION_EVENT, listener);
    emitDemoAction('winner-selected');
    window.removeEventListener(DEMO_ACTION_EVENT, listener);
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toBe('winner-selected');
  });
});
