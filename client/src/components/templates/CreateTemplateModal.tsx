import React, { useState, useEffect } from 'react';
import CharacterRoleMappingModal from './CharacterRoleMappingModal';
import homeTheme from '../../config/homeTheme';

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

  // Shared inline style helpers to match the app design system
  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    color: 'var(--text-primary)',
  };
  const labelStyle: React.CSSProperties = { color: 'var(--text-secondary)' };
  const mutedStyle: React.CSSProperties = { color: 'var(--text-muted)' };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div
        className="rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)' }}
      >
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
              {editingTemplate ? 'Edit Template' : 'Create Template'}
            </h2>
            <button
              onClick={onClose}
              className="transition-colors"
              style={mutedStyle}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="px-4 py-2 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5' }}>
                {error}
              </div>
            )}

            {/* Template Name */}
            <div>
              <label className="block text-sm font-medium mb-1" style={labelStyle}>
                Template Name *
              </label>
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                style={inputStyle}
                placeholder="e.g., Standard 5v5 Comp"
                maxLength={200}
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium mb-1" style={labelStyle}>
                Description
              </label>
              <textarea
                value={templateDescription}
                onChange={(e) => setTemplateDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                style={inputStyle}
                placeholder="Describe your template configuration..."
                rows={3}
                maxLength={2000}
              />
            </div>

            {/* Game Selection */}
            <div>
              <label className="block text-sm font-medium mb-1" style={labelStyle}>
                Game *
              </label>
              <select
                value={selectedGameId}
                onChange={(e) => setSelectedGameId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                style={inputStyle}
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
                <label className="text-sm font-medium" style={labelStyle}>
                  Team Roles *
                </label>
                {selectedGameId > 0 && (() => {
                  const selectedGame = games.find(g => g.game_id === selectedGameId);
                  const totalSlots = roles.reduce((sum, r) => sum + (r.name.trim() ? r.count : 0), 0);
                  const isOverLimit = selectedGame && totalSlots > selectedGame.max_team_size;
                  return (
                    <span className="text-sm" style={{ color: isOverLimit ? '#f87171' : 'var(--text-muted)' }}>
                      {totalSlots} / {selectedGame?.max_team_size || '?'} slots
                      {selectedGame && selectedGame.default_team_size && selectedGame.default_team_size !== selectedGame.max_team_size && (
                        <span className="ml-1" style={mutedStyle}>
                          (standard: {selectedGame.default_team_size}v{selectedGame.default_team_size})
                        </span>
                      )}
                    </span>
                  );
                })()}
              </div>
              <div className="space-y-3">
                {roles.map((role, index) => (
                  <div key={index} className="rounded-lg p-3 space-y-2" style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
                    {/* Row 1: role name + slot count + delete — wraps naturally on mobile */}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={role.name}
                        onChange={(e) => handleRoleChange(index, 'name', e.target.value)}
                        className="flex-1 min-w-[120px] px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                        style={inputStyle}
                        placeholder="Role name (e.g., Tank)"
                      />
                      <div className="flex items-center gap-1">
                        <span className="text-xs shrink-0" style={mutedStyle}>Slots</span>
                        <input
                          type="number"
                          value={role.count}
                          onChange={(e) => handleRoleChange(index, 'count', Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-14 px-2 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center text-sm"
                          style={inputStyle}
                          min={0}
                          max={10}
                          title="Number of players in this role"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveRole(index)}
                        className="px-2 py-2 transition-colors shrink-0"
                        style={mutedStyle}
                        onMouseEnter={e => (e.currentTarget.style.color = '#f87171')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                        disabled={roles.length === 1}
                        aria-label="Remove role"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    {/* Row 2: optional display name */}
                    <input
                      type="text"
                      value={role.displayName}
                      onChange={(e) => handleRoleChange(index, 'displayName', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                      style={inputStyle}
                      placeholder="Display name override (optional — shown instead of role name)"
                    />
                    {/* Row 3: description */}
                    <input
                      type="text"
                      value={role.description || ''}
                      onChange={(e) => handleRoleChange(index, 'description', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                      style={inputStyle}
                      placeholder="Description shown to applicants (optional)"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleAddRole}
                  className="text-sm transition-colors"
                  style={{ color: homeTheme.accents.primary }}
                >
                  + Add Role
                </button>

                {/* Character Mapping Button */}
                {selectedGameId > 0 && roles.some(r => r.name.trim()) && (
                  <button
                    type="button"
                    onClick={() => setShowMappingModal(true)}
                    className="text-sm px-3 py-1.5 rounded-lg transition-colors flex items-center gap-2"
                    style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                  >
                    <span>🎮</span>
                    Character → Role mapping
                    {Object.keys(characterMappings).length > 0 && (
                      <span className="text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}>
                        ✓
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Character mapping summary */}
              {Object.keys(characterMappings).length > 0 && (
                <div className="mt-3 p-3 rounded-lg text-sm" style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
                  <p className="mb-1" style={labelStyle}>Character mappings configured:</p>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(characterMappings).map(([role, ids]) => (
                      <span key={role} className="px-2 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                        {role}: {ids.length} characters
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Metrics Configuration */}
            <div>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <label className="text-sm font-medium" style={labelStyle}>
                    Scoring Metrics
                  </label>
                  <p className="text-xs mt-0.5" style={mutedStyle}>
                    Categories committee members rate each player on (e.g. Aim, Communication). Leave empty to use a single overall score.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddMetric}
                  className="text-sm shrink-0 ml-3 transition-colors"
                  style={{ color: homeTheme.accents.primary }}
                >
                  + Add
                </button>
              </div>

              {metrics.length === 0 ? (
                <div className="rounded-lg p-4 text-center text-sm" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
                  No scoring metrics — committee will give a single overall score per player.
                </div>
              ) : (
                <div className="space-y-3">
                  {metrics.map((metric, index) => {
                    const availableRoles = roles.filter(r => r.name.trim()).map(r => r.name.trim());
                    return (
                      <div key={metric.id} className="rounded-lg p-3 space-y-3" style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
                        {/* Header row: name + remove */}
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={metric.name}
                            onChange={(e) => handleMetricChange(index, 'name', e.target.value)}
                            className="flex-1 px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm font-medium"
                            style={inputStyle}
                            placeholder="Metric name (e.g., Aim, Game Sense, Communication)"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveMetric(index)}
                            className="px-2 py-2 transition-colors shrink-0"
                            style={mutedStyle}
                            onMouseEnter={e => (e.currentTarget.style.color = '#f87171')}
                            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                            aria-label="Remove metric"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>

                        {/* Description */}
                        <input
                          type="text"
                          value={metric.description}
                          onChange={(e) => handleMetricChange(index, 'description', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                          style={inputStyle}
                          placeholder="Hint shown to committee while scoring (optional)"
                        />

                        {/* Score range + weight */}
                        <div className="flex flex-wrap gap-3">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs" style={mutedStyle}>Score range</span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                value={metric.min_value}
                                onChange={(e) => handleMetricChange(index, 'min_value', Number(e.target.value))}
                                className="w-16 px-2 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center text-sm"
                                style={inputStyle}
                                placeholder="Min"
                              />
                              <span className="text-xs" style={mutedStyle}>to</span>
                              <input
                                type="number"
                                value={metric.max_value}
                                onChange={(e) => handleMetricChange(index, 'max_value', Number(e.target.value))}
                                className="w-16 px-2 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center text-sm"
                                style={inputStyle}
                                placeholder="Max"
                              />
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs" style={mutedStyle}>
                              Weight
                              <span className="ml-1" title="Higher weight = counts more toward the overall score">(?)</span>
                            </span>
                            <input
                              type="number"
                              value={metric.weight}
                              onChange={(e) => handleMetricChange(index, 'weight', Math.max(1, parseInt(e.target.value) || 1))}
                              className="w-16 px-2 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center text-sm"
                              style={inputStyle}
                              min={1}
                              max={10}
                            />
                          </div>
                        </div>

                        {/* Role applicability */}
                        {availableRoles.length > 0 && (
                          <div>
                            <p className="text-xs mb-1.5" style={mutedStyle}>
                              Only show for roles{' '}
                              <span style={{ opacity: 0.6 }}>(leave all unchecked to apply to every role)</span>
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {availableRoles.map(roleName => (
                                <label key={roleName} className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={metric.roles.includes(roleName)}
                                    onChange={() => handleMetricRoleToggle(index, roleName)}
                                    className="w-3.5 h-3.5 rounded"
                                    style={{ accentColor: homeTheme.accents.primary }}
                                  />
                                  <span className="text-xs" style={labelStyle}>{roleName}</span>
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
            <div className="flex justify-end gap-3 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg transition-colors text-sm"
                style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg transition-colors text-sm font-medium text-white disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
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
