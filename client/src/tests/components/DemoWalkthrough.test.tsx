import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import DemoWalkthrough from '../../components/DemoWalkthrough';
import { DemoTrialProvider } from '../../contexts/DemoTrialContext';
import { emitDemoAction } from '../../utils/demoWalkthrough';

function Page({ targets }: { targets: string[] }) {
  return <div>{targets.map(t => <button key={t} data-demo={t}>{t}</button>)}</div>;
}

function renderAt(path: string, targets: string[] = []) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DemoTrialProvider>
        <Routes>
          <Route path="/committee/demo/trials/:id/pre-trial" element={<Page targets={targets} />} />
          <Route path="/committee/demo/trials/:id/organise" element={<Page targets={targets} />} />
        </Routes>
        <DemoWalkthrough />
      </DemoTrialProvider>
    </MemoryRouter>
  );
}

const ORGANISE = '/committee/demo/trials/1/organise';
const PRETRIAL = '/committee/demo/trials/1/pre-trial';
const ALL_ORGANISE_TARGETS = ['demo-adjust', 'demo-start-match', 'demo-rate', 'demo-lobby', 'demo-unassigned', 'demo-next-round', 'demo-round-controls', 'demo-final-teams', 'demo-save'];

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DemoWalkthrough', () => {
  it('starts at the first organiser step when opened directly on the organiser', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    expect(screen.getByText('Open team management')).toBeInTheDocument();
  });

  it('follows the user when they jump ahead by clicking a later step', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    fireEvent.click(screen.getByRole('button', { name: 'demo-start-match' }));
    expect(screen.getByText('Open the rating panel')).toBeInTheDocument();
  });

  it('follows reported actions such as finishing the trial early', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    act(() => emitDemoAction('trial-finished'));
    expect(screen.getByText('Team recommendations')).toBeInTheDocument();
  });

  it('ignores actions for steps already passed', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    act(() => emitDemoAction('next-round'));
    expect(screen.getByText('Later rounds')).toBeInTheDocument();
    act(() => emitDemoAction('winner-selected'));
    expect(screen.getByText('Later rounds')).toBeInTheDocument();
  });

  it('returns to team management when the team modal is closed without saving', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    act(() => emitDemoAction('adjust-opened'));
    expect(screen.getByText('Auto assign teams')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1600); });
    expect(screen.getByText('Open team management')).toBeInTheDocument();
  });

  it('offers help when a highlighted element is missing', () => {
    renderAt(ORGANISE, []);
    act(() => { vi.advanceTimersByTime(1600); });
    expect(screen.getByRole('status')).toHaveTextContent("Can't see this on screen right now?");
  });

  it('lets users skip an interactive step', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    fireEvent.click(screen.getByRole('button', { name: 'Skip step' }));
    expect(screen.getByText('Auto assign teams')).toBeInTheDocument();
  });

  it('does not offer skipping the Start step, which changes page', () => {
    renderAt(PRETRIAL, ['demo-metrics', 'demo-discord', 'demo-seeding', 'demo-start']);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Start the trial')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip step' })).not.toBeInTheDocument();
  });

  it('can be exited from any step', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    fireEvent.click(screen.getByRole('button', { name: 'Exit walkthrough' }));
    expect(screen.queryByText('Open team management')).not.toBeInTheDocument();
    expect(localStorage.getItem('demo_skip_walkthrough')).toBe('true');
  });

  it('shows the completion screen after saving teams', () => {
    renderAt(ORGANISE, ALL_ORGANISE_TARGETS);
    act(() => emitDemoAction('trial-finished'));
    fireEvent.click(screen.getByRole('button', { name: 'demo-save' }));
    expect(screen.getByText('Trial complete!')).toBeInTheDocument();
  });
});
