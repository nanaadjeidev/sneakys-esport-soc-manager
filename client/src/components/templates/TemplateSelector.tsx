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
  upvote_count: number;
  usage_count: number;
  created_at: string;
  creator_name?: string;
  creator_id?: number;
  has_upvoted?: boolean;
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
      const response = await fetch(
        `/api/templates?game_id=${gameId}&sort=popular&limit=10`,
        { credentials: 'include' }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch templates');
      }

      const data = await response.json();
      setTemplates(data.templates);

      // If there's a pre-selected template, find and set it
      if (selectedTemplateId) {
        const preSelected = data.templates.find(
          (t: Template) => t.template_id === selectedTemplateId
        );
        if (preSelected) {
          setSelectedTemplate(preSelected);
        }
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTemplateSelect = (template: Template) => {
    if (selectedTemplate?.template_id === template.template_id) {
      // Deselect if clicking the same template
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

  const handleUpvote = async (templateId: number) => {
    try {
      const response = await fetch(`/api/templates/${templateId}/upvote`, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        // Refresh templates to update upvote counts
        fetchTemplates();
      }
    } catch (err) {
      console.error('Failed to upvote:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="text-center py-4 text-gray-400">
        Loading templates...
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-4 text-red-400">
        {error}
      </div>
    );
  }

  if (templates.length === 0) {
    return (
      <div className="text-center py-4 text-gray-400">
        No templates available for this game yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-300">
          Use a Template (Optional)
        </h3>
        {selectedTemplate && (
          <button
            onClick={() => {
              setSelectedTemplate(null);
              onSelect(null);
            }}
            className="text-sm text-gray-400 hover:text-white transition-colors"
          >
            Clear selection
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {templates.map((template) => (
          <TemplateCard
            key={template.template_id}
            template={template}
            onSelect={handleTemplateSelect}
            onViewDetails={handleViewDetails}
            onUpvote={handleUpvote}
            isSelectable
            isSelected={selectedTemplate?.template_id === template.template_id}
          />
        ))}
      </div>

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
        onUpvote={handleUpvote}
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
