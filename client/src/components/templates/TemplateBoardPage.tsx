import React, { useState, useEffect, useCallback } from 'react';
import TemplateCard from './TemplateCard';
import CreateTemplateModal from './CreateTemplateModal';
import TemplateDetailModal from './TemplateDetailModal';

interface RoleConfig {
  [roleName: string]: {
    count: number;
    displayName?: string;
  };
}

interface Template {
  template_id: number;
  template_name: string;
  template_description?: string;
  game_id: number;
  game_name: string;
  custom_fields?: any[];
  custom_role_config: RoleConfig;
  character_role_mappings?: { [role: string]: number[] };
  settings?: { version: number; [key: string]: any };
  is_featured: boolean;
  upvote_count: number;
  usage_count: number;
  created_at: string;
  updated_at?: string;
  creator_name?: string;
  creator_display_name?: string;
  creator_id?: number;
  has_upvoted?: boolean;
}

interface Game {
  game_id: number;
  game_name: string;
  default_team_size: number;
  max_team_size: number;
}

interface User {
  user_id: number;
  username: string;
}

const TemplateBoardPage: React.FC = () => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedGameId, setSelectedGameId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'recent' | 'most_used'>('popular');
  const [showFeaturedOnly, setShowFeaturedOnly] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 12;

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);

  // Fetch current user
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const response = await fetch('/api/auth/me', { credentials: 'include' });
        if (response.ok) {
          const data = await response.json();
          setCurrentUser(data.user);
        }
      } catch (err) {
        console.error('Failed to fetch user:', err);
      }
    };
    fetchUser();
  }, []);

  // Fetch games
  useEffect(() => {
    const fetchGames = async () => {
      try {
        const response = await fetch('/api/templates/games', { credentials: 'include' });
        if (response.ok) {
          const data = await response.json();
          setGames(data.games || []);
        }
      } catch (err) {
        console.error('Failed to fetch games:', err);
      }
    };
    fetchGames();
  }, []);

  // Fetch templates
  const fetchTemplates = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        sort: sortBy,
        page: page.toString(),
        limit: limit.toString(),
      });

      if (selectedGameId) {
        params.append('game_id', selectedGameId.toString());
      }
      if (searchQuery.trim()) {
        params.append('search', searchQuery.trim());
      }
      if (showFeaturedOnly) {
        params.append('featured_only', 'true');
      }

      const response = await fetch(`/api/templates?${params}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch templates');
      }

      const data = await response.json();
      setTemplates(data.templates);
      setTotalPages(data.pagination.totalPages);
      setTotalCount(data.pagination.total);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [selectedGameId, searchQuery, sortBy, showFeaturedOnly, page]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [selectedGameId, searchQuery, sortBy, showFeaturedOnly]);

  const handleUpvote = async (templateId: number) => {
    if (!currentUser) {
      // Could show login prompt here
      return;
    }

    try {
      const response = await fetch(`/api/templates/${templateId}/upvote`, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        // Update local state
        setTemplates((prev) =>
          prev.map((t) => {
            if (t.template_id === templateId) {
              return {
                ...t,
                has_upvoted: !t.has_upvoted,
                upvote_count: t.has_upvoted ? t.upvote_count - 1 : t.upvote_count + 1,
              };
            }
            return t;
          })
        );
      }
    } catch (err) {
      console.error('Failed to upvote:', err);
    }
  };

  const handleCreateTemplate = async (templateData: any) => {
    const response = await fetch('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(templateData),
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Failed to create template');
    }

    // Refresh templates
    fetchTemplates();
  };

  const handleReport = async (templateId: number, reason: string, description?: string) => {
    const response = await fetch(`/api/templates/${templateId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reason, description }),
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Failed to submit report');
    }
  };

  const handleViewDetails = async (template: Template) => {
    // Fetch full template details
    try {
      const response = await fetch(`/api/templates/${template.template_id}`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setSelectedTemplate(data.template);
        setShowDetailModal(true);
      }
    } catch (err) {
      console.error('Failed to fetch template details:', err);
    }
  };

  const handleEdit = (template: Template) => {
    setEditingTemplate(template);
    setShowDetailModal(false);
    setShowCreateModal(true);
  };

  const handleDelete = async (templateId: number) => {
    const response = await fetch(`/api/templates/${templateId}`, {
      method: 'DELETE',
      credentials: 'include',
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Failed to delete template');
    }

    // Refresh templates
    fetchTemplates();
  };

  const handleUpdateTemplate = async (templateData: any) => {
    if (!editingTemplate) {
      return handleCreateTemplate(templateData);
    }

    const response = await fetch(`/api/templates/${editingTemplate.template_id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(templateData),
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Failed to update template');
    }

    // Refresh templates
    fetchTemplates();
    setEditingTemplate(null);
  };

  const refreshSelectedTemplate = async () => {
    if (!selectedTemplate) return;

    try {
      const response = await fetch(`/api/templates/${selectedTemplate.template_id}`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setSelectedTemplate(data.template);
      }
    } catch (err) {
      console.error('Failed to refresh template:', err);
    }

    // Also refresh the list
    fetchTemplates();
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold">Trial Templates</h1>
            <p className="text-gray-400">
              Browse and share trial configurations across universities
            </p>
          </div>
          {currentUser && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Create Template
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-4 mb-6">
          {/* Search */}
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates..."
              className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Game filter */}
          <select
            value={selectedGameId || ''}
            onChange={(e) => setSelectedGameId(e.target.value ? Number(e.target.value) : null)}
            className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
          >
            <option value="">All Games</option>
            {games.map((game) => (
              <option key={game.game_id} value={game.game_id}>
                {game.game_name}
              </option>
            ))}
          </select>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'popular' | 'recent' | 'most_used')}
            className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
          >
            <option value="popular">Most Popular</option>
            <option value="recent">Most Recent</option>
            <option value="most_used">Most Used</option>
          </select>

          {/* Featured toggle */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showFeaturedOnly}
              onChange={(e) => setShowFeaturedOnly(e.target.checked)}
              className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-gray-300">Featured only</span>
          </label>
        </div>

        {/* Results count */}
        <div className="text-sm text-gray-400 mb-4">
          {totalCount} template{totalCount !== 1 ? 's' : ''} found
        </div>

        {/* Templates grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-gray-400">Loading templates...</div>
          </div>
        ) : error ? (
          <div className="text-center py-12">
            <p className="text-red-400">{error}</p>
            <button
              onClick={fetchTemplates}
              className="mt-4 text-blue-400 hover:text-blue-300"
            >
              Try again
            </button>
          </div>
        ) : templates.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-400">No templates found.</p>
            {currentUser && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="mt-4 text-blue-400 hover:text-blue-300"
              >
                Create the first one!
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {templates.map((template) => (
              <TemplateCard
                key={template.template_id}
                template={template}
                onViewDetails={handleViewDetails}
                onUpvote={handleUpvote}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-8">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1 bg-gray-800 text-gray-300 rounded hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="text-gray-400">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1 bg-gray-800 text-gray-300 rounded hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <CreateTemplateModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setEditingTemplate(null);
        }}
        onSubmit={editingTemplate ? handleUpdateTemplate : handleCreateTemplate}
        games={games}
        initialGameId={editingTemplate?.game_id || selectedGameId || undefined}
        editingTemplate={editingTemplate}
      />

      {/* Detail Modal */}
      <TemplateDetailModal
        template={selectedTemplate}
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        onUpvote={handleUpvote}
        onReport={handleReport}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onUpdate={refreshSelectedTemplate}
        currentUserId={currentUser?.user_id}
      />
    </div>
  );
};

export default TemplateBoardPage;
