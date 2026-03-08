import React, { useState, useEffect } from 'react';
import CharacterRoleMappingModal from './CharacterRoleMappingModal';

interface RoleConfig {
  [roleName: string]: {
    count: number;
    displayName?: string;
  };
}

interface Character {
  character_id: number;
  character_name: string;
  icon_url?: string;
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
  is_official?: boolean;
  upvote_count: number;
  usage_count: number;
  created_at: string;
  updated_at?: string;
  creator_name?: string;
  creator_display_name?: string;
  creator_id?: number;
  has_favourited?: boolean;
}

interface TemplateDetailModalProps {
  template: Template | null;
  isOpen: boolean;
  onClose: () => void;
  onFavourite?: (templateId: number) => void;
  onUseTemplate?: (template: Template) => void;
  onReport?: (templateId: number, reason: string, description?: string) => void;
  onEdit?: (template: Template) => void;
  onDelete?: (templateId: number) => Promise<void>;
  onUpdate?: () => void;
  canUse?: boolean;
  currentUserId?: number;
}

const TemplateDetailModal: React.FC<TemplateDetailModalProps> = ({
  template,
  isOpen,
  onClose,
  onFavourite,
  onUseTemplate,
  onReport,
  onEdit,
  onDelete,
  onUpdate,
  canUse = false,
  currentUserId,
}) => {
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [isReporting, setIsReporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [isEditingMappings, setIsEditingMappings] = useState(false);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loadingCharacters, setLoadingCharacters] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Fetch characters when modal opens
  useEffect(() => {
    if (isOpen && template?.game_id && template.character_role_mappings) {
      fetchCharacters();
    }
  }, [isOpen, template?.game_id]);

  const fetchCharacters = async () => {
    if (!template) return;
    setLoadingCharacters(true);
    try {
      const response = await fetch(`/api/trials/games/${template.game_id}/characters`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setCharacters(data.characters || []);
      }
    } catch (err) {
      // Non-critical — character names will fall back to IDs
    } finally {
      setLoadingCharacters(false);
    }
  };

  if (!isOpen || !template) return null;

  const totalSlots = Object.values(template.custom_role_config || {}).reduce(
    (sum, role) => sum + (role.count || 0),
    0
  );

  const handleReportSubmit = async () => {
    if (!reportReason || !onReport) return;

    setIsReporting(true);
    try {
      await onReport(template.template_id, reportReason, reportDescription);
      setShowReportForm(false);
      setReportReason('');
      setReportDescription('');
    } catch (err) {
      // Error handled by parent
    } finally {
      setIsReporting(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;

    setIsDeleting(true);
    try {
      await onDelete(template.template_id);
      onClose();
    } catch (err) {
      // Error handled by parent
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleSaveMappings = async (mappings: { [role: string]: number[] }) => {
    try {
      const response = await fetch(`/api/templates/${template.template_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ character_role_mappings: mappings }),
      });

      if (!response.ok) {
        throw new Error('Failed to save mappings');
      }

      // Refresh template data
      onUpdate?.();
      setShowMappingModal(false);
    } catch (err) {
      // Error handled silently — user sees no change
    }
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const response = await fetch(`/api/templates/${template.template_id}/export`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to download template');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${template.template_name}.trial-template.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err) {
      // Non-critical — silently fail; user still has other actions available
    } finally {
      setIsDownloading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const getCharacterName = (characterId: number): string => {
    const char = characters.find(c => c.character_id === characterId);
    return char?.character_name || `Character ${characterId}`;
  };

  const isOwner = currentUserId && template.creator_id === currentUserId;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          {/* Header */}
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                {template.is_featured && (
                  <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" className="text-yellow-500" aria-label="Featured">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                )}
                <h2 className="text-xl font-semibold text-white">{template.template_name}</h2>
              </div>
              <p className="text-gray-400">{template.game_name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white transition-colors"
              aria-label="Close"
            >
              <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Stats bar */}
          <div className="flex items-center gap-4 mb-4 pb-4 border-b border-gray-700">
            <button
              onClick={() => onFavourite?.(template.template_id)}
              className={`flex items-center gap-1 px-3 py-1.5 rounded transition-colors ${
                template.has_favourited
                  ? 'bg-yellow-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
              title={template.has_favourited ? 'Remove from favourites' : 'Add to favourites'}
            >
              <svg viewBox="0 0 24 24" width={14} height={14} fill={template.has_favourited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}>
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              <span>{template.upvote_count} favourite{template.upvote_count !== 1 ? 's' : ''}</span>
            </button>
            <span className="text-gray-400">
              {template.usage_count} use{template.usage_count !== 1 ? 's' : ''}
            </span>
            <span className="text-gray-500 text-sm">
              Created {formatDate(template.created_at)}
            </span>
          </div>

          {/* Description */}
          {template.template_description && (
            <div className="mb-6">
              <h3 className="text-sm font-medium text-gray-300 mb-2">Description</h3>
              <p className="text-gray-400 whitespace-pre-wrap">{template.template_description}</p>
            </div>
          )}

          {/* Role Configuration */}
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-300 mb-2">
              Team Composition ({totalSlots} players)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(template.custom_role_config || {}).map(([role, config]) => (
                <div
                  key={role}
                  className="flex items-center justify-between px-3 py-2 bg-gray-700 rounded"
                >
                  <span className="text-white">{config.displayName || role}</span>
                  <span className="text-gray-400">×{config.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Character-Role Mappings */}
          {template.character_role_mappings && Object.keys(template.character_role_mappings).length > 0 && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-gray-300">
                  Character-Role Mappings
                </h3>
                {isOwner && (
                  <button
                    onClick={() => {
                      setIsEditingMappings(true);
                      setShowMappingModal(true);
                    }}
                    className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
                  >
                    Edit
                  </button>
                )}
              </div>
              <div className="space-y-3">
                {Object.entries(template.character_role_mappings).map(([role, characterIds]) => (
                  <div key={role} className="bg-gray-700/50 rounded p-3">
                    <p className="text-sm font-medium text-white mb-2">
                      {template.custom_role_config[role]?.displayName || role}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {loadingCharacters ? (
                        <span className="text-gray-500 text-xs">Loading...</span>
                      ) : (
                        characterIds.map(id => (
                          <span
                            key={id}
                            className="px-2 py-0.5 bg-gray-600 rounded text-xs text-gray-300"
                          >
                            {getCharacterName(id)}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Character Mappings button for owner if none exist */}
          {isOwner && (!template.character_role_mappings || Object.keys(template.character_role_mappings).length === 0) && (
            <div className="mb-6">
              <button
                onClick={() => {
                  setIsEditingMappings(true);
                  setShowMappingModal(true);
                }}
                className="w-full px-4 py-3 bg-gray-700/50 border border-dashed border-gray-600 rounded-lg text-gray-400 hover:text-gray-300 hover:border-gray-500 transition-colors"
              >
                + Add Character-Role Mappings
              </button>
            </div>
          )}

          {/* Custom Fields (if any) */}
          {template.custom_fields && template.custom_fields.length > 0 && (
            <div className="mb-6">
              <h3 className="text-sm font-medium text-gray-300 mb-2">
                Sign-up Fields ({template.custom_fields.length})
              </h3>
              <div className="space-y-2">
                {template.custom_fields.map((field: any, index: number) => (
                  <div
                    key={index}
                    className="px-3 py-2 bg-gray-700 rounded text-sm"
                  >
                    <span className="text-white">{field.label || field.name}</span>
                    <span className="text-gray-500 ml-2">({field.type})</span>
                    {field.required && (
                      <span className="text-red-400 ml-1">*</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Creator info */}
          <div className="mb-6 text-sm text-gray-500">
            Created by{' '}
            <span className="text-gray-300">
              {template.creator_display_name || template.creator_name || 'Unknown'}
            </span>
          </div>

          {/* Owner Actions */}
          {isOwner && (
            <div className="mb-4 p-4 bg-gray-700/30 rounded-lg">
              <h4 className="text-sm font-medium text-gray-300 mb-3">Template Owner Actions</h4>
              <div className="flex gap-3">
                {onEdit && (
                  <button
                    onClick={() => onEdit(template)}
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors text-sm"
                  >
                    Edit Template
                  </button>
                )}
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="px-4 py-2 bg-red-600/20 text-red-400 rounded hover:bg-red-600/30 transition-colors text-sm"
                >
                  Delete Template
                </button>
              </div>
            </div>
          )}

          {/* Delete Confirmation */}
          {showDeleteConfirm && (
            <div className="mb-4 p-4 bg-red-900/30 border border-red-700 rounded-lg">
              <p className="text-red-200 mb-3">
                Are you sure you want to delete this template? This action cannot be undone.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-4 py-2 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 transition-colors text-sm"
                  disabled={isDeleting}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors text-sm disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting...' : 'Yes, Delete'}
                </button>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-gray-700">
            <div>
              {!isOwner && onReport && (
                <button
                  onClick={() => setShowReportForm(true)}
                  className="text-sm text-gray-500 hover:text-red-400 transition-colors"
                >
                  Report template
                </button>
              )}
            </div>
            <div className="flex gap-3 flex-wrap justify-end">
              <button
                onClick={handleDownload}
                disabled={isDownloading}
                className="flex items-center gap-2 px-4 py-2 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 transition-colors disabled:opacity-50 min-h-[44px]"
                title="Download template as JSON file"
              >
                <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                {isDownloading ? 'Downloading...' : 'Download'}
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 transition-colors min-h-[44px]"
              >
                Close
              </button>
              {canUse && onUseTemplate && (
                <button
                  onClick={() => onUseTemplate(template)}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors min-h-[44px]"
                >
                  Use Template
                </button>
              )}
            </div>
          </div>

          {/* Report Form */}
          {showReportForm && (
            <div className="mt-4 p-4 bg-gray-900 rounded-lg">
              <h4 className="text-sm font-medium text-gray-300 mb-3">Report Template</h4>
              <div className="space-y-3">
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Select a reason</option>
                  <option value="offensive">Offensive content</option>
                  <option value="spam">Spam</option>
                  <option value="misleading">Misleading information</option>
                  <option value="other">Other</option>
                </select>
                <textarea
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 resize-none"
                  placeholder="Additional details (optional)"
                  rows={2}
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setShowReportForm(false);
                      setReportReason('');
                      setReportDescription('');
                    }}
                    className="px-3 py-1.5 text-sm text-gray-400 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleReportSubmit}
                    disabled={!reportReason || isReporting}
                    className="px-3 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isReporting ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Character Role Mapping Modal */}
      {showMappingModal && (
        <CharacterRoleMappingModal
          isOpen={showMappingModal}
          onClose={() => {
            setShowMappingModal(false);
            setIsEditingMappings(false);
          }}
          onSave={handleSaveMappings}
          gameId={template.game_id}
          gameName={template.game_name}
          roleConfig={template.custom_role_config}
          initialMappings={template.character_role_mappings}
        />
      )}
    </div>
  );
};

export default TemplateDetailModal;
