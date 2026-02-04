import React from 'react';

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
  custom_role_config: RoleConfig;
  is_featured: boolean;
  upvote_count: number;
  usage_count: number;
  created_at: string;
  creator_name?: string;
  creator_id?: number;
  has_upvoted?: boolean;
}

interface TemplateCardProps {
  template: Template;
  onSelect?: (template: Template) => void;
  onUpvote?: (templateId: number) => void;
  onViewDetails?: (template: Template) => void;
  isSelectable?: boolean;
  isSelected?: boolean;
}

const TemplateCard: React.FC<TemplateCardProps> = ({
  template,
  onSelect,
  onUpvote,
  onViewDetails,
  isSelectable = false,
  isSelected = false,
}) => {
  const roleCount = Object.keys(template.custom_role_config || {}).length;
  const totalSlots = Object.values(template.custom_role_config || {}).reduce(
    (sum, role) => sum + (role.count || 0),
    0
  );

  const handleCardClick = () => {
    if (isSelectable && onSelect) {
      onSelect(template);
    } else if (onViewDetails) {
      onViewDetails(template);
    }
  };

  const handleUpvoteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onUpvote) {
      onUpvote(template.template_id);
    }
  };

  return (
    <div
      className={`bg-gray-800 rounded-lg p-4 border transition-all cursor-pointer hover:border-blue-500 ${
        isSelected ? 'border-blue-500 ring-2 ring-blue-500/50' : 'border-gray-700'
      } ${template.is_featured ? 'ring-1 ring-yellow-500/30' : ''}`}
      onClick={handleCardClick}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {template.is_featured && (
              <span className="text-yellow-500 text-sm" title="Featured Template">
                ★
              </span>
            )}
            <h3 className="font-medium text-white truncate">{template.template_name}</h3>
          </div>
          <p className="text-sm text-gray-400">{template.game_name}</p>
        </div>

        {/* Upvote button */}
        <button
          onClick={handleUpvoteClick}
          className={`flex items-center gap-1 px-2 py-1 rounded text-sm transition-colors ${
            template.has_upvoted
              ? 'bg-blue-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          <span className="text-lg leading-none">↑</span>
          <span>{template.upvote_count}</span>
        </button>
      </div>

      {/* Description */}
      {template.template_description && (
        <p className="text-sm text-gray-400 mb-3 line-clamp-2">
          {template.template_description}
        </p>
      )}

      {/* Role summary */}
      <div className="flex flex-wrap gap-1 mb-3">
        {Object.entries(template.custom_role_config || {}).slice(0, 4).map(([role, config]) => (
          <span
            key={role}
            className="px-2 py-0.5 bg-gray-700 rounded text-xs text-gray-300"
          >
            {config.displayName || role} ×{config.count}
          </span>
        ))}
        {roleCount > 4 && (
          <span className="px-2 py-0.5 bg-gray-700 rounded text-xs text-gray-400">
            +{roleCount - 4} more
          </span>
        )}
      </div>

      {/* Footer stats */}
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          {roleCount} role{roleCount !== 1 ? 's' : ''} • {totalSlots} slot{totalSlots !== 1 ? 's' : ''}
        </span>
        <span>{template.usage_count} use{template.usage_count !== 1 ? 's' : ''}</span>
      </div>

      {/* Creator */}
      {template.creator_name && (
        <div className="mt-2 pt-2 border-t border-gray-700 text-xs text-gray-500">
          by {template.creator_name}
        </div>
      )}
    </div>
  );
};

export default TemplateCard;
