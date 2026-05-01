import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { homeTheme } from '../config/homeTheme';
import { useAuth } from '../contexts/AuthContext';

interface UniInfo {
  uni_name: string;
  society_name: string;
  uni_id: number;
}

const CATEGORY_OPTIONS = [
  { value: 'mental_health', label: 'Mental Health' },
  { value: 'conflict',      label: 'Conflict' },
  { value: 'attendance',    label: 'Attendance' },
  { value: 'academic',      label: 'Academic' },
  { value: 'other',         label: 'Other' },
];

const URGENCY_OPTIONS = [
  { value: 'low',    label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high',   label: 'High' },
];

const WelfareRequestPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [uniInfo, setUniInfo] = useState<UniInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [ticketRef, setTicketRef] = useState<string | null>(null);
  const [submittedAnonymously, setSubmittedAnonymously] = useState(false);

  const [form, setForm] = useState({
    subject_username: '',
    subject: '',
    description: '',
    category: 'other',
    urgency: 'medium',
    is_anonymous: false,
  });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/university/${slug}`, { credentials: 'include' })
      .then(r => r.json())
      .then(data => {
        if (data.error) { setError(data.error); return; }
        setUniInfo({ uni_name: data.uni_name, society_name: data.society_name, uni_id: data.uni_id });
      })
      .catch(() => setError('Failed to load page.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSubmit = async () => {
    setFormError(null);
    if (!form.subject.trim()) { setFormError('Subject is required.'); return; }
    if (!form.description.trim()) { setFormError('Description is required.'); return; }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/university/${slug}/report-player`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject_username: form.subject_username.trim() || undefined,
          subject: form.subject.trim(),
          description: form.description.trim(),
          category: form.category,
          urgency: form.urgency,
          is_anonymous: form.is_anonymous,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setFormError(data.error || 'Submission failed.'); return; }
      setTicketRef(data.ticket_ref);
      setSubmittedAnonymously(form.is_anonymous);
      setSubmitted(true);
    } catch {
      setFormError('Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: homeTheme.background.secondary,
    color: homeTheme.text.primary,
    border: `1px solid ${homeTheme.accents.primary}33`,
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <p style={{ color: homeTheme.text.muted }}>Loading...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <p style={{ color: '#f87171' }}>{error}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4" style={{ backgroundColor: homeTheme.background.primary }}>
        <p className="text-lg font-semibold" style={{ color: homeTheme.text.primary }}>You must be logged in to submit a welfare request.</p>
        <button
          onClick={() => navigate('/login')}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: homeTheme.accents.primary }}
        >
          Log In
        </button>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <svg className="w-12 h-12" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Request Submitted</p>
        {ticketRef && (
          <p className="text-sm font-mono px-3 py-1 rounded" style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.accents.primary }}>
            {ticketRef}
          </p>
        )}
        <p className="text-sm max-w-sm" style={{ color: homeTheme.text.muted }}>
          Your request has been received. The welfare team will review it confidentially.
        </p>
        {submittedAnonymously && (
          <p className="text-sm max-w-sm" style={{ color: homeTheme.text.muted }}>
            Your identity has not been shared with the welfare team.
          </p>
        )}
        <button
          onClick={() => navigate(`/university/${slug}`)}
          className="text-sm underline mt-2"
          style={{ color: homeTheme.accents.primary }}
        >
          Return to university page
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-10 px-4" style={{ backgroundColor: homeTheme.background.primary }}>
      <div className="max-w-lg mx-auto">
        {/* Header */}
        <div className="mb-8 text-center">
          <p className="text-xs font-medium uppercase tracking-widest mb-1" style={{ color: homeTheme.accents.primary }}>
            {uniInfo?.society_name || uniInfo?.uni_name}
          </p>
          <h1 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>Welfare Request</h1>
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            Submit a welfare concern to the welfare team. All requests are handled confidentially.
          </p>
        </div>

        {/* Form */}
        <div className="rounded-xl p-6 space-y-5" style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}22` }}>

          {/* Who is this about */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
              Who is this about? <span className="opacity-60">(optional, username)</span>
            </label>
            <input
              type="text"
              className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
              style={{ ...inputStyle, fontSize: '16px' }}
              placeholder="Username..."
              value={form.subject_username}
              onChange={e => setForm(f => ({ ...f, subject_username: e.target.value }))}
            />
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
              Subject <span style={{ color: '#f87171' }}>*</span>
            </label>
            <input
              type="text"
              className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
              style={{ ...inputStyle, fontSize: '16px' }}
              placeholder="Brief summary of the concern..."
              maxLength={200}
              value={form.subject}
              onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
            />
          </div>

          {/* Category + Urgency */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Category</label>
              <select
                className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                style={{ ...inputStyle, fontSize: '16px' }}
                value={form.category}
                onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
              >
                {CATEGORY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Urgency</label>
              <select
                className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                style={{ ...inputStyle, fontSize: '16px' }}
                value={form.urgency}
                onChange={e => setForm(f => ({ ...f, urgency: e.target.value }))}
              >
                {URGENCY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
              Details <span style={{ color: '#f87171' }}>*</span>
            </label>
            <textarea
              rows={5}
              className="w-full px-3 py-2 rounded-lg border outline-none text-sm resize-none"
              style={{ ...inputStyle, fontSize: '16px' }}
              placeholder="Please describe the welfare concern in as much detail as you feel comfortable sharing..."
              maxLength={3000}
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            />
            <p className="text-xs mt-1 text-right" style={{ color: homeTheme.text.muted }}>
              {form.description.length}/3000
            </p>
          </div>

          {/* Anonymous toggle */}
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 rounded"
              checked={form.is_anonymous}
              onChange={e => setForm(f => ({ ...f, is_anonymous: e.target.checked }))}
            />
            <span className="text-sm" style={{ color: homeTheme.text.secondary }}>
              Submit anonymously. The welfare team will not see who submitted this request.
            </span>
          </label>

          {formError && (
            <p className="text-sm px-3 py-2 rounded-lg" style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#f87171' }}>
              {formError}
            </p>
          )}

          <button
            onClick={handleSubmit}
            disabled={submitting || !form.subject.trim() || !form.description.trim()}
            className="w-full py-3 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: homeTheme.accents.primary }}
          >
            {submitting ? 'Submitting...' : 'Submit Welfare Request'}
          </button>
        </div>

        <p className="text-xs text-center mt-4" style={{ color: homeTheme.text.muted }}>
          All submissions are reviewed confidentially by the society's welfare team.
        </p>
      </div>
    </div>
  );
};

export default WelfareRequestPage;
