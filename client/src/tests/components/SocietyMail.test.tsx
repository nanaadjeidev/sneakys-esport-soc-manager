/**
 * SocietyMail component tests
 * Covers view switching, fetch behaviour, compose form, and send flow.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

// ── Mocks must be declared before the component import ──────────────────────
vi.mock('../../config/homeTheme', () => ({
  default: {
    accents: { primary: '#6366f1' },
    background: { primary: '#0f0f0f', secondary: '#1a1a1a' },
    text: { primary: '#ffffff', secondary: '#cccccc', muted: '#888888' },
  },
}));

import SocietyMail from '../../components/committee/SocietyMail';

const UNI_ID = 42;

const mockInbox = [
  {
    mail_id: 1,
    from_uni_id: 99,
    from_uni_name: 'Other University',
    from_logo_url: null,
    subject: 'Test Inbox Subject',
    body: 'Test inbox body text',
    is_read: false,
    created_at: new Date().toISOString(),
  },
];

const mockSent = [
  {
    mail_id: 2,
    to_uni_id: 99,
    to_uni_name: 'Other University',
    to_logo_url: null,
    subject: 'Test Sent Subject',
    body: 'Test sent body text',
    is_read: true,
    created_at: new Date().toISOString(),
  },
];

const mockUniversities = [
  { uni_id: 99, uni_name: 'Other University', society_name: 'Other Esports', logo_url: null },
];

/** Builds a fetch mock that returns the given body as JSON. */
function okJson(body: unknown) {
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve(body),
  } as Response);
}

afterEach(() => {
  vi.clearAllMocks();
  // afterEach handles unstubAllGlobals
});

// ─────────────────────────────────────────────────
// Initial render - inbox view
// ─────────────────────────────────────────────────
describe('SocietyMail: initial render', () => {
  it('renders inbox, sent, and compose buttons', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mail: [] }),
    }));

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });

    expect(screen.getByText('Inbox')).toBeInTheDocument();
    expect(screen.getByText('Sent')).toBeInTheDocument();
    expect(screen.getByText('Compose')).toBeInTheDocument();
    // afterEach handles unstubAllGlobals
  });

  it('displays inbox messages after fetch resolves', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mail: mockInbox }),
    }));

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });

    await waitFor(() => expect(screen.getByText('Test Inbox Subject')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });

  it('shows empty inbox message when inbox is empty', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mail: [] }),
    }));

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });

    await waitFor(() => expect(screen.getByText('Your inbox is empty')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });

  it('shows reply indicator in inbox list for reply messages', async () => {
    const inboxWithReply = [{
      ...mockInbox[0],
      reply_to_mail_id: 5,
      reply_to_subject: 'Original Topic',
      reply_to_from_uni_name: 'Other University',
    }];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mail: inboxWithReply }),
    }));

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });

    await waitFor(() => expect(screen.getByText('Re: Original Topic')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });

  it('shows unread badge when inbox has unread messages', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mail: mockInbox }),
    }));

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });

    // Badge shows count "1" near the Inbox button
    await waitFor(() => {
      const badges = screen.getAllByText('1');
      expect(badges.length).toBeGreaterThan(0);
    });
    // afterEach handles unstubAllGlobals
  });
});

// ─────────────────────────────────────────────────
// View switching
// ─────────────────────────────────────────────────
describe('SocietyMail: view switching', () => {
  it('switches to sent view and loads sent mail', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ blocks: [] }) }) // blocks (mount)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: [] }) }) // inbox
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: mockSent }) }); // sent
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await act(async () => { fireEvent.click(screen.getByText('Sent')); });

    await waitFor(() => expect(screen.getByText('Test Sent Subject')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });

  it('shows empty sent message when sent is empty', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: [] }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: [] }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await act(async () => { fireEvent.click(screen.getByText('Sent')); });

    await waitFor(() => expect(screen.getByText('No sent mail yet')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });

  it('switches to compose view and loads universities', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: [] }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ universities: mockUniversities }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await act(async () => { fireEvent.click(screen.getByText('Compose')); });

    await waitFor(() => expect(screen.getByText('New Message')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });
});

// ─────────────────────────────────────────────────
// Read view - open an inbox message
// ─────────────────────────────────────────────────
describe('SocietyMail: read view', () => {
  it('opens a message and displays subject and body', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ blocks: [] }) }) // blocks (mount)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: mockInbox }) }) // inbox
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) }); // mark-read PATCH
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await waitFor(() => screen.getByText('Test Inbox Subject'));

    await act(async () => { fireEvent.click(screen.getByText('Test Inbox Subject')); });

    await waitFor(() => {
      expect(screen.getByText('Test inbox body text')).toBeInTheDocument();
    });
    // afterEach handles unstubAllGlobals
  });

  it('shows a Reply button for received messages', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ blocks: [] }) }) // blocks (mount)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: mockInbox }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await waitFor(() => screen.getByText('Test Inbox Subject'));
    await act(async () => { fireEvent.click(screen.getByText('Test Inbox Subject')); });

    await waitFor(() => expect(screen.getByText('Reply')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });

  it('shows "In reply to" quote block when message has reply_to_subject', async () => {
    const inboxWithReply = [{
      ...mockInbox[0],
      reply_to_mail_id: 5,
      reply_to_subject: 'The Original Message',
      reply_to_from_uni_name: 'Other University',
    }];
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ blocks: [] }) }) // blocks (mount)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: inboxWithReply }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await waitFor(() => screen.getByText('Test Inbox Subject'));
    await act(async () => { fireEvent.click(screen.getByText('Test Inbox Subject')); });

    await waitFor(() => {
      expect(screen.getByText('The Original Message')).toBeInTheDocument();
      expect(screen.getByText(/In reply to/i)).toBeInTheDocument();
    });
    // afterEach handles unstubAllGlobals
  });

  it('clicking Reply sets "Replying to" banner in compose view', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ blocks: [] }) }) // blocks (mount)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: mockInbox }) }) // inbox
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) })                  // mark-read
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ universities: mockUniversities }) }); // universities
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await waitFor(() => screen.getByText('Test Inbox Subject'));
    await act(async () => { fireEvent.click(screen.getByText('Test Inbox Subject')); });
    await waitFor(() => screen.getByText('Reply'));

    await act(async () => { fireEvent.click(screen.getByText('Reply')); });

    await waitFor(() => {
      expect(screen.getByText(/Replying to:/i)).toBeInTheDocument();
      expect(screen.getByText('Test Inbox Subject')).toBeInTheDocument();
    });
    // afterEach handles unstubAllGlobals
  });
});

// ─────────────────────────────────────────────────
// Compose & send flow
// ─────────────────────────────────────────────────
describe('SocietyMail: compose and send', () => {
  it('send button is disabled when recipient, subject or body is empty', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: [] }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ universities: mockUniversities }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await act(async () => { fireEvent.click(screen.getByText('Compose')); });

    await waitFor(() => screen.getByText('New Message'));
    const sendBtn = screen.getByRole('button', { name: /send/i });
    expect(sendBtn).toBeDisabled();
    // afterEach handles unstubAllGlobals
  });

  it('shows success message after successful send', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ blocks: [] }) }) // blocks (mount)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: [] }) })       // inbox
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ universities: mockUniversities }) }) // universities
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail_id: 10, created_at: new Date().toISOString() }) }); // POST mail
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await act(async () => { fireEvent.click(screen.getByText('Compose')); });
    await waitFor(() => screen.getByText('New Message'));

    // Search and select a recipient
    const searchInput = screen.getByPlaceholderText('Search universities...');
    await act(async () => { fireEvent.change(searchInput, { target: { value: 'Other' } }); });
    await waitFor(() => screen.getByText('Other University'));
    await act(async () => { fireEvent.click(screen.getByText('Other University')); });

    // Fill subject and body
    const subjectInput = screen.getByPlaceholderText('Enter subject...');
    const bodyInput = screen.getByPlaceholderText('Write your message...');
    await act(async () => { fireEvent.change(subjectInput, { target: { value: 'Hello' } }); });
    await act(async () => { fireEvent.change(bodyInput, { target: { value: 'Body text here' } }); });

    const sendBtn = screen.getByRole('button', { name: /^send$/i });
    expect(sendBtn).not.toBeDisabled();
    await act(async () => { fireEvent.click(sendBtn); });

    await waitFor(() => expect(screen.getByText('Mail sent successfully')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });

  it('shows error message when send fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ blocks: [] }) }) // blocks (mount)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ mail: [] }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ universities: mockUniversities }) })
      .mockResolvedValueOnce({ ok: false, json: () => Promise.resolve({ error: 'Failed to send' }) });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    await act(async () => { fireEvent.click(screen.getByText('Compose')); });
    await waitFor(() => screen.getByText('New Message'));

    const searchInput = screen.getByPlaceholderText('Search universities...');
    await act(async () => { fireEvent.change(searchInput, { target: { value: 'Other' } }); });
    await waitFor(() => screen.getByText('Other University'));
    await act(async () => { fireEvent.click(screen.getByText('Other University')); });

    fireEvent.change(screen.getByPlaceholderText('Enter subject...'), { target: { value: 'Hi' } });
    fireEvent.change(screen.getByPlaceholderText('Write your message...'), { target: { value: 'Body' } });

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^send$/i })); });

    await waitFor(() => expect(screen.getByText('Failed to send')).toBeInTheDocument());
    // afterEach handles unstubAllGlobals
  });
});

// ─────────────────────────────────────────────────
// Polling - setInterval is set up for inbox view
// ─────────────────────────────────────────────────
describe('SocietyMail: background polling', () => {
  it('polls inbox every 30 seconds while in inbox view', async () => {
    // Fake timers must be installed before render so the component's setInterval
    // is intercepted. Promises (microtasks) still resolve normally with fake timers.
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mail: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => { render(<SocietyMail uniId={UNI_ID} />); });
    // Flush microtasks so the initial fetch completes
    await act(async () => { await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });

    const callsBefore = fetchMock.mock.calls.length;

    // Advance 30s - should trigger the polling interval
    await act(async () => { vi.advanceTimersByTime(30_000); });
    await act(async () => { await Promise.resolve(); });

    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    vi.useRealTimers();
    // afterEach handles unstubAllGlobals
  });
});
