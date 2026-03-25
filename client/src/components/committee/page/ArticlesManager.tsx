import { useState, useEffect } from 'react';
import { useDialog } from '../../../contexts/DialogContext';
import homeTheme from '../../../config/homeTheme';
import ArticleEditor from './ArticleEditor';
import { ArticleSummary, ArticlePayload } from '../../../types/universityProfile';
import {
  getPageArticles,
  getPageArticle,
  createPageArticle,
  updatePageArticle,
  publishPageArticle,
  deletePageArticle,
} from '../../../services/committeePageService';

interface Props { uniId: number; }

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const ArticlesManager = ({ uniId }: Props) => {
  const dialog = useDialog();
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getPageArticles(uniId)
      .then(d => setArticles(d.articles as unknown as ArticleSummary[] || []))
      .finally(() => setIsLoading(false));
  }, [uniId]);

  const openNew = () => { setEditing(null); setShowEditor(true); };

  const openEdit = async (a: ArticleSummary) => {
    try {
      const json = await getPageArticle(uniId, a.article_id);
      setEditing(json.article);
      setShowEditor(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load article');
    }
  };

  const handleSave = async (data: ArticlePayload) => {
    try {
      if (editing) {
        await updatePageArticle(uniId, editing.article_id, data as any);
        setArticles(prev => prev.map(a =>
          a.article_id === editing.article_id ? { ...a, ...data } : a
        ));
      } else {
        const json = await createPageArticle(uniId, data as any);
        setArticles(prev => [json.article as unknown as ArticleSummary, ...prev]);
      }
      setShowEditor(false);
      setEditing(null);
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleTogglePublish = async (a: ArticleSummary) => {
    try {
      await publishPageArticle(uniId, a.article_id, !a.is_published);
      setArticles(prev => prev.map(x =>
        x.article_id === a.article_id ? { ...x, is_published: !a.is_published } : x
      ));
    } catch {
      // Toggle failed silently - user can retry
    }
  };

  const handleDelete = async (id: number) => {
    if (!await dialog.confirm({ message: 'Delete this article?', variant: 'danger' })) return;
    try {
      await deletePageArticle(uniId, id);
      setArticles(prev => prev.filter(a => a.article_id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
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

  if (isLoading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Articles</h2>
        <button onClick={openNew} className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: homeTheme.accents.primary }}>
          + New Article
        </button>
      </div>
      {error && (
        <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm mb-4">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <span>{error}</span>
        </div>
      )}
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
