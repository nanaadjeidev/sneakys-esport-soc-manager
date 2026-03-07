import React, { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';

interface Template {
  template_id: number;
  template_name: string;
  template_description?: string;
  game_id: number;
  game_name: string;
  is_official: boolean;
  is_featured: boolean;
  is_active: boolean;
  upvote_count: number;
  usage_count: number;
  created_at: string;
  creator_name?: string;
  creator_id?: number;
}

interface Game {
  game_id: number;
  game_name: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const ShieldIcon = () => (
  <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

const StarIcon = () => (
  <svg viewBox="0 0 24 24" width={14} height={14} fill="currentColor" stroke="currentColor" strokeWidth={1.5}>
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14H6L5 6" />
    <path d="M10 11v6M14 11v6" />
    <path d="M9 6V4h6v2" />
  </svg>
);

const TemplatesManager: React.FC = () => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedGameId, setSelectedGameId] = useState<string>('');
  const [officialOnly, setOfficialOnly] = useState(false);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [page, setPage] = useState(1);

  // Confirmation dialog state
  const [deleteConfirm, setDeleteConfirm] = useState<Template | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Flag toggle loading state: { [template_id]: 'official' | 'featured' | null }
  const [togglingFlags, setTogglingFlags] = useState<Record<number, string | null>>({});

  const fetchGames = async () => {
    try {
      const res = await fetch('/api/admin/games', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setGames(data.games || []);
      }
    } catch {}
  };

  const fetchTemplates = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams({ page: page.toString(), limit: '20' });
    if (search.trim()) params.append('search', search.trim());
    if (selectedGameId) params.append('game_id', selectedGameId);
    if (officialOnly) params.append('official_only', 'true');
    if (featuredOnly) params.append('featured_only', 'true');

    try {
      const res = await fetch(`/api/admin/templates?${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch templates');
      const data = await res.json();
      setTemplates(data.templates);
      setPagination(data.pagination);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [search, selectedGameId, officialOnly, featuredOnly, page]);

  useEffect(() => {
    fetchGames();
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [search, selectedGameId, officialOnly, featuredOnly]);

  const handleToggleFlag = async (template: Template, flag: 'is_official' | 'is_featured') => {
    const key = flag === 'is_official' ? 'official' : 'featured';
    setTogglingFlags((prev) => ({ ...prev, [template.template_id]: key }));

    try {
      const res = await fetch(`/api/admin/templates/${template.template_id}/flags`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ [flag]: !template[flag] }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update flag');
      }

      setTemplates((prev) =>
        prev.map((t) =>
          t.template_id === template.template_id ? { ...t, [flag]: !t[flag] } : t
        )
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTogglingFlags((prev) => ({ ...prev, [template.template_id]: null }));
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteConfirm) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/admin/templates/${deleteConfirm.template_id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete template');
      }

      setTemplates((prev) => prev.filter((t) => t.template_id !== deleteConfirm.template_id));
      setPagination((prev) => ({ ...prev, total: prev.total - 1 }));
      setDeleteConfirm(null);
    } catch (err: any) {
      setDeleteError(err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1" style={{ color: homeTheme.text.primary }}>
        Templates
      </h1>
      <p className="text-sm mb-6" style={{ color: homeTheme.text.muted }}>
        Manage trial templates — mark official, feature, or delete.
      </p>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search templates..."
          className="flex-1 min-w-[180px] px-3 py-2 rounded-lg text-sm"
          style={{
            backgroundColor: homeTheme.background.secondary,
            color: homeTheme.text.primary,
            border: `1px solid ${homeTheme.accents.primary}33`,
          }}
        />
        <select
          value={selectedGameId}
          onChange={(e) => setSelectedGameId(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm"
          style={{
            backgroundColor: homeTheme.background.secondary,
            color: homeTheme.text.primary,
            border: `1px solid ${homeTheme.accents.primary}33`,
          }}
        >
          <option value="">All Games</option>
          {games.map((g) => (
            <option key={g.game_id} value={g.game_id}>
              {g.game_name}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: homeTheme.text.secondary }}>
          <input
            type="checkbox"
            checked={officialOnly}
            onChange={(e) => setOfficialOnly(e.target.checked)}
            className="w-4 h-4"
          />
          Official only
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: homeTheme.text.secondary }}>
          <input
            type="checkbox"
            checked={featuredOnly}
            onChange={(e) => setFeaturedOnly(e.target.checked)}
            className="w-4 h-4"
          />
          Featured only
        </label>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-lg text-sm bg-red-900/30 border border-red-700 text-red-300">
          {error}
        </div>
      )}

      {/* Results count */}
      <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>
        {pagination.total} template{pagination.total !== 1 ? 's' : ''} found
      </p>

      {/* Table */}
      {isLoading ? (
        <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>Loading templates...</div>
      ) : templates.length === 0 ? (
        <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>No templates found.</div>
      ) : (
        <div
          className="rounded-lg overflow-hidden border"
          style={{ borderColor: `${homeTheme.accents.primary}22` }}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ backgroundColor: homeTheme.background.secondary }}>
                  <th className="text-left px-4 py-3 font-medium" style={{ color: homeTheme.text.muted }}>Name</th>
                  <th className="text-left px-4 py-3 font-medium" style={{ color: homeTheme.text.muted }}>Game</th>
                  <th className="text-left px-4 py-3 font-medium" style={{ color: homeTheme.text.muted }}>Creator</th>
                  <th className="text-center px-4 py-3 font-medium" style={{ color: homeTheme.text.muted }}>Flags</th>
                  <th className="text-right px-4 py-3 font-medium" style={{ color: homeTheme.text.muted }}>Stats</th>
                  <th className="text-right px-4 py-3 font-medium" style={{ color: homeTheme.text.muted }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((template, idx) => {
                  const isTogglingOfficial = togglingFlags[template.template_id] === 'official';
                  const isTogglingFeatured = togglingFlags[template.template_id] === 'featured';

                  return (
                    <tr
                      key={template.template_id}
                      style={{
                        backgroundColor: idx % 2 === 0 ? homeTheme.background.primary : `${homeTheme.background.secondary}88`,
                        borderTop: `1px solid ${homeTheme.accents.primary}11`,
                      }}
                    >
                      {/* Name */}
                      <td className="px-4 py-3">
                        <div className="font-medium" style={{ color: homeTheme.text.primary }}>
                          {template.template_name}
                        </div>
                        {template.template_description && (
                          <div
                            className="text-xs mt-0.5 max-w-xs truncate"
                            style={{ color: homeTheme.text.muted }}
                          >
                            {template.template_description}
                          </div>
                        )}
                        <div className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                          {formatDate(template.created_at)}
                        </div>
                      </td>

                      {/* Game */}
                      <td className="px-4 py-3" style={{ color: homeTheme.text.secondary }}>
                        {template.game_name}
                      </td>

                      {/* Creator */}
                      <td className="px-4 py-3" style={{ color: homeTheme.text.secondary }}>
                        {template.creator_name || <span style={{ color: homeTheme.text.muted }}>—</span>}
                      </td>

                      {/* Flags */}
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          {/* Official toggle */}
                          <button
                            onClick={() => handleToggleFlag(template, 'is_official')}
                            disabled={!!togglingFlags[template.template_id]}
                            title={template.is_official ? 'Remove official status' : 'Mark as official'}
                            className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors disabled:opacity-50 min-h-[32px]"
                            style={{
                              backgroundColor: template.is_official ? '#3730a333' : `${homeTheme.background.secondary}`,
                              color: template.is_official ? '#818cf8' : homeTheme.text.muted,
                              border: `1px solid ${template.is_official ? '#818cf8' : homeTheme.accents.primary + '22'}`,
                            }}
                          >
                            <ShieldIcon />
                            <span className="hidden sm:inline">
                              {isTogglingOfficial ? '...' : (template.is_official ? 'Official' : 'Official')}
                            </span>
                          </button>

                          {/* Featured toggle */}
                          <button
                            onClick={() => handleToggleFlag(template, 'is_featured')}
                            disabled={!!togglingFlags[template.template_id]}
                            title={template.is_featured ? 'Remove featured status' : 'Mark as featured'}
                            className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors disabled:opacity-50 min-h-[32px]"
                            style={{
                              backgroundColor: template.is_featured ? '#92400e33' : `${homeTheme.background.secondary}`,
                              color: template.is_featured ? '#fbbf24' : homeTheme.text.muted,
                              border: `1px solid ${template.is_featured ? '#fbbf2466' : homeTheme.accents.primary + '22'}`,
                            }}
                          >
                            <StarIcon />
                            <span className="hidden sm:inline">
                              {isTogglingFeatured ? '...' : 'Featured'}
                            </span>
                          </button>
                        </div>
                      </td>

                      {/* Stats */}
                      <td className="px-4 py-3 text-right">
                        <div className="text-xs" style={{ color: homeTheme.text.muted }}>
                          <span>{template.upvote_count} fav</span>
                          <span className="mx-1">·</span>
                          <span>{template.usage_count} use{template.usage_count !== 1 ? 's' : ''}</span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => {
                            setDeleteConfirm(template);
                            setDeleteError(null);
                          }}
                          title="Delete template"
                          className="flex items-center gap-1 px-3 py-1.5 rounded text-xs ml-auto transition-colors min-h-[32px]"
                          style={{
                            backgroundColor: 'transparent',
                            color: '#f87171',
                            border: '1px solid #f8717144',
                          }}
                        >
                          <TrashIcon />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-6">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 rounded text-sm disabled:opacity-40 transition-colors"
            style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.secondary }}
          >
            Previous
          </button>
          <span className="text-sm" style={{ color: homeTheme.text.muted }}>
            Page {page} of {pagination.totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            disabled={page === pagination.totalPages}
            className="px-3 py-1.5 rounded text-sm disabled:opacity-40 transition-colors"
            style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.secondary }}
          >
            Next
          </button>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div
            className="rounded-xl p-6 w-full max-w-md shadow-xl"
            style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid #f8717133` }}
          >
            <h3 className="text-lg font-semibold mb-2" style={{ color: homeTheme.text.primary }}>
              Delete Template
            </h3>
            <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
              Are you sure you want to delete{' '}
              <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                {deleteConfirm.template_name}
              </span>
              ?
            </p>
            {deleteConfirm.is_official && (
              <p className="text-xs mt-1 mb-3 px-3 py-2 rounded" style={{ backgroundColor: '#7f1d1d33', color: '#fca5a5' }}>
                This is an official template. Deleting it will remove it for all universities.
              </p>
            )}
            <p className="text-xs mt-2 mb-4" style={{ color: homeTheme.text.muted }}>
              This action cannot be undone. Any trials using this template will retain their configuration, but the template link will be removed.
            </p>

            {deleteError && (
              <p className="text-xs mb-4 text-red-400">{deleteError}</p>
            )}

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => { setDeleteConfirm(null); setDeleteError(null); }}
                disabled={isDeleting}
                className="px-4 py-2 rounded text-sm transition-colors min-h-[44px]"
                style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="px-4 py-2 rounded text-sm font-medium transition-colors min-h-[44px] disabled:opacity-50"
                style={{ backgroundColor: '#dc2626', color: '#fff' }}
              >
                {isDeleting ? 'Deleting...' : 'Delete Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TemplatesManager;
