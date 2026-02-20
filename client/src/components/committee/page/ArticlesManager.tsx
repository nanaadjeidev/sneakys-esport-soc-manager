import { useState, useEffect } from 'react';
import homeTheme from '../../../config/homeTheme';
import ArticleEditor from './ArticleEditor';
import { ArticleSummary, ArticlePayload } from '../../../types/universityProfile';

interface Props { uniId: number; }

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const ArticlesManager = ({ uniId }: Props) => {
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/committee/${uniId}/page/articles`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => setArticles(d.articles || []))
      .finally(() => setLoading(false));
  }, [uniId]);

  const openNew = () => { setEditing(null); setShowEditor(true); };

  const openEdit = async (a: ArticleSummary) => {
    const res = await fetch(`/api/committee/${uniId}/page/articles/${a.article_id}`, { credentials: 'include' });
    const json = await res.json();
    setEditing(json.article);
    setShowEditor(true);
  };

  const handleSave = async (data: ArticlePayload) => {
    const url = editing
      ? `/api/committee/${uniId}/page/articles/${editing.article_id}`
      : `/api/committee/${uniId}/page/articles`;
    const res = await fetch(url, {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) { setError(json.error || 'Failed to save'); return; }
    if (editing) {
      setArticles(prev => prev.map(a => a.article_id === editing.article_id ? json.article : a));
    } else {
      setArticles(prev => [json.article, ...prev]);
    }
    setShowEditor(false);
    setEditing(null);
    setError('');
  };

  const handleTogglePublish = async (a: ArticleSummary) => {
    const res = await fetch(`/api/committee/${uniId}/page/articles/${a.article_id}/publish`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ is_published: !a.is_published }),
    });
    const json = await res.json();
    if (res.ok) setArticles(prev => prev.map(x => x.article_id === a.article_id ? { ...x, ...json.article } : x));
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this article?')) return;
    await fetch(`/api/committee/${uniId}/page/articles/${id}`, { method: 'DELETE', credentials: 'include' });
    setArticles(prev => prev.filter(a => a.article_id !== id));
  };

  if (showEditor) {
    return (
      <ArticleEditor
        uniId={uniId}
        initial={editing}
        onSave={handleSave}
        onClose={() => { setShowEditor(false); setEditing(null); }}
      />
    );
  }

  if (loading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Articles</h2>
        <button onClick={openNew} className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: homeTheme.accents.primary }}>
          + New Article
        </button>
      </div>
      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
      {articles.length === 0 ? (
        <p className="text-center py-12 text-sm" style={{ color: homeTheme.text.muted }}>
          No articles yet. Write your first!
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {articles.map(a => (
            <div key={a.article_id} className="rounded-xl border overflow-hidden"
              style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>
              {a.cover_image_url && (
                <img src={a.cover_image_url} alt={a.title} className="w-full h-32 object-cover" />
              )}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="font-semibold text-sm line-clamp-2 flex-1" style={{ color: homeTheme.text.primary }}>
                    {a.title}
                  </h4>
                  <span
                    className="text-xs px-2 py-0.5 rounded-full shrink-0 font-medium"
                    style={a.is_published
                      ? { backgroundColor: '#16a34a22', color: '#16a34a' }
                      : { backgroundColor: '#64748b22', color: '#94a3b8' }}
                  >
                    {a.is_published ? 'Published' : 'Draft'}
                  </span>
                </div>
                <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>
                  {a.published_at ? `Published ${formatDate(a.published_at)}` : `Created ${formatDate(a.created_at)}`}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => openEdit(a)} className="flex-1 text-xs px-2 py-1 rounded-lg"
                    style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                    Edit
                  </button>
                  <button onClick={() => handleTogglePublish(a)} className="flex-1 text-xs px-2 py-1 rounded-lg"
                    style={a.is_published
                      ? { backgroundColor: '#64748b22', color: '#94a3b8' }
                      : { backgroundColor: '#16a34a22', color: '#16a34a' }}>
                    {a.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button onClick={() => handleDelete(a.article_id)} className="text-xs px-2 py-1 rounded-lg"
                    style={{ backgroundColor: '#ef444422', color: '#ef4444' }}>
                    Del
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ArticlesManager;
