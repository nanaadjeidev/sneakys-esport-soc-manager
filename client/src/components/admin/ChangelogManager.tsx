import { useEffect, useState } from 'react';
import MDEditor from '@uiw/react-md-editor';
import homeTheme from '../../config/homeTheme';
import {
  type ChangelogEntry,
  getAdminChangelog,
  publishChangelog,
  deleteChangelogEntry,
} from '../../services/changelogService';

const cardStyle = {
  backgroundColor: homeTheme.background.secondary,
  borderColor: `${homeTheme.accents.primary}22`,
};

const inputStyle = {
  backgroundColor: homeTheme.background.primary,
  borderColor: `${homeTheme.accents.primary}33`,
  color: homeTheme.text.primary,
};

const ChangelogManager = () => {
  const [entries, setEntries] = useState<ChangelogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [version, setVersion] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Confirm delete
  const [deleteTarget, setDeleteTarget] = useState<ChangelogEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    try {
      setError(null);
      const data = await getAdminChangelog();
      setEntries(data.entries);
    } catch {
      setError('Failed to load changelog entries.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handlePublish = async () => {
    setFormError(null);
    if (!version.trim()) { setFormError('Version is required.'); return; }
    if (!title.trim()) { setFormError('Title is required.'); return; }
    if (!content.trim()) { setFormError('Content is required.'); return; }

    setSubmitting(true);
    try {
      await publishChangelog({ version: version.trim(), title: title.trim(), content: content.trim() });
      setVersion('');
      setTitle('');
      setContent('');
      setShowForm(false);
      await load();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to publish changelog entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteChangelogEntry(deleteTarget.changelog_id);
      setDeleteTarget(null);
      await load();
    } catch {
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div style={{ color: homeTheme.text.primary }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.text.primary }}>
            Changelog
          </h1>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
            Publish version updates. All users receive an in-app notification on publish.
          </p>
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          className="px-4 py-2 rounded-lg text-sm font-semibold transition-all"
          style={{
            backgroundColor: homeTheme.accents.primary,
            color: '#fff',
          }}
        >
          {showForm ? 'Cancel' : '+ New Entry'}
        </button>
      </div>

      {/* Publish form */}
      {showForm && (
        <div className="rounded-xl border p-5 mb-6 space-y-4" style={cardStyle}>
          <h2 className="text-base font-semibold" style={{ color: homeTheme.text.primary }}>
            New Changelog Entry
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
                Version
              </label>
              <input
                type="text"
                placeholder="e.g. 1.2.0"
                value={version}
                onChange={e => setVersion(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
                Title
              </label>
              <input
                type="text"
                placeholder="e.g. Society mail, bug fixes"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none"
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
              Content (Markdown)
            </label>
            <div data-color-mode="dark">
              <MDEditor
                value={content}
                onChange={v => setContent(v ?? '')}
                height={280}
                preview="live"
              />
            </div>
          </div>

          {formError && (
            <p className="text-sm" style={{ color: '#ef4444' }}>{formError}</p>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={handlePublish}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-sm font-semibold transition-all disabled:opacity-50"
              style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
            >
              {submitting ? 'Publishing…' : 'Publish & Notify All Users'}
            </button>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              This will send an in-app notification to every user.
            </p>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <p className="text-sm mb-4" style={{ color: '#ef4444' }}>{error}</p>
      )}

      {/* Loading */}
      {loading && (
        <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading…</p>
      )}

      {/* Entries list */}
      {!loading && entries.length === 0 && !error && (
        <div className="rounded-xl border p-8 text-center" style={cardStyle}>
          <p style={{ color: homeTheme.text.muted }}>No changelog entries yet.</p>
        </div>
      )}

      <div className="space-y-3">
        {entries.map(entry => (
          <div key={entry.changelog_id} className="rounded-xl border p-5" style={cardStyle}>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className="text-xs font-mono font-bold px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                  >
                    v{entry.version}
                  </span>
                  <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                    {formatDate(entry.created_at)}
                    {entry.published_by_username ? ` · ${entry.published_by_username}` : ''}
                  </span>
                </div>
                <h3 className="font-semibold text-sm" style={{ color: homeTheme.text.primary }}>
                  {entry.title}
                </h3>
                <p className="text-xs mt-1 line-clamp-2" style={{ color: homeTheme.text.muted }}>
                  {entry.content.slice(0, 160)}{entry.content.length > 160 ? '…' : ''}
                </p>
              </div>
              <button
                onClick={() => setDeleteTarget(entry)}
                className="shrink-0 p-2 rounded-lg transition-all hover:opacity-80"
                style={{ color: '#ef4444', backgroundColor: '#ef444411' }}
                aria-label={`Delete changelog entry v${entry.version}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="rounded-xl border p-6 w-full max-w-sm" style={cardStyle}>
            <h3 className="text-base font-semibold mb-2" style={{ color: homeTheme.text.primary }}>
              Delete v{deleteTarget.version}?
            </h3>
            <p className="text-sm mb-5" style={{ color: homeTheme.text.secondary }}>
              This will permanently remove "{deleteTarget.title}" from the changelog. This cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2 rounded-lg text-sm font-medium border"
                style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 py-2 rounded-lg text-sm font-semibold transition-all disabled:opacity-50"
                style={{ backgroundColor: '#ef4444', color: '#fff' }}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChangelogManager;
