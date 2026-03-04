import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ShareButton from '../../components/shared/ShareButton';

let mockWriteText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockWriteText = vi.fn().mockResolvedValue(undefined);
  // vi.stubGlobal reliably replaces navigator — Object.defineProperty doesn't override
  // jsdom's non-configurable clipboard getter, but stubGlobal works via defineProperty on globalThis.
  vi.stubGlobal('navigator', {
    clipboard: { writeText: mockWriteText },
    share: undefined,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// Async click helper: userEvent doesn't flush microtasks from async onClick handlers,
// so we use fireEvent inside act() + waitFor for assertions on async side-effects.
async function clickAndWait(el: HTMLElement) {
  await act(async () => { fireEvent.click(el); });
}

describe('ShareButton (icon variant)', () => {
  it('renders share icon button', () => {
    render(<ShareButton url="/test" title="Test" />);
    expect(screen.getByTitle('Share')).toBeInTheDocument();
  });

  it('copies URL to clipboard on click when native share is absent', async () => {
    render(<ShareButton url="/test-path" title="Test" />);
    await clickAndWait(screen.getByTitle('Share'));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalledWith(expect.stringContaining('/test-path')));
  });

  it('uses native share API when navigator.share is defined', async () => {
    const mockShare = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      clipboard: { writeText: mockWriteText },
      share: mockShare,
    });
    render(<ShareButton url="/test" title="My Page" />);
    await clickAndWait(screen.getByTitle('Share'));
    await waitFor(() => expect(mockShare).toHaveBeenCalledWith(expect.objectContaining({ title: 'My Page' })));
    expect(mockWriteText).not.toHaveBeenCalled();
  });

  it('falls back to clipboard when native share rejects', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: mockWriteText },
      share: vi.fn().mockRejectedValue(new Error('cancelled')),
    });
    render(<ShareButton url="/test" title="Test" />);
    await clickAndWait(screen.getByTitle('Share'));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalled());
  });

  it('applies custom className to icon variant button', () => {
    const { container } = render(<ShareButton url="/test" title="Test" className="custom-cls" />);
    expect(container.querySelector('button')).toHaveClass('custom-cls');
  });
});

describe('ShareButton (button variant)', () => {
  it('renders a Share button with text', () => {
    render(<ShareButton url="/test" title="Test" variant="button" />);
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
  });

  it('copies to clipboard on click', async () => {
    render(<ShareButton url="/page" title="Test" variant="button" />);
    await clickAndWait(screen.getByRole('button'));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalled());
  });

  it('applies custom className', () => {
    render(<ShareButton url="/test" title="Test" variant="button" className="my-btn" />);
    expect(screen.getByRole('button')).toHaveClass('my-btn');
  });

  it('shows "Copied!" then resets to "Share" after 2 seconds', async () => {
    vi.useFakeTimers();
    render(<ShareButton url="/test" title="Test" variant="button" />);
    // act() flushes the async handleShare (writeText resolves synchronously as a microtask)
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument();
    // Advance past the 2s reset timer — use act() so React processes the state update
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
    vi.useRealTimers();
    cleanup();
  });
});
