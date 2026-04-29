import React, { useState, useEffect } from 'react';
import CharacterRoleMappingModal from './CharacterRoleMappingModal';
import { GameSelect } from '../shared/GameBadge';
import homeTheme from '../../config/homeTheme';
import type { CustomField } from '../../services/templatesService';

interface CharacterRoleMappings {
  [roleName: string]: number[];
}

interface Game {
  game_id: number;
  game_name: string;
  image_url?: string | null;
  default_team_size: number;
  max_team_size: number;
}

interface RoleConfig {
  name: string;
  count: number;
  description?: string;
  strictness: number;
}

interface MetricConfig {
  id: string;
  name: string;
  description: string;
  roles: string[];
  weight: number;
  type: 'number';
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
  custom_role_config: { [key: string]: { count: number; displayName?: string; description?: string; strictness?: number } };
  custom_fields?: CustomField[];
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
  const [roles, setRoles] = useState<RoleConfig[]>([{ name: '', count: 1, strictness: 0 }]);
  const [metrics, setMetrics] = useState<MetricConfig[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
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
            count: config.count,
            description: config.description || '',
            strictness: (config as { count: number; description?: string; strictness?: number }).strictness ?? 0,
          })
        );
        setRoles(existingRoles.length > 0 ? existingRoles : [{ name: '', count: 1, description: '', strictness: 0 }]);

        setCharacterMappings(editingTemplate.character_role_mappings || {});
        setCustomFields((editingTemplate as unknown as { custom_fields?: CustomField[] }).custom_fields || []);
        setMetrics((editingTemplate.settings?.metrics || []).map(m => ({
          id: m.id,
          name: m.name,
          description: m.description || '',
          roles: m.roles || [],
          weight: m.weight ?? 1,
          type: 'number' as const,
        })));
        setError(null);
      } else {
        // Reset form for new template
        setTemplateName('');
        setTemplateDescription('');
        setSelectedGameId(initialGameId || 0);
        setRoles([{ name: '', count: 1, description: '', strictness: 0 }]);
        setMetrics([]);
        setError(null);
        setCharacterMappings({});
        setCustomFields([]);
      }
    }
  }, [isOpen, initialGameId, editingTemplate]);

  const handleAddRole = () => {
    setRoles([...roles, { name: '', count: 1, description: '', strictness: 0 }]);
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

  // Question handlers
  const handleAddQuestion = () => {
    setCustomFields([...customFields, {
      field_id: `field_${Date.now()}`,
      label: '',
      type: 'text',
      required: false,
      options: [],
    }]);
  };

  const handleUpdateQuestion = (index: number, updates: Partial<CustomField>) => {
    const updated = [...customFields];
    updated[index] = { ...updated[index], ...updates };
    if (updates.type && updates.type !== 'select') {
      updated[index].options = [];
    }
    setCustomFields(updated);
  };

  const handleRemoveQuestion = (index: number) => {
    setCustomFields(customFields.filter((_, i) => i !== index));
  };

  const handleAddOption = (fieldIndex: number) => {
    const updated = [...customFields];
    updated[fieldIndex] = { ...updated[fieldIndex], options: [...(updated[fieldIndex].options || []), ''] };
    setCustomFields(updated);
  };

  const handleUpdateOption = (fieldIndex: number, optionIndex: number, value: string) => {
    const updated = [...customFields];
    const opts = [...(updated[fieldIndex].options || [])];
    opts[optionIndex] = value;
    updated[fieldIndex] = { ...updated[fieldIndex], options: opts };
    setCustomFields(updated);
  };

  const handleRemoveOption = (fieldIndex: number, optionIndex: number) => {
    const updated = [...customFields];
    updated[fieldIndex] = { ...updated[fieldIndex], options: (updated[fieldIndex].options || []).filter((_, i) => i !== optionIndex) };
    setCustomFields(updated);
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

    const validMetrics = metrics.filter(m => m.name.trim());

    // Build role config
    const customRoleConfig: { [key: string]: { count: number; description?: string; strictness?: number } } = {};
    for (const role of validRoles) {
      const roleName = role.name.trim();
      customRoleConfig[roleName] = {
        count: role.count,
        strictness: role.strictness,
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
        custom_fields: customFields.length > 0 ? customFields : undefined,
        character_role_mappings: Object.keys(characterMappings).length > 0 ? characterMappings : undefined,
        settings: {
          version: 1,
          metrics: validMetrics.map(m => ({
            id: m.id,
            name: m.name.trim(),
            description: m.description.trim(),
            roles: m.roles,
            weight: m.weight,
            type: m.type,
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
    const config: { [key: string]: { count: number } } = {};
    roles.filter(r => r.name.trim()).forEach(role => {
      config[role.name.trim()] = { count: role.count };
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
              <GameSelect
                games={games}
                value={selectedGameId || ''}
                onChange={(id) => setSelectedGameId(id ? Number(id) : 0)}
                placeholder="Select a game…"
                style={{
                  '--gs-bg': 'var(--bg-tertiary)',
                  '--gs-border': 'var(--border)',
                  '--gs-text': 'var(--text-primary)',
                  '--gs-muted': 'var(--text-muted)',
                } as React.CSSProperties}
              />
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
                    {/* Row 1: role name + +/- slot counter + delete */}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={role.name}
                        onChange={(e) => handleRoleChange(index, 'name', e.target.value)}
                        className="flex-1 min-w-[120px] px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                        style={inputStyle}
                        placeholder="Role name (e.g., Tank)"
                      />
                      {/* Slot counter */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRoleChange(index, 'count', Math.max(0, role.count - 1))}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-base transition-colors"
                          style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                          aria-label="Decrease slot count"
                        >
                          −
                        </button>
                        <span
                          className="w-7 text-center text-sm font-medium tabular-nums"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {role.count}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRoleChange(index, 'count', Math.min(10, role.count + 1))}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-base transition-colors"
                          style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                          aria-label="Increase slot count"
                        >
                          +
                        </button>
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
                    {/* Row 2: description */}
                    <input
                      type="text"
                      value={role.description || ''}
                      onChange={(e) => handleRoleChange(index, 'description', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                      style={inputStyle}
                      placeholder="Description shown to applicants (optional)"
                    />
                    {/* Row 3: strictness slider (not shown for Flex) */}
                    {role.name.trim().toLowerCase() !== 'flex' && (
                      <div className="flex items-center gap-3">
                        <span className="text-xs w-16 flex-shrink-0" style={mutedStyle}>Strictness</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={role.strictness}
                          onChange={(e) => handleRoleChange(index, 'strictness', Number(e.target.value))}
                          className="flex-1 h-1.5 rounded appearance-none cursor-pointer"
                          style={{ accentColor: homeTheme.accents.primary }}
                        />
                        <span
                          className="text-xs font-mono w-8 text-right"
                          style={{ color: role.strictness === 0 ? 'var(--text-muted)' : role.strictness >= 80 ? '#f87171' : homeTheme.accents.primary }}
                        >
                          {role.strictness}%
                        </span>
                        <span className="text-xs w-20 flex-shrink-0" style={mutedStyle}>
                          {role.strictness === 0 ? 'Overall only' : role.strictness >= 80 ? 'Strict' : 'Preferred'}
                        </span>
                      </div>
                    )}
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
                {selectedGameId > 0 && (() => {
                  const hasNamedRoles = roles.some(r => r.name.trim());
                  return (
                    <button
                      type="button"
                      onClick={() => hasNamedRoles && setShowMappingModal(true)}
                      disabled={!hasNamedRoles}
                      title={!hasNamedRoles ? 'Add at least one role name first' : 'Configure which characters can play each role'}
                      className="text-sm px-3 py-1.5 rounded-lg transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z" />
                      </svg>
                      Character &rarr; Role mapping
                      {Object.keys(characterMappings).length > 0 && (
                        <span className="flex items-center justify-center w-4 h-4 rounded" style={{ backgroundColor: homeTheme.accents.primary }}>
                          <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                          </svg>
                        </span>
                      )}
                    </button>
                  );
                })()}
              </div>

              {/* Strictness hint */}
              {roles.some(r => r.name.trim() && r.name.trim().toLowerCase() !== 'flex') && (
                <p className="mt-2 text-xs" style={mutedStyle}>
                  Strictness controls how much a player's role-specific skill matters when auto-assigning teams. 0% = overall skill only, 100% = role skill only.
                </p>
              )}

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

                        {/* Weight */}
                        <div className="flex items-center gap-2">
                          <span className="text-xs" style={mutedStyle}>Weight</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMetricChange(index, 'weight', Math.max(1, metric.weight - 1))}
                              className="w-6 h-6 rounded flex items-center justify-center text-sm transition-colors"
                              style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                            >−</button>
                            <span className="w-5 text-center text-sm tabular-nums" style={{ color: 'var(--text-primary)' }}>{metric.weight}</span>
                            <button
                              type="button"
                              onClick={() => handleMetricChange(index, 'weight', Math.min(10, metric.weight + 1))}
                              className="w-6 h-6 rounded flex items-center justify-center text-sm transition-colors"
                              style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                            >+</button>
                          </div>
                          <span className="text-xs" style={mutedStyle} title="Higher weight means this metric counts more toward the final score">(higher = more important)</span>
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
              {(() => {
                const namedRoles = roles.filter(r => r.name.trim()).map(r => r.name.trim());
                const base = metrics.filter(m => m.roles.length === 0).length;
                const overloaded = namedRoles.length === 0
                  ? (metrics.length > 6 ? [{ role: 'all roles', count: metrics.length }] : [])
                  : namedRoles
                      .map(r => ({ role: r, count: base + metrics.filter(m => m.roles.length > 0 && m.roles.includes(r)).length }))
                      .filter(x => x.count > 6);
                return overloaded.length > 0 ? (
                  <div className="mt-3 px-3 py-2 rounded-lg text-xs" style={{ backgroundColor: 'rgba(234,179,8,0.1)', border: '1px solid rgba(234,179,8,0.3)', color: '#fbbf24' }}>
                    <strong>Too many metrics for {overloaded.map(x => `${x.role} (${x.count})`).join(', ')}:</strong> organisers may find it difficult to rate everyone thoroughly before the next match. From testing, keeping it to 6 or fewer per role makes for a smoother session.
                  </div>
                ) : null;
              })()}
            </div>

            {/* Signup Questions */}
            <div>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <label className="text-sm font-medium" style={labelStyle}>
                    Signup Questions
                  </label>
                  <p className="text-xs mt-0.5" style={mutedStyle}>
                    Extra questions shown to applicants during sign-up (e.g. rank, availability). Core fields like in-game name are always included.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddQuestion}
                  className="text-sm shrink-0 ml-3 transition-colors"
                  style={{ color: homeTheme.accents.primary }}
                >
                  + Add
                </button>
              </div>

              {customFields.length === 0 ? (
                <div className="rounded-lg p-4 text-center text-sm" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
                  No custom questions — applicants will only fill in the core fields.
                </div>
              ) : (
                <div className="space-y-3">
                  {customFields.map((field, index) => (
                    <div key={field.field_id} className="rounded-lg p-3 space-y-2" style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium" style={labelStyle}>Question {index + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(index)}
                          className="ml-auto px-2 py-1 transition-colors"
                          style={mutedStyle}
                          onMouseEnter={e => (e.currentTarget.style.color = '#f87171')}
                          onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                          aria-label="Remove question"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>

                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => handleUpdateQuestion(index, { label: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                        style={inputStyle}
                        placeholder="Question text (e.g. What rank are you?)"
                      />

                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={field.type}
                          onChange={(e) => handleUpdateQuestion(index, { type: e.target.value })}
                          className="px-3 py-1.5 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          style={inputStyle}
                        >
                          <option value="text">Short Text</option>
                          <option value="textarea">Long Text</option>
                          <option value="select">Multiple Choice</option>
                          <option value="rank_selector">Rank Selector</option>
                          <option value="role_selector">Role Selector</option>
                        </select>

                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) => handleUpdateQuestion(index, { required: e.target.checked })}
                            className="w-3.5 h-3.5 rounded"
                            style={{ accentColor: homeTheme.accents.primary }}
                          />
                          <span className="text-xs" style={labelStyle}>Required</span>
                        </label>

                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={field.showOnCard || false}
                            onChange={(e) => handleUpdateQuestion(index, { showOnCard: e.target.checked })}
                            className="w-3.5 h-3.5 rounded"
                            style={{ accentColor: homeTheme.accents.primary }}
                          />
                          <span className="text-xs" style={labelStyle}>Show on card</span>
                        </label>
                      </div>

                      {/* Options for Multiple Choice */}
                      {field.type === 'select' && (
                        <div className="space-y-1.5 pt-1">
                          {(field.options || []).map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => handleUpdateOption(index, optIdx, e.target.value)}
                                className="flex-1 px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
                                style={inputStyle}
                                placeholder={`Option ${optIdx + 1}`}
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveOption(index, optIdx)}
                                className="transition-colors"
                                style={mutedStyle}
                                onMouseEnter={e => (e.currentTarget.style.color = '#f87171')}
                                onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                                aria-label="Remove option"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleAddOption(index)}
                            className="text-xs transition-colors"
                            style={{ color: homeTheme.accents.primary }}
                          >
                            + Add option
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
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
