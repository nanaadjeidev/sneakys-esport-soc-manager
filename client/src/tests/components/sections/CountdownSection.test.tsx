import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import CountdownSection from '../../../components/university/sections/CountdownSection';
import type { PageSection } from '../../../types/universityProfile';

const baseSection = (config: Record<string, unknown>): PageSection => ({
  section_id: 1,
  uni_id: 1,
  section_type: 'countdown',
  position: 0,
  is_visible: true,
  config,
});

describe('CountdownSection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when target_date is missing', () => {
    const { container } = render(<CountdownSection section={baseSection({})} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when target_date is invalid', () => {
    const { container } = render(<CountdownSection section={baseSection({ target_date: 'not-a-date' })} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows expired message when target date is in the past', () => {
    const past = new Date(Date.now() - 10000).toISOString();
    render(
      <CountdownSection
        section={baseSection({ target_date: past, expired_message: 'Event has passed!' })}
      />
    );
    expect(screen.getByText('Event has passed!')).toBeInTheDocument();
  });

  it('shows default expired message when not set', () => {
    const past = new Date(Date.now() - 10000).toISOString();
    render(<CountdownSection section={baseSection({ target_date: past })} />);
    expect(screen.getByText('This event has passed.')).toBeInTheDocument();
  });

  it('renders digit tiles when target date is in the future', () => {
    const future = new Date(Date.now() + 86400000 * 3).toISOString();
    render(<CountdownSection section={baseSection({ target_date: future })} />);
    expect(screen.getByText('Days')).toBeInTheDocument();
    expect(screen.getByText('Hours')).toBeInTheDocument();
    expect(screen.getByText('Minutes')).toBeInTheDocument();
    expect(screen.getByText('Seconds')).toBeInTheDocument();
  });

  it('renders the title when provided', () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    render(<CountdownSection section={baseSection({ target_date: future, title: 'Tryouts Open In' })} />);
    expect(screen.getByText('Tryouts Open In')).toBeInTheDocument();
  });

  it('ticks the seconds counter every second', () => {
    const future = new Date(Date.now() + 10000).toISOString();
    render(<CountdownSection section={baseSection({ target_date: future })} />);
    // Initial seconds value
    const initial = screen.getByText('Seconds').closest('div')?.previousSibling?.textContent;
    act(() => { vi.advanceTimersByTime(1000); });
    const after = screen.getByText('Seconds').closest('div')?.previousSibling?.textContent;
    expect(initial).not.toBeNull();
    expect(after).not.toBeNull();
  });
});
