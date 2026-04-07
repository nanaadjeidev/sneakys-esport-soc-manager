import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

interface ContactInfo {
  email?: string | null;
  discord_invite?: string | null;
  discord_username?: string | null;
  website?: string | null;
  other?: string | null;
}

interface ContactInfoSettingsProps {
  uniId: number;
  onSaved?: (info: ContactInfo) => void;
}

const ContactInfoSettings = ({ uniId, onSaved }: ContactInfoSettingsProps) => {
  const [form, setForm] = useState<ContactInfo>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/committee/${uniId}/page/contact`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setForm(d.contact_info || {}); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [uniId]);

  const hasAnyContact = Object.values(form).some(v => v && String(v).trim());

  const save = async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const r = await fetch(`/api/committee/${uniId}/page/contact`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'Failed to save');
      }
      const d = await r.json();
      setSuccess(true);
      onSaved?.(d.contact_info);
      setTimeout(() => setSuccess(false), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save contact info');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
      </div>
    );
  }

  return (
    <div className="rounded-xl border p-6 space-y-5"
      style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>

      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${homeTheme.accents.primary}22` }}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"
            style={{ color: homeTheme.accents.primary }}>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </div>
        <div>
          <h3 className="font-semibold" style={{ color: homeTheme.text.primary }}>
            Contact Information
          </h3>
          <p className="text-sm mt-0.5" style={{ color: homeTheme.text.muted }}>
            Displayed publicly on your university page so other societies and visitors can reach you.
          </p>
        </div>
      </div>

      {/* Warning if no contact set */}
      {!hasAnyContact && (
        <div className="flex items-start gap-3 p-4 rounded-lg"
          style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)' }}>
          <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="#f59e0b" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="text-sm" style={{ color: '#f59e0b' }}>
            No contact methods set. Visitors will have no way to reach your society - add at least one below.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Email */}
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
            Contact email
          </label>
          <input
            type="email"
            placeholder="esoc@university.ac.uk"
            value={form.email || ''}
            onChange={e => setForm(f => ({ ...f, email: e.target.value || null }))}
            className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
              fontSize: '16px',
            }}
          />
        </div>

        {/* Discord server invite */}
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
            Discord server invite link
          </label>
          <input
            type="url"
            placeholder="https://discord.gg/..."
            value={form.discord_invite || ''}
            onChange={e => setForm(f => ({ ...f, discord_invite: e.target.value || null }))}
            className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
              fontSize: '16px',
            }}
          />
        </div>

        {/* Discord username */}
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
            Committee contact Discord username
          </label>
          <input
            type="text"
            placeholder="e.g. president#1234 or @username"
            value={form.discord_username || ''}
            onChange={e => setForm(f => ({ ...f, discord_username: e.target.value || null }))}
            className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
              fontSize: '16px',
            }}
          />
        </div>

        {/* Website */}
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
            Website or link-in-bio
          </label>
          <input
            type="url"
            placeholder="https://your-society-website.com"
            value={form.website || ''}
            onChange={e => setForm(f => ({ ...f, website: e.target.value || null }))}
            className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
              fontSize: '16px',
            }}
          />
        </div>

        {/* Other */}
        <div className="sm:col-span-2">
          <label className="text-xs font-medium block mb-1.5" style={{ color: homeTheme.text.muted }}>
            Other contact info (optional)
          </label>
          <input
            type="text"
            placeholder="Any other contact method or details..."
            value={form.other || ''}
            onChange={e => setForm(f => ({ ...f, other: e.target.value || null }))}
            maxLength={500}
            className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
              fontSize: '16px',
            }}
          />
        </div>
      </div>

      {error && (
        <p className="text-sm" style={{ color: '#f87171' }}>{error}</p>
      )}
      {success && (
        <p className="text-sm" style={{ color: '#4ade80' }}>Contact information saved.</p>
      )}

      <div className="flex justify-end">
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50"
          style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
        >
          {saving ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
              Saving...
            </>
          ) : 'Save Contact Info'}
        </button>
      </div>
    </div>
  );
};

export default ContactInfoSettings;
