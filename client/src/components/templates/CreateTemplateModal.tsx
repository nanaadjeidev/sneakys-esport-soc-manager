import React, { useState, useEffect } from 'react';
import CharacterRoleMappingModal from './CharacterRoleMappingModal';

interface CharacterRoleMappings {
  [roleName: string]: number[];
}

interface Game {
  game_id: number;
  game_name: string;
  default_team_size: number;
  max_team_size: number;
}

interface RoleConfig {
  name: string;
  displayName: string;
  count: number;
  description?: string;
}

interface MetricConfig {
  id: string;
  name: string;
  description: string;
  roles: string[];
  weight: number;
  type: 'number';
  min_value: number;
  max_value: number;
}

interface EditableTemplate {
  template_id: number;
  template_name: string;
  template_description?: string;
  game_id: number;
  custom_role_config: { [key: string]: { count: number; displayName?: string; description?: string } };
  character_role_mappings?: CharacterRoleMappings;
  settings?: { version?: number; metrics?: MetricConfig[]; [key: string]: unknown };
}

interface CreateTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (templateData: TemplateFormData) => Promise<void>;
  games: Game[];
  initialGameId?: number;
  editingTemplate?: EditableTemplate | null;
}

interface TemplateFormData {
  template_name: string;
  template_description: string;
  game_id: number;
  custom_role_config: { [key: string]: { count: number; displayName?: string; description?: string } };
  character_role_mappings?: CharacterRoleMappings;
  settings?: { version: number; metrics: MetricConfig[] };
}

const CreateTemplateModal: React.FC<CreateTemplateModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  games,
  initialGameId,
  editingTemplate,
}) => {
  const [templateName, setTemplateName] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [selectedGameId, setSelectedGameId] = useState<number>(initialGameId || 0);
  const [roles, setRoles] = useState<RoleConfig[]>([{ name: '', displayName: '', count: 1 }]);
  const [metrics, setMetrics] = useState<MetricConfig[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [characterMappings, setCharacterMappings] = useState<CharacterRoleMappings>({});
  const [showMappingModal, setShowMappingModal] = useState(false);

  useEffect(() => {
    if (initialGameId && !editingTemplate) {
      setSelectedGameId(initialGameId);
    }
  }, [initialGameId, editingTemplate]);

  // Reset form when modal opens or populate when editing
  useEffect(() => {
    if (isOpen) {
      if (editingTemplate) {
        // Populate form with existing template data
        setTemplateName(editingTemplate.template_name);
        setTemplateDescription(editingTemplate.template_description || '');
        setSelectedGameId(editingTemplate.game_id);

        // Convert custom_role_config to roles array
        const existingRoles = Object.entries(editingTemplate.custom_role_config).map(
          ([name, config]) => ({
            name,
            displayName: config.displayName || '',
            count: config.count,
            description: config.description || '',
          })
        );
        setRoles(existingRoles.length > 0 ? existingRoles : [{ name: '', displayName: '', count: 1, description: '' }]);

        setCharacterMappings(editingTemplate.character_role_mappings || {});
        setMetrics((editingTemplate.settings?.metrics || []).map(m => ({
          ...m,
          description: m.description || '',
          roles: m.roles || [],
          weight: m.weight ?? 1,
          min_value: m.min_value ?? 1,
          max_value: m.max_value ?? 10,
        })));
        setError(null);
      } else {
        // Reset form for new template
        setTemplateName('');
        setTemplateDescription('');
        setSelectedGameId(initialGameId || 0);
        setRoles([{ name: '', displayName: '', count: 1, description: '' }]);
        setMetrics([]);
        setError(null);
        setCharacterMappings({});
      }
    }
  }, [isOpen, initialGameId, editingTemplate]);

  const handleAddRole = () => {
    setRoles([...roles, { name: '', displayName: '', count: 1, description: '' }]);
  };

  const handleRemoveRole = (index: number) => {
    if (roles.length > 1) {
      setRoles(roles.filter((_, i) => i !== index));
    }
  };

  const handleRoleChange = (index: number, field: keyof RoleConfig, value: string | number) => {
    const newRoles = [...roles];
    newRoles[index] = { ...newRoles[index], [field]: value };
    setRoles(newRoles);
  };

  const handleAddMetric = () => {
    setMetrics([...metrics, {
      id: `metric_${Date.now()}`,
      name: '',
      description: '',
      roles: [],
      weight: 1,
      type: 'number',
      min_value: 1,
      max_value: 10,
    }]);
  };

  const handleRemoveMetric = (index: number) => {
    setMetrics(metrics.filter((_, i) => i !== index));
  };

  const handleMetricChange = (index: number, field: keyof MetricConfig, value: unknown) => {
    const updated = [...metrics];
    updated[index] = { ...updated[index], [field]: value };
    setMetrics(updated);
  };

  const handleMetricRoleToggle = (metricIndex: number, roleName: string) => {
    const updated = [...metrics];
    const current = updated[metricIndex].roles;
    updated[metricIndex] = {
      ...updated[metricIndex],
      roles: current.includes(roleName)
        ? current.filter(r => r !== roleName)
        : [...current, roleName],
    };
    setMetrics(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (!templateName.trim()) {
      setError('Template name is required');
      return;
    }

    if (templateName.trim().length < 3) {
      setError('Template name must be at least 3 characters');
      return;
    }

    if (!selectedGameId) {
      setError('Please select a game');
      return;
    }

    const validRoles = roles.filter(r => r.name.trim());
    if (validRoles.length === 0) {
      setError('At least one role is required');
      return;
    }

    // Check total slots don't exceed game's max team size (zero-count roles are preference-only, skip them)
    const selectedGame = games.find(g => g.game_id === selectedGameId);
    const totalSlots = validRoles.reduce((sum, r) => sum + r.count, 0);
    if (selectedGame && totalSlots > selectedGame.max_team_size) {
      setError(`Total players (${totalSlots}) exceeds max team size for ${selectedGame.game_name} (${selectedGame.max_team_size})`);
      return;
    }

    // Validate metrics
    const validMetrics = metrics.filter(m => m.name.trim());
    for (const metric of validMetrics) {
      if (metric.min_value >= metric.max_value) {
        setError(`Metric "${metric.name}": min value must be less than max value`);
        return;
      }
    }

    // Build role config
    const customRoleConfig: { [key: string]: { count: number; displayName?: string; description?: string } } = {};
    for (const role of validRoles) {
      const roleName = role.name.trim();
      customRoleConfig[roleName] = {
        count: role.count,
        ...(role.displayName.trim() && { displayName: role.displayName.trim() }),
        ...(role.description?.trim() && { description: role.description.trim() }),
      };
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        template_name: templateName.trim(),
        template_description: templateDescription.trim(),
        game_id: selectedGameId,
        custom_role_config: customRoleConfig,
        character_role_mappings: Object.keys(characterMappings).length > 0 ? characterMappings : undefined,
        settings: {
          version: 1,
          metrics: validMetrics.map(m => ({
            ...m,
            name: m.name.trim(),
            description: m.description.trim(),
          })),
        },
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (editingTemplate ? 'Failed to update template' : 'Failed to create template'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Get role config object for the mapping modal
  const getRoleConfigForModal = () => {
    const config: { [key: string]: { count: number; displayName?: string } } = {};
    roles.filter(r => r.name.trim()).forEach(role => {
      config[role.name.trim()] = {
        count: role.count,
        ...(role.displayName.trim() && { displayName: role.displayName.trim() }),
      };
    });
    return config;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-white">
              {editingTemplate ? 'Edit Template' : 'Create Template'}
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white transition-colors"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-red-900/50 border border-red-700 text-red-200 px-4 py-2 rounded">
                {error}
              </div>
            )}

            {/* Template Name */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Template Name *
              </label>
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
                placeholder="e.g., Standard 5v5 Comp"
                maxLength={200}
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Description
              </label>
              <textarea
                value={templateDescription}
                onChange={(e) => setTemplateDescription(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 resize-none"
                placeholder="Describe your template configuration..."
                rows={3}
                maxLength={2000}
              />
            </div>

            {/* Game Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Game *
              </label>
              <select
                value={selectedGameId}
                onChange={(e) => setSelectedGameId(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-blue-500"
              >
                <option value={0}>Select a game</option>
                {games.map((game) => (
                  <option key={game.game_id} value={game.game_id}>
                    {game.game_name}
                  </option>
                ))}
              </select>
            </div>

            {/* Role Configuration */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-300">
                  Team Roles *
                </label>
                {selectedGameId > 0 && (() => {
                  const selectedGame = games.find(g => g.game_id === selectedGameId);
                  const totalSlots = roles.reduce((sum, r) => sum + (r.name.trim() ? r.count : 0), 0);
                  const isOverLimit = selectedGame && totalSlots > selectedGame.max_team_size;
                  return (
                    <span className={`text-sm ${isOverLimit ? 'text-red-400' : 'text-gray-400'}`}>
                      {totalSlots} / {selectedGame?.max_team_size || '?'} max
                      {selectedGame && selectedGame.default_team_size !== selectedGame.max_team_size && (
                        <span className="text-gray-500 ml-1">
                          (default: {selectedGame.default_team_size}v{selectedGame.default_team_size})
                        </span>
                      )}
                    </span>
                  );
                })()}
              </div>
              <div className="space-y-3">
                {roles.map((role, index) => (
                  <div key={index} className="rounded-lg border border-gray-600 p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={role.name}
                        onChange={(e) => handleRoleChange(index, 'name', e.target.value)}
                        className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
                        placeholder="Role name (e.g., Duelist)"
                      />
                      <input
                        type="text"
                        value={role.displayName}
                        onChange={(e) => handleRoleChange(index, 'displayName', e.target.value)}
                        className="w-24 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
                        placeholder="Display"
                        title="Display name (optional)"
                      />
                      <input
                        type="number"
                        value={role.count}
                        onChange={(e) => handleRoleChange(index, 'count', Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-16 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-blue-500 text-center"
                        min={0}
                        max={10}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveRole(index)}
                        className="px-2 py-2 text-gray-400 hover:text-red-400 transition-colors"
                        disabled={roles.length === 1}
                        aria-label="Remove role"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={role.description || ''}
                      onChange={(e) => handleRoleChange(index, 'description', e.target.value)}
                      className="w-full px-3 py-1.5 bg-gray-700 border border-gray-600 rounded text-sm text-gray-300 placeholder-gray-500 focus:outline-none focus:border-blue-500"
                      placeholder="Role description shown to applicants (optional)"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleAddRole}
                  className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
                >
                  + Add Role
                </button>

                {/* Character Mapping Button */}
                {selectedGameId > 0 && roles.some(r => r.name.trim()) && (
                  <button
                    type="button"
                    onClick={() => setShowMappingModal(true)}
                    className="text-sm px-3 py-1.5 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 transition-colors flex items-center gap-2"
                  >
                    <span>🎮</span>
                    Configure Characters
                    {Object.keys(characterMappings).length > 0 && (
                      <span className="bg-blue-600 text-white text-xs px-1.5 py-0.5 rounded">
                        ✓
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Character mapping summary */}
              {Object.keys(characterMappings).length > 0 && (
                <div className="mt-3 p-3 bg-gray-700/50 rounded text-sm">
                  <p className="text-gray-300 mb-1">Character mappings configured:</p>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(characterMappings).map(([role, ids]) => (
                      <span key={role} className="px-2 py-0.5 bg-gray-600 rounded text-gray-300 text-xs">
                        {role}: {ids.length}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Metrics Configuration */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="text-sm font-medium text-gray-300">
                    Scoring Metrics
                  </label>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Criteria committee members score players on during the trial
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddMetric}
                  className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
                >
                  + Add Metric
                </button>
              </div>

              {metrics.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-600 p-4 text-center text-gray-500 text-sm">
                  No metrics configured. Add metrics to score players during the trial.
                </div>
              ) : (
                <div className="space-y-3">
                  {metrics.map((metric, index) => {
                    const availableRoles = roles.filter(r => r.name.trim()).map(r => r.name.trim());
                    return (
                      <div key={metric.id} className="rounded-lg border border-gray-600 p-3 space-y-2">
                        {/* Row 1: name, weight, min–max, remove */}
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={metric.name}
                            onChange={(e) => handleMetricChange(index, 'name', e.target.value)}
                            className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 text-sm"
                            placeholder="Metric name (e.g., Aim, Communication)"
                          />
                          <div className="flex items-center gap-1 text-gray-400 text-xs shrink-0">
                            <span title="Weight (relative importance)">Wt</span>
                            <input
                              type="number"
                              value={metric.weight}
                              onChange={(e) => handleMetricChange(index, 'weight', Math.max(1, parseInt(e.target.value) || 1))}
                              className="w-12 px-1.5 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-blue-500 text-center text-sm"
                              min={1}
                              max={10}
                              title="Weight (relative importance of this metric vs others)"
                            />
                          </div>
                          <div className="flex items-center gap-1 text-gray-400 text-xs shrink-0">
                            <input
                              type="number"
                              value={metric.min_value}
                              onChange={(e) => handleMetricChange(index, 'min_value', Number(e.target.value))}
                              className="w-14 px-2 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-blue-500 text-center text-sm"
                              title="Minimum value"
                            />
                            <span>–</span>
                            <input
                              type="number"
                              value={metric.max_value}
                              onChange={(e) => handleMetricChange(index, 'max_value', Number(e.target.value))}
                              className="w-14 px-2 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-blue-500 text-center text-sm"
                              title="Maximum value"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveMetric(index)}
                            className="px-2 py-2 text-gray-400 hover:text-red-400 transition-colors"
                            aria-label="Remove metric"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>

                        {/* Row 2: description */}
                        <input
                          type="text"
                          value={metric.description}
                          onChange={(e) => handleMetricChange(index, 'description', e.target.value)}
                          className="w-full px-3 py-1.5 bg-gray-700 border border-gray-600 rounded text-sm text-gray-300 placeholder-gray-500 focus:outline-none focus:border-blue-500"
                          placeholder="Description shown to committee during scoring (optional)"
                        />

                        {/* Row 3: role applicability */}
                        {availableRoles.length > 0 && (
                          <div>
                            <p className="text-xs text-gray-500 mb-1">
                              Applies to roles{' '}
                              <span className="text-gray-600">(leave empty for all roles)</span>
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {availableRoles.map(roleName => (
                                <label key={roleName} className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={metric.roles.includes(roleName)}
                                    onChange={() => handleMetricRoleToggle(index, roleName)}
                                    className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 text-blue-600 focus:ring-blue-500"
                                  />
                                  <span className="text-xs text-gray-300">{roleName}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t border-gray-700">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-gray-700 text-gray-300 rounded hover:bg-gray-600 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting
                  ? (editingTemplate ? 'Saving...' : 'Creating...')
                  : (editingTemplate ? 'Save Changes' : 'Create Template')}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Character Role Mapping Modal */}
      {selectedGameId > 0 && (
        <CharacterRoleMappingModal
          isOpen={showMappingModal}
          onClose={() => setShowMappingModal(false)}
          onSave={setCharacterMappings}
          gameId={selectedGameId}
          gameName={games.find(g => g.game_id === selectedGameId)?.game_name || ''}
          roleConfig={getRoleConfigForModal()}
          initialMappings={characterMappings}
        />
      )}
    </div>
  );
};

export default CreateTemplateModal;
