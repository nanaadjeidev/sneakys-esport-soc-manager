/**
 * ChangelogManager admin component tests
 * Covers: initial load, list display, publish form validation,
 * publish success + notification warning, delete confirmation flow, error states.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

// ── Mocks must be declared before any component imports ─────────────────────

vi.mock('../../config/homeTheme', () => ({
  default: {
    accents: { primary: '#6366f1', secondary: '#818cf8' },
    background: { primary: '#0f0f0f', secondary: '#1a1a1a' },
    text: { primary: '#ffffff', secondary: '#cccccc', muted: '#888888' },
  },
}));

// MDEditor is a heavy package — stub it with a simple textarea so tests stay fast
vi.mock('@uiw/react-md-editor', () => ({
  default: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea
      data-testid="md-editor"
      value={value}
      onChange={e => onChange(e.target.value)}
    />
  ),
}));

import ChangelogManager from '../../components/admin/ChangelogManager';

const ENTRIES = [
  {
    changelog_id: 1,
    version: 'v1.0.0',
    title: 'Initial release',
    content: '## What is new\n- First version',
    created_at: '2026-03-01T10:00:00Z',
    published_by_username: 'sneaky',
  },
  {
    changelog_id: 2,
    version: 'v1.1.0',
    title: 'Society mail',
    content: 'Added society mail feature.',
    created_at: '2026-03-10T10:00:00Z',
    published_by_username: 'sneaky',
  },
];

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

// ─── Initial load ─────────────────────────────────────────────────────────────

describe('ChangelogManager — initial load', () => {
  it('renders the heading and New Entry button', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: [] }),
    }));

    await act(async () => { render(<ChangelogManager />); });

    expect(screen.getByText('Changelog')).toBeInTheDocument();
    expect(screen.getByText('+ New Entry')).toBeInTheDocument();
  });

  it('shows "no entries" message when list is empty', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: [] }),
    }));

    await act(async () => { render(<ChangelogManager />); });

    await waitFor(() =>
      expect(screen.getByText('No changelog entries yet.')).toBeInTheDocument(),
    );
  });

  it('renders all fetched entries', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: ENTRIES }),
    }));

    await act(async () => { render(<ChangelogManager />); });

    await waitFor(() => {
      expect(screen.getByText('v1.0.0')).toBeInTheDocument();
      expect(screen.getByText('Initial release')).toBeInTheDocument();
      expect(screen.getByText('v1.1.0')).toBeInTheDocument();
    });
  });

  it('shows error message when fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    await act(async () => { render(<ChangelogManager />); });

    await waitFor(() =>
      expect(screen.getByText('Failed to load changelog entries.')).toBeInTheDocument(),
    );
  });
});

// ─── Publish form ─────────────────────────────────────────────────────────────

describe('ChangelogManager — publish form', () => {
  it('shows form when New Entry button is clicked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: [] }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await act(async () => { fireEvent.click(screen.getByText('+ New Entry')); });

    expect(screen.getByPlaceholderText('e.g. 1.2.0')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. Society mail, bug fixes')).toBeInTheDocument();
    expect(screen.getByTestId('md-editor')).toBeInTheDocument();
  });

  it('shows validation error when version is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: [] }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await act(async () => { fireEvent.click(screen.getByText('+ New Entry')); });
    await act(async () => { fireEvent.click(screen.getByText('Publish & Notify All Users')); });

    expect(screen.getByText('Version is required.')).toBeInTheDocument();
  });

  it('shows validation error when title is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: [] }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await act(async () => { fireEvent.click(screen.getByText('+ New Entry')); });

    fireEvent.change(screen.getByPlaceholderText('e.g. 1.2.0'), { target: { value: '2.0.0' } });
    await act(async () => { fireEvent.click(screen.getByText('Publish & Notify All Users')); });

    expect(screen.getByText('Title is required.')).toBeInTheDocument();
  });

  it('calls POST and reloads list on successful publish', async () => {
    const newEntry = { ...ENTRIES[0], changelog_id: 99, version: '2.0.0', title: 'New version' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: [] }) })         // initial load
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entry: newEntry }) })      // POST
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: [newEntry] }) }); // reload
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ChangelogManager />); });
    await act(async () => { fireEvent.click(screen.getByText('+ New Entry')); });

    fireEvent.change(screen.getByPlaceholderText('e.g. 1.2.0'), { target: { value: '2.0.0' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. Society mail, bug fixes'), { target: { value: 'New version' } });
    fireEvent.change(screen.getByTestId('md-editor'), { target: { value: '## Changes\n- Something new' } });

    await act(async () => { fireEvent.click(screen.getByText('Publish & Notify All Users')); });

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(c => c[1]?.method === 'POST');
      expect(postCall).toBeDefined();
      expect(postCall![0]).toContain('/api/admin/changelog');
    });

    // Form should close after success
    await waitFor(() =>
      expect(screen.queryByPlaceholderText('e.g. 1.2.0')).not.toBeInTheDocument(),
    );
  });

  it('shows error message when POST fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: [] }) })
      .mockResolvedValueOnce({ ok: false, json: () => Promise.resolve({ error: 'Server error' }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ChangelogManager />); });
    await act(async () => { fireEvent.click(screen.getByText('+ New Entry')); });

    fireEvent.change(screen.getByPlaceholderText('e.g. 1.2.0'), { target: { value: '3.0.0' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. Society mail, bug fixes'), { target: { value: 'Big update' } });
    fireEvent.change(screen.getByTestId('md-editor'), { target: { value: 'content here' } });

    await act(async () => { fireEvent.click(screen.getByText('Publish & Notify All Users')); });

    await waitFor(() =>
      expect(screen.getByText('Server error')).toBeInTheDocument(),
    );
  });
});

// ─── Edit flow ────────────────────────────────────────────────────────────────

describe('ChangelogManager — edit flow', () => {
  it('opens edit modal with pre-filled fields when edit button is clicked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: ENTRIES }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const editButtons = screen.getAllByRole('button', { name: /edit changelog entry/i });
    await act(async () => { fireEvent.click(editButtons[0]); });

    // Modal heading shows the version being edited
    expect(screen.getByText('Edit v1.0.0')).toBeInTheDocument();

    // Fields are pre-filled from the entry
    expect(screen.getByDisplayValue('v1.0.0')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Initial release')).toBeInTheDocument();
  });

  it('shows validation error when version is cleared', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: ENTRIES }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const editButtons = screen.getAllByRole('button', { name: /edit changelog entry/i });
    await act(async () => { fireEvent.click(editButtons[0]); });

    // Clear the version field
    const versionInputs = screen.getAllByDisplayValue('v1.0.0');
    fireEvent.change(versionInputs[0], { target: { value: '' } });

    await act(async () => { fireEvent.click(screen.getByText('Save Changes')); });

    expect(screen.getByText('Version is required.')).toBeInTheDocument();
  });

  it('shows validation error when title is cleared', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: ENTRIES }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const editButtons = screen.getAllByRole('button', { name: /edit changelog entry/i });
    await act(async () => { fireEvent.click(editButtons[0]); });

    fireEvent.change(screen.getByDisplayValue('Initial release'), { target: { value: '' } });
    await act(async () => { fireEvent.click(screen.getByText('Save Changes')); });

    expect(screen.getByText('Title is required.')).toBeInTheDocument();
  });

  it('closes modal when Cancel is clicked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: ENTRIES }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const editButtons = screen.getAllByRole('button', { name: /edit changelog entry/i });
    await act(async () => { fireEvent.click(editButtons[0]); });

    expect(screen.getByText('Edit v1.0.0')).toBeInTheDocument();

    await act(async () => { fireEvent.click(screen.getByText('Cancel')); });

    expect(screen.queryByText('Edit v1.0.0')).not.toBeInTheDocument();
  });

  it('calls PUT with updated values and reloads list on success', async () => {
    const updatedEntry = { ...ENTRIES[0], version: 'v1.0.0-fixed', title: 'Fixed release' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: ENTRIES }) })             // initial load
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entry: updatedEntry }) })          // PUT
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: [updatedEntry, ENTRIES[1]] }) }); // reload
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const editButtons = screen.getAllByRole('button', { name: /edit changelog entry/i });
    await act(async () => { fireEvent.click(editButtons[0]); });

    const versionInputs = screen.getAllByDisplayValue('v1.0.0');
    fireEvent.change(versionInputs[0], { target: { value: 'v1.0.0-fixed' } });
    fireEvent.change(screen.getByDisplayValue('Initial release'), { target: { value: 'Fixed release' } });

    await act(async () => { fireEvent.click(screen.getByText('Save Changes')); });

    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(c => c[1]?.method === 'PUT');
      expect(putCall).toBeDefined();
      expect(putCall![0]).toContain('/api/admin/changelog/1');
      const body = JSON.parse(putCall![1].body);
      expect(body.version).toBe('v1.0.0-fixed');
      expect(body.title).toBe('Fixed release');
    });

    // Modal closes after success
    await waitFor(() =>
      expect(screen.queryByText('Save Changes')).not.toBeInTheDocument(),
    );
  });

  it('shows error message when PUT fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: ENTRIES }) })
      .mockResolvedValueOnce({ ok: false, json: () => Promise.resolve({ error: 'Update failed' }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const editButtons = screen.getAllByRole('button', { name: /edit changelog entry/i });
    await act(async () => { fireEvent.click(editButtons[0]); });

    await act(async () => { fireEvent.click(screen.getByText('Save Changes')); });

    await waitFor(() =>
      expect(screen.getByText('Update failed')).toBeInTheDocument(),
    );
  });
});

// ─── Delete flow ──────────────────────────────────────────────────────────────

describe('ChangelogManager — delete flow', () => {
  it('shows delete confirmation modal when delete button is clicked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: ENTRIES }),
    }));

    await act(async () => { render(<ChangelogManager />); });

    await waitFor(() => screen.getByText('v1.0.0'));

    const deleteButtons = screen.getAllByRole('button', { name: /delete changelog entry/i });
    await act(async () => { fireEvent.click(deleteButtons[0]); });

    expect(screen.getByText(/Delete v1.0.0/)).toBeInTheDocument();
    expect(screen.getByText(/permanently remove/i)).toBeInTheDocument();
  });

  it('cancels delete when Cancel is clicked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ entries: ENTRIES }),
    }));

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const deleteButtons = screen.getAllByRole('button', { name: /delete changelog entry/i });
    await act(async () => { fireEvent.click(deleteButtons[0]); });
    await act(async () => { fireEvent.click(screen.getByText('Cancel')); });

    expect(screen.queryByText(/Delete v1.0.0/)).not.toBeInTheDocument();
  });

  it('calls DELETE and reloads list when confirmed', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: ENTRIES }) })        // initial load
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ success: true }) })            // DELETE
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ entries: [ENTRIES[1]] }) });   // reload
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ChangelogManager />); });
    await waitFor(() => screen.getByText('v1.0.0'));

    const deleteButtons = screen.getAllByRole('button', { name: /delete changelog entry/i });
    await act(async () => { fireEvent.click(deleteButtons[0]); });
    await act(async () => { fireEvent.click(screen.getByText('Delete')); });

    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(c => c[1]?.method === 'DELETE');
      expect(deleteCall).toBeDefined();
    });
  });
});
