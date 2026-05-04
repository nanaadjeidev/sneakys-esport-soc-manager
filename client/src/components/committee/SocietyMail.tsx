import { useState, useEffect, useRef, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';

interface MailMessage {
  mail_id: number;
  from_uni_id?: number;
  from_uni_name?: string;
  from_logo_url?: string | null;
  from_slug?: string | null;
  to_uni_id?: number;
  to_uni_name?: string;
  to_logo_url?: string | null;
  to_slug?: string | null;
  sent_by_user_id?: number | null;
  sent_by_username?: string | null;
  sent_by_display_name?: string | null;
  sent_by_avatar_url?: string | null;
  subject: string;
  body: string;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
  reply_to_mail_id?: number | null;
  reply_to_subject?: string | null;
  reply_to_from_uni_name?: string | null;
}

interface University {
  uni_id: number;
  uni_name: string;
  society_name?: string | null;
  logo_url?: string | null;
}

type View = 'inbox' | 'sent' | 'compose' | 'read' | 'blocks';

interface MailBlock {
  blocked_uni_id: number;
  uni_name: string;
  society_name?: string | null;
  logo_url?: string | null;
  block_messages: boolean;
  block_notifications: boolean;
  created_at: string;
}

interface SocietyMailProps {
  uniId: number;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const UniAvatar = ({ name, logoUrl }: { name: string; logoUrl?: string | null }) => {
  if (logoUrl) {
    return <img src={logoUrl} alt={name} className="w-8 h-8 rounded object-contain shrink-0" />;
  }
  return (
    <div
      className="w-8 h-8 rounded flex items-center justify-center shrink-0 text-xs font-bold"
      style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
    >
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
};

const SocietyMail = ({ uniId }: SocietyMailProps) => {
  const [view, setView] = useState<View>('inbox');
  const [inbox, setInbox] = useState<MailMessage[]>([]);
  const [sent, setSent] = useState<MailMessage[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [selectedMail, setSelectedMail] = useState<MailMessage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Compose form
  const [toUniId, setToUniId] = useState<number | ''>('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [uniSearch, setUniSearch] = useState('');
  const [replyToMailId, setReplyToMailId] = useState<number | null>(null);
  const [replyToSubject, setReplyToSubject] = useState<string | null>(null);
  const [showAuthor, setShowAuthor] = useState(true);

  // Blocks
  const [blocks, setBlocks] = useState<MailBlock[]>([]);
  const [loadingBlocks, setLoadingBlocks] = useState(false);
  const [blockingUniId, setBlockingUniId] = useState<number | null>(null);

  const fetchInbox = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/committee/${uniId}/mail/inbox`, { credentials: 'include' });
      if (!r.ok) throw new Error('Failed to load inbox');
      const data = await r.json();
      setInbox(data.mail || []);
    } catch {
      setError('Could not load inbox');
    } finally {
      setLoading(false);
    }
  }, [uniId]);

  const fetchSent = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/committee/${uniId}/mail/sent`, { credentials: 'include' });
      if (!r.ok) throw new Error('Failed to load sent mail');
      const data = await r.json();
      setSent(data.mail || []);
    } catch {
      setError('Could not load sent mail');
    } finally {
      setLoading(false);
    }
  }, [uniId]);

  const fetchUniversities = useCallback(async () => {
    try {
      const r = await fetch(`/api/committee/${uniId}/mail/universities`, { credentials: 'include' });
      if (!r.ok) return;
      const data = await r.json();
      setUniversities(data.universities || []);
    } catch { /* non-critical */ }
  }, [uniId]);

  const fetchBlocks = useCallback(async () => {
    setLoadingBlocks(true);
    try {
      const r = await fetch(`/api/committee/${uniId}/mail/blocks`, { credentials: 'include' });
      if (!r.ok) return;
      const data = await r.json();
      setBlocks(data.blocks || []);
    } catch { /* non-critical */ } finally {
      setLoadingBlocks(false);
    }
  }, [uniId]);

  const upsertBlock = async (blockedUniId: number, blockMessages: boolean, blockNotifications: boolean) => {
    setBlockingUniId(blockedUniId);
    try {
      const r = await fetch(`/api/committee/${uniId}/mail/blocks`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocked_uni_id: blockedUniId, block_messages: blockMessages, block_notifications: blockNotifications }),
      });
      if (!r.ok) throw new Error((await r.json()).error || 'Failed');
      await fetchBlocks();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update block');
    } finally {
      setBlockingUniId(null);
    }
  };

  const removeBlock = async (blockedUniId: number) => {
    setBlockingUniId(blockedUniId);
    try {
      const r = await fetch(`/api/committee/${uniId}/mail/blocks/${blockedUniId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!r.ok) throw new Error((await r.json()).error || 'Failed');
      setBlocks(prev => prev.filter(b => b.blocked_uni_id !== blockedUniId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove block');
    } finally {
      setBlockingUniId(null);
    }
  };

  // Load block list once on mount so read-view block status is correct immediately
  useEffect(() => { fetchBlocks(); }, [fetchBlocks]);

  // Initial fetch when view changes
  useEffect(() => {
    if (view === 'inbox') fetchInbox();
    else if (view === 'sent') fetchSent();
    else if (view === 'compose') fetchUniversities();
    else if (view === 'blocks') fetchBlocks();
  }, [view, fetchInbox, fetchSent, fetchUniversities, fetchBlocks]);

  // Poll inbox every 30 seconds while it's active to surface new mail
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (view === 'inbox' || view === 'read') {
      pollRef.current = setInterval(() => {
        // Silent background refresh - don't show the loading spinner
        fetch(`/api/committee/${uniId}/mail/inbox`, { credentials: 'include' })
          .then(r => r.ok ? r.json() : null)
          .then(data => { if (data) setInbox(data.mail || []); })
          .catch(() => {/* non-critical */});
      }, 30_000);
    }
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [view, uniId]);

  const markAsRead = async (mail: MailMessage) => {
    if (!mail.is_read) {
      try {
        await fetch(`/api/committee/${uniId}/mail/${mail.mail_id}/read`, {
          method: 'PATCH',
          credentials: 'include',
        });
        setInbox(prev => prev.map(m => m.mail_id === mail.mail_id ? { ...m, is_read: true } : m));
      } catch { /* non-critical */ }
    }
    setSelectedMail(mail);
    setView('read');
  };

  const archiveMail = async (mailId: number, isSent: boolean) => {
    try {
      await fetch(`/api/committee/${uniId}/mail/${mailId}/archive`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (isSent) {
        setSent(prev => prev.filter(m => m.mail_id !== mailId));
      } else {
        setInbox(prev => prev.filter(m => m.mail_id !== mailId));
      }
      if (selectedMail?.mail_id === mailId) {
        setSelectedMail(null);
        setView(isSent ? 'sent' : 'inbox');
      }
    } catch {
      setError('Failed to archive message');
    }
  };

  const sendMail = async () => {
    if (!toUniId || !subject.trim() || !body.trim()) return;
    setSending(true);
    setError(null);
    try {
      const r = await fetch(`/api/committee/${uniId}/mail`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to_uni_id: toUniId, subject: subject.trim(), body: body.trim(), reply_to_mail_id: replyToMailId || undefined, show_author: showAuthor }),
      });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'Failed to send');
      }
      setSuccess('Mail sent successfully');
      setToUniId('');
      setSubject('');
      setBody('');
      setUniSearch('');
      setReplyToMailId(null);
      setReplyToSubject(null);
      setShowAuthor(true);
      setTimeout(() => {
        setSuccess(null);
        setView('sent');
      }, 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send mail');
    } finally {
      setSending(false);
    }
  };

  const unreadCount = inbox.filter(m => !m.is_read).length;
  const filteredUniversities = universities.filter(u =>
    u.uni_name.toLowerCase().includes(uniSearch.toLowerCase()) ||
    (u.society_name?.toLowerCase().includes(uniSearch.toLowerCase()))
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => { setView('inbox'); setSelectedMail(null); }}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{
            backgroundColor: view === 'inbox' ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
            color: view === 'inbox' ? homeTheme.accents.primary : homeTheme.text.secondary,
            border: `1px solid ${view === 'inbox' ? homeTheme.accents.primary + '44' : 'transparent'}`,
          }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0H4m8-4v4m0 0l-2-2m2 2l2-2" />
          </svg>
          Inbox
          {unreadCount > 0 && (
            <span className="text-xs px-1.5 py-0.5 rounded-full font-bold"
              style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}>
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={() => { setView('sent'); setSelectedMail(null); }}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{
            backgroundColor: view === 'sent' ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
            color: view === 'sent' ? homeTheme.accents.primary : homeTheme.text.secondary,
            border: `1px solid ${view === 'sent' ? homeTheme.accents.primary + '44' : 'transparent'}`,
          }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
          </svg>
          Sent
        </button>

        <button
          onClick={() => { setView('blocks'); setSelectedMail(null); }}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{
            backgroundColor: view === 'blocks' ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
            color: view === 'blocks' ? homeTheme.accents.primary : homeTheme.text.secondary,
            border: `1px solid ${view === 'blocks' ? homeTheme.accents.primary + '44' : 'transparent'}`,
          }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
          Blocked
          {blocks.length > 0 && (
            <span className="text-xs px-1.5 py-0.5 rounded-full font-bold"
              style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
              {blocks.length}
            </span>
          )}
        </button>

        <button
          onClick={() => { setView('compose'); setSelectedMail(null); }}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ml-auto"
          style={{
            backgroundColor: homeTheme.accents.primary,
            color: '#fff',
          }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          Compose
        </button>
      </div>

      {/* Feedback */}
      {error && (
        <div className="px-4 py-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
          {error}
        </div>
      )}
      {success && (
        <div className="px-4 py-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80' }}>
          {success}
        </div>
      )}

      {/* ── Inbox ── */}
      {view === 'inbox' && (
        <div className="rounded-xl border overflow-hidden"
          style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          {loading ? (
            <div className="flex items-center justify-center p-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
            </div>
          ) : inbox.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 gap-3">
              <svg className="w-12 h-12 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0H4m8-4v4m0 0l-2-2m2 2l2-2" />
              </svg>
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>Your inbox is empty</p>
            </div>
          ) : (
            <ul className="divide-y" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
              {inbox.map(mail => (
                <li key={mail.mail_id}>
                  <button
                    onClick={() => markAsRead(mail)}
                    className="w-full flex items-start gap-3 px-5 py-4 text-left transition-colors hover:opacity-80"
                    style={{ backgroundColor: mail.is_read ? 'transparent' : `${homeTheme.accents.primary}09` }}
                  >
                    <UniAvatar name={mail.from_uni_name || '?'} logoUrl={mail.from_logo_url} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm truncate ${mail.is_read ? '' : 'font-semibold'}`}
                          style={{ color: homeTheme.text.primary }}>
                          {mail.from_uni_name}
                        </span>
                        {!mail.is_read && (
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: homeTheme.accents.primary }} />
                        )}
                        {mail.reply_to_mail_id && (
                          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                            style={{ color: homeTheme.text.muted }} aria-label="Reply in thread">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                          </svg>
                        )}
                      </div>
                      <p className={`text-sm truncate mt-0.5 ${mail.is_read ? '' : 'font-medium'}`}
                        style={{ color: mail.is_read ? homeTheme.text.muted : homeTheme.text.secondary }}>
                        {mail.subject}
                      </p>
                      {mail.reply_to_subject && (
                        <p className="text-xs truncate mt-0.5" style={{ color: homeTheme.text.muted }}>
                          Re: {mail.reply_to_subject}
                        </p>
                      )}
                    </div>
                    <span className="text-xs shrink-0 mt-0.5" style={{ color: homeTheme.text.muted }}>
                      {formatDate(mail.created_at)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Sent ── */}
      {view === 'sent' && (
        <div className="rounded-xl border overflow-hidden"
          style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          {loading ? (
            <div className="flex items-center justify-center p-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
            </div>
          ) : sent.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 gap-3">
              <svg className="w-12 h-12 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>No sent mail yet</p>
            </div>
          ) : (
            <ul className="divide-y" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
              {sent.map(mail => (
                <li key={mail.mail_id}>
                  <button
                    onClick={() => { setSelectedMail(mail); setView('read'); }}
                    className="w-full flex items-start gap-3 px-5 py-4 text-left transition-colors hover:opacity-80"
                  >
                    <UniAvatar name={mail.to_uni_name || '?'} logoUrl={mail.to_logo_url} />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm truncate block font-medium" style={{ color: homeTheme.text.primary }}>
                        To: {mail.to_uni_name}
                      </span>
                      <p className="text-sm truncate mt-0.5" style={{ color: homeTheme.text.muted }}>
                        {mail.subject}
                      </p>
                    </div>
                    <span className="text-xs shrink-0 mt-0.5" style={{ color: homeTheme.text.muted }}>
                      {formatDate(mail.created_at)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Read View ── */}
      {view === 'read' && selectedMail && (
        <div className="rounded-xl border p-6 space-y-4"
          style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => { setSelectedMail(null); setView(selectedMail.from_uni_id !== undefined ? 'inbox' : 'sent'); }}
                className="p-1.5 rounded-lg transition-colors shrink-0"
                style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </button>
              <div className="min-w-0">
                <h2 className="text-base font-semibold" style={{ color: homeTheme.text.primary }}>
                  {selectedMail.subject}
                </h2>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                    {selectedMail.from_uni_name
                      ? `From: ${selectedMail.from_uni_name}`
                      : `To: ${selectedMail.to_uni_name}`}
                    {' · '}{formatDate(selectedMail.created_at)}
                  </p>
                  {selectedMail.sent_by_user_id && (
                    <a
                      href={`/user/${selectedMail.sent_by_username}`}
                      className="flex items-center gap-1.5 shrink-0"
                      style={{ color: homeTheme.accents.primary }}
                    >
                      {selectedMail.sent_by_avatar_url ? (
                        <img
                          src={selectedMail.sent_by_avatar_url}
                          alt={selectedMail.sent_by_display_name || ''}
                          className="w-5 h-5 rounded-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                          style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                        >
                          {(selectedMail.sent_by_display_name || selectedMail.sent_by_username || '?').slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <span className="text-xs font-medium hover:underline">
                        {selectedMail.sent_by_display_name || selectedMail.sent_by_username}
                      </span>
                    </a>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {/* Block sender - only shown on received messages */}
              {selectedMail.from_uni_id && (() => {
                const existingBlock = blocks.find(b => b.blocked_uni_id === selectedMail.from_uni_id);
                const isBusy = blockingUniId === selectedMail.from_uni_id;
                return existingBlock ? (
                  <button
                    onClick={() => removeBlock(selectedMail.from_uni_id!)}
                    disabled={isBusy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors disabled:opacity-50"
                    style={{ backgroundColor: 'rgba(245,158,11,0.12)', color: '#fbbf24' }}
                    title="Unblock this university"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Blocked
                  </button>
                ) : (
                  <button
                    onClick={() => upsertBlock(selectedMail.from_uni_id!, true, true)}
                    disabled={isBusy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors disabled:opacity-50"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}
                    title="Block this university from sending you messages"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                    </svg>
                    Block
                  </button>
                );
              })()}
              <button
                onClick={() => archiveMail(selectedMail.mail_id, !selectedMail.from_uni_id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors"
                style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#f87171' }}
                title="Archive"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8l1 12a2 2 0 002 2h8a2 2 0 002-2L19 8M10 12v4m4-4v4" />
                </svg>
                Archive
              </button>
            </div>
          </div>

          {selectedMail.reply_to_subject && (
            <div className="rounded-lg px-4 py-3 text-sm"
              style={{ backgroundColor: `${homeTheme.accents.primary}0d`, borderLeft: `3px solid ${homeTheme.accents.primary}55` }}>
              <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>
                In reply to{selectedMail.reply_to_from_uni_name ? ` · ${selectedMail.reply_to_from_uni_name}` : ''}
              </p>
              <p className="truncate" style={{ color: homeTheme.text.secondary }}>{selectedMail.reply_to_subject}</p>
            </div>
          )}

          <div className="border-t pt-4 whitespace-pre-wrap text-sm leading-relaxed"
            style={{ borderColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.secondary }}>
            {selectedMail.body}
          </div>

          {/* Reply shortcut */}
          {selectedMail.from_uni_id && (
            <div className="border-t pt-4 flex" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <button
                onClick={() => {
                  setToUniId(selectedMail.from_uni_id!);
                  setSubject(selectedMail.subject.startsWith('Re: ') ? selectedMail.subject : `Re: ${selectedMail.subject}`);
                  setBody('');
                  setReplyToMailId(selectedMail.mail_id);
                  setReplyToSubject(selectedMail.subject);
                  setView('compose');
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
                style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
                Reply
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Blocks ── */}
      {view === 'blocks' && (
        <div className="rounded-xl border overflow-hidden"
          style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
            <h3 className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>Blocked Universities</h3>
            <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
              Blocked universities cannot send you messages. You can also suppress notifications without blocking messages entirely.
            </p>
          </div>
          {loadingBlocks ? (
            <div className="flex items-center justify-center p-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
            </div>
          ) : blocks.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 gap-3">
              <svg className="w-12 h-12 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>No universities blocked</p>
            </div>
          ) : (
            <ul className="divide-y" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
              {blocks.map(block => {
                const isBusy = blockingUniId === block.blocked_uni_id;
                return (
                  <li key={block.blocked_uni_id} className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <UniAvatar name={block.uni_name} logoUrl={block.logo_url} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>{block.uni_name}</p>
                        {block.society_name && (
                          <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>{block.society_name}</p>
                        )}
                      </div>
                      <button
                        onClick={() => removeBlock(block.blocked_uni_id)}
                        disabled={isBusy}
                        className="text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 shrink-0"
                        style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#f87171' }}
                      >
                        Unblock
                      </button>
                    </div>
                    {/* Per-block flag toggles */}
                    <div className="mt-3 flex flex-col gap-2 pl-11">
                      {([
                        { key: 'block_messages' as const, label: 'Block incoming messages', description: 'They cannot send you mail' },
                        { key: 'block_notifications' as const, label: 'Suppress Discord notifications', description: 'Messages still arrive in inbox' },
                      ]).map(({ key, label, description }) => (
                        <label key={key} className="flex items-start gap-2.5 cursor-pointer select-none" style={{ minHeight: '44px' }}>
                          <input
                            type="checkbox"
                            checked={block[key]}
                            disabled={isBusy}
                            onChange={e => upsertBlock(block.blocked_uni_id, key === 'block_messages' ? e.target.checked : block.block_messages, key === 'block_notifications' ? e.target.checked : block.block_notifications)}
                            className="rounded mt-0.5 shrink-0"
                            style={{ width: '16px', height: '16px', accentColor: homeTheme.accents.primary }}
                          />
                          <div>
                            <p className="text-sm" style={{ color: homeTheme.text.secondary }}>{label}</p>
                            <p className="text-xs" style={{ color: homeTheme.text.muted }}>{description}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* ── Compose ── */}
      {view === 'compose' && (
        <div className="rounded-xl border p-6 space-y-5"
          style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <h3 className="text-base font-semibold" style={{ color: homeTheme.text.primary }}>New Message</h3>

          {/* Reply context banner */}
          {replyToSubject && (
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm"
              style={{ backgroundColor: `${homeTheme.accents.primary}0d`, borderLeft: `3px solid ${homeTheme.accents.primary}55` }}>
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                style={{ color: homeTheme.accents.primary }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
              </svg>
              <span className="truncate flex-1" style={{ color: homeTheme.text.secondary }}>
                Replying to: <span className="font-medium" style={{ color: homeTheme.text.primary }}>{replyToSubject}</span>
              </span>
              <button
                onClick={() => { setReplyToMailId(null); setReplyToSubject(null); }}
                className="text-xs shrink-0 px-2 py-1 rounded"
                style={{ color: homeTheme.text.muted }}
              >
                Remove
              </button>
            </div>
          )}

          {/* To field with search */}
          <div>
            <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
              To university *
            </label>
            {toUniId ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border"
                style={{ borderColor: `${homeTheme.accents.primary}44`, backgroundColor: homeTheme.background.primary }}>
                <UniAvatar
                  name={universities.find(u => u.uni_id === toUniId)?.uni_name || ''}
                  logoUrl={universities.find(u => u.uni_id === toUniId)?.logo_url}
                />
                <span className="text-sm font-medium flex-1" style={{ color: homeTheme.text.primary }}>
                  {universities.find(u => u.uni_id === toUniId)?.uni_name}
                </span>
                <button
                  onClick={() => setToUniId('')}
                  className="text-xs px-2 py-1 rounded"
                  style={{ color: homeTheme.text.muted }}
                >
                  Change
                </button>
              </div>
            ) : (
              <div>
                <input
                  type="text"
                  placeholder="Search universities..."
                  value={uniSearch}
                  onChange={e => setUniSearch(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                  }}
                />
                {uniSearch && (
                  <ul className="mt-1 rounded-lg border max-h-48 overflow-y-auto"
                    style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.primary }}>
                    {filteredUniversities.length === 0 ? (
                      <li className="px-4 py-3 text-sm" style={{ color: homeTheme.text.muted }}>No universities found</li>
                    ) : filteredUniversities.map(u => (
                      <li key={u.uni_id}>
                        <button
                          onClick={() => { setToUniId(u.uni_id); setUniSearch(''); }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:opacity-80"
                          style={{ color: homeTheme.text.primary }}
                        >
                          <UniAvatar name={u.uni_name} logoUrl={u.logo_url} />
                          <span>{u.uni_name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
              Subject *
            </label>
            <input
              type="text"
              placeholder="Enter subject..."
              value={subject}
              onChange={e => setSubject(e.target.value)}
              maxLength={255}
              className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
          </div>

          <div>
            <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
              Message *
            </label>
            <textarea
              rows={8}
              placeholder="Write your message..."
              value={body}
              onChange={e => setBody(e.target.value)}
              maxLength={10000}
              className="w-full px-3 py-2 rounded-lg border text-sm outline-none resize-y"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
                minHeight: '120px',
              }}
            />
            <p className="text-xs mt-1 text-right" style={{ color: homeTheme.text.muted }}>
              {body.length}/10000
            </p>
          </div>

          {/* Author attribution */}
          <div className="flex items-center justify-between py-2 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
            <label className="flex items-center gap-2.5 cursor-pointer select-none" style={{ minHeight: '44px' }}>
              <input
                type="checkbox"
                checked={showAuthor}
                onChange={e => setShowAuthor(e.target.checked)}
                className="rounded"
                style={{ width: '16px', height: '16px', accentColor: homeTheme.accents.primary }}
              />
              <div>
                <p className="text-sm" style={{ color: homeTheme.text.secondary }}>Include my profile as author</p>
                <p className="text-xs" style={{ color: homeTheme.text.muted }}>Shows your avatar and name on the message</p>
              </div>
            </label>
          </div>

          <div className="flex gap-3 justify-end">
            <button
              onClick={() => { setView('inbox'); setToUniId(''); setSubject(''); setBody(''); setUniSearch(''); setReplyToMailId(null); setReplyToSubject(null); setShowAuthor(true); }}
              className="px-4 py-2 rounded-lg text-sm border"
              style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
            >
              Cancel
            </button>
            <button
              onClick={sendMail}
              disabled={!toUniId || !subject.trim() || !body.trim() || sending}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold disabled:opacity-50 transition-colors"
              style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
            >
              {sending ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                  Sending...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                  Send
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SocietyMail;
