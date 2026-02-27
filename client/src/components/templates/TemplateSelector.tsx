import React, { useState, useEffect } from 'react';
import TemplateCard from './TemplateCard';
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
  is_featured: boolean;
  is_official?: boolean;
  upvote_count: number;
  usage_count: number;
  created_at: string;
  creator_name?: string;
  creator_id?: number;
  has_favourited?: boolean;
}

interface TemplateSelectorProps {
  gameId: number;
  onSelect: (template: Template | null) => void;
  selectedTemplateId?: number | null;
}

const TemplateSelector: React.FC<TemplateSelectorProps> = ({
  gameId,
  onSelect,
  selectedTemplateId,
}) => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [officialTemplates, setOfficialTemplates] = useState<Template[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [detailTemplate, setDetailTemplate] = useState<Template | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  useEffect(() => {
    if (gameId) {
      fetchTemplates();
    }
  }, [gameId]);

  const fetchTemplates = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const [regularRes, officialRes] = await Promise.all([
        fetch(`/api/templates?game_id=${gameId}&sort=popular&limit=10`, { credentials: 'include' }),
        fetch(`/api/templates/official?game_id=${gameId}`, { credentials: 'include' }),
      ]);

      if (!regularRes.ok) throw new Error('Failed to fetch templates');

      const regularData = await regularRes.json();
      const officialData = officialRes.ok ? await officialRes.json() : { templates: [] };

      // Sort regular templates: favourited first
      const sorted = [...regularData.templates].sort((a, b) => {
        if (a.has_favourited && !b.has_favourited) return -1;
        if (!a.has_favourited && b.has_favourited) return 1;
        return 0;
      });

      setTemplates(sorted);
      setOfficialTemplates(officialData.templates || []);

      // If there's a pre-selected template, find and set it
      if (selectedTemplateId) {
        const all = [...(officialData.templates || []), ...regularData.templates];
        const preSelected = all.find((t: Template) => t.template_id === selectedTemplateId);
        if (preSelected) setSelectedTemplate(preSelected);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTemplateSelect = (template: Template) => {
    if (selectedTemplate?.template_id === template.template_id) {
      setSelectedTemplate(null);
      onSelect(null);
    } else {
      setSelectedTemplate(template);
      onSelect(template);
    }
  };

  const handleViewDetails = (template: Template) => {
    setDetailTemplate(template);
    setShowDetailModal(true);
  };

  const handleFavourite = async (templateId: number) => {
    try {
      const response = await fetch(`/api/templates/${templateId}/favourite`, {
        method: 'POST',
        credentials: 'include',
      });
      if (response.ok) fetchTemplates();
    } catch (err) {
      console.error('Failed to toggle favourite:', err);
    }
  };

  if (isLoading) {
    return <div className="text-center py-4 text-gray-400">Loading templates...</div>;
  }

  if (error) {
    return <div className="text-center py-4 text-red-400">{error}</div>;
  }

  const hasFavourites = templates.some(t => t.has_favourited);
  const favourites = templates.filter(t => t.has_favourited);
  const officialIds = new Set(officialTemplates.map(t => t.template_id));
  const others = templates.filter(t => !t.has_favourited && !officialIds.has(t.template_id));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-300">Use a Template (Optional)</h3>
        {selectedTemplate && (
          <button
            onClick={() => { setSelectedTemplate(null); onSelect(null); }}
            className="text-sm text-gray-400 hover:text-white transition-colors"
          >
            Clear selection
          </button>
        )}
      </div>

      {officialTemplates.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-2">Official Templates</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {officialTemplates.map((template) => (
              <TemplateCard
                key={template.template_id}
                template={template}
                onSelect={handleTemplateSelect}
                onViewDetails={handleViewDetails}
                onFavourite={handleFavourite}
                isSelectable
                isSelected={selectedTemplate?.template_id === template.template_id}
              />
            ))}
          </div>
        </div>
      )}

      {hasFavourites && (
        <div>
          <p className="text-xs font-semibold text-yellow-400 uppercase tracking-wider mb-2">Your Favourites</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {favourites.map((template) => (
              <TemplateCard
                key={template.template_id}
                template={template}
                onSelect={handleTemplateSelect}
                onViewDetails={handleViewDetails}
                onFavourite={handleFavourite}
                isSelectable
                isSelected={selectedTemplate?.template_id === template.template_id}
              />
            ))}
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div>
          {(hasFavourites || officialTemplates.length > 0) && (
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">All Templates</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {others.map((template) => (
              <TemplateCard
                key={template.template_id}
                template={template}
                onSelect={handleTemplateSelect}
                onViewDetails={handleViewDetails}
                onFavourite={handleFavourite}
                isSelectable
                isSelected={selectedTemplate?.template_id === template.template_id}
              />
            ))}
          </div>
        </div>
      )}

      {templates.length === 0 && officialTemplates.length === 0 && (
        <div className="text-center py-4 text-gray-400">No templates available for this game yet.</div>
      )}

      {selectedTemplate && (
        <div className="p-3 bg-blue-900/30 border border-blue-700 rounded">
          <p className="text-sm text-blue-300">
            Template selected: <strong>{selectedTemplate.template_name}</strong>
          </p>
          <p className="text-xs text-blue-400 mt-1">
            Role configuration will be pre-filled from this template.
          </p>
        </div>
      )}

      <TemplateDetailModal
        template={detailTemplate}
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        onFavourite={handleFavourite}
        onUseTemplate={(t) => {
          handleTemplateSelect(t);
          setShowDetailModal(false);
        }}
        canUse
      />
    </div>
  );
};

export default TemplateSelector;
