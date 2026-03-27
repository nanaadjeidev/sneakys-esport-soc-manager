/**
 * ContactInfoSettings component tests
 * Covers initial load, warning display, save flow, and error handling.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

// ── Mocks must be declared before the component import ──────────────────────
vi.mock('../../config/homeTheme', () => ({
  default: {
    accents: { primary: '#6366f1' },
    background: { primary: '#0f0f0f', secondary: '#1a1a1a' },
    text: { primary: '#ffffff', secondary: '#cccccc', muted: '#888888' },
  },
}));

import ContactInfoSettings from '../../components/committee/ContactInfoSettings';

const UNI_ID = 42;

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

// ─────────────────────────────────────────────────
// Initial load
// ─────────────────────────────────────────────────
describe('ContactInfoSettings — initial load', () => {
  it('renders form fields after fetch resolves', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ contact_info: {} }),
    }));

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });

    await waitFor(() => {
      expect(screen.getByPlaceholderText('esoc@university.ac.uk')).toBeInTheDocument();
    });
  });

  it('pre-fills fields with existing contact info from the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        contact_info: {
          email: 'existing@esoc.ac.uk',
          discord_username: 'pres#9999',
        },
      }),
    }));

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });

    await waitFor(() => {
      const emailInput = screen.getByPlaceholderText('esoc@university.ac.uk') as HTMLInputElement;
      expect(emailInput.value).toBe('existing@esoc.ac.uk');
    });
  });
});

// ─────────────────────────────────────────────────
// Warning when no contact set
// ─────────────────────────────────────────────────
describe('ContactInfoSettings — empty warning', () => {
  it('shows warning when no contact methods are set', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ contact_info: {} }),
    }));

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });

    await waitFor(() =>
      expect(
        screen.getByText(/No contact methods set/i),
      ).toBeInTheDocument(),
    );
  });

  it('hides warning after a contact field is filled in', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ contact_info: {} }),
    }));

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });
    await waitFor(() => screen.getByText(/No contact methods set/i));

    const emailInput = screen.getByPlaceholderText('esoc@university.ac.uk');
    await act(async () => { fireEvent.change(emailInput, { target: { value: 'hello@esoc.ac.uk' } }); });

    expect(screen.queryByText(/No contact methods set/i)).not.toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────
// Save flow
// ─────────────────────────────────────────────────
describe('ContactInfoSettings — save', () => {
  it('calls PUT /page/contact when Save Contact Info is clicked', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ contact_info: {} }) })  // GET
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ contact_info: { email: 'a@b.com' } }) }); // PUT
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });
    await waitFor(() => screen.getByPlaceholderText('esoc@university.ac.uk'));

    const emailInput = screen.getByPlaceholderText('esoc@university.ac.uk');
    await act(async () => { fireEvent.change(emailInput, { target: { value: 'a@b.com' } }); });
    await act(async () => { fireEvent.click(screen.getByText('Save Contact Info')); });

    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(c => c[1]?.method === 'PUT');
      expect(putCall).toBeDefined();
      expect(putCall![0]).toContain(`/api/committee/${UNI_ID}/page/contact`);
    });
  });

  it('shows success message after successful save', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ contact_info: {} }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ contact_info: { email: 'ok@ok.com' } }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });
    await waitFor(() => screen.getByPlaceholderText('esoc@university.ac.uk'));

    const emailInput = screen.getByPlaceholderText('esoc@university.ac.uk');
    await act(async () => { fireEvent.change(emailInput, { target: { value: 'ok@ok.com' } }); });
    await act(async () => { fireEvent.click(screen.getByText('Save Contact Info')); });

    await waitFor(() => expect(screen.getByText('Contact information saved.')).toBeInTheDocument());
  });

  it('calls onSaved callback with the returned contact_info', async () => {
    const savedContact = { email: 'cb@test.com' };
    const onSaved = vi.fn();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ contact_info: {} }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ contact_info: savedContact }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} onSaved={onSaved} />); });
    await waitFor(() => screen.getByPlaceholderText('esoc@university.ac.uk'));

    const emailInput = screen.getByPlaceholderText('esoc@university.ac.uk');
    await act(async () => { fireEvent.change(emailInput, { target: { value: 'cb@test.com' } }); });
    await act(async () => { fireEvent.click(screen.getByText('Save Contact Info')); });

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(savedContact));
  });
});

// ─────────────────────────────────────────────────
// Error handling
// ─────────────────────────────────────────────────
describe('ContactInfoSettings — error handling', () => {
  it('shows error message when PUT returns a non-ok response', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ contact_info: {} }) })
      .mockResolvedValueOnce({ ok: false, json: () => Promise.resolve({ error: 'Save failed' }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });
    await waitFor(() => screen.getByPlaceholderText('esoc@university.ac.uk'));

    const emailInput = screen.getByPlaceholderText('esoc@university.ac.uk');
    await act(async () => { fireEvent.change(emailInput, { target: { value: 'bad@bad.com' } }); });
    await act(async () => { fireEvent.click(screen.getByText('Save Contact Info')); });

    await waitFor(() => expect(screen.getByText('Save failed')).toBeInTheDocument());
  });

  it('renders form fields even if the initial GET fails gracefully', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    await act(async () => { render(<ContactInfoSettings uniId={UNI_ID} />); });

    // Component should still render (with empty form) after fetch error
    await waitFor(() => {
      expect(screen.getByPlaceholderText('esoc@university.ac.uk')).toBeInTheDocument();
    });
  });
});
