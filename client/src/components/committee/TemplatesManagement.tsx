import React, { useState, useEffect, useRef } from 'react';
import homeTheme from '../../config/homeTheme';
import { useAuth } from '../../contexts/AuthContext';
import { useDialog } from '../../contexts/DialogContext';
import { CharacterRoleMappingModal } from '../templates';
import type { MetricDefinition } from '../../types';
import * as templatesService from '../../services/templatesService';
import type { CustomField, TemplateSettings, TemplatePayload } from '../../services/templatesService';

interface RoleEntry {
  id: string;
  name: string;
  count: number;
  strictness: number;
  description?: string;
}

interface CharacterRoleMappings {
  [roleName: string]: number[];
}

interface Template {
  template_id: number;
  template_name: string;
  template_description?: string;
  game_id: number;
  game_name: string;
  custom_fields?: CustomField[];
  custom_role_config: Record<string, { count: number; displayName?: string; strictness?: number; description?: string }>;
  character_role_mappings?: CharacterRoleMappings;
  settings?: {
    version?: number;
    metrics?: MetricDefinition[];
    metric_weight?: number;
  };
  is_featured: boolean;
  is_official?: boolean;
  upvote_count: number;
  usage_count: number;
  created_at: string;
  creator_name?: string;
  creator_id?: number;
  has_favourited?: boolean;
}

interface Game {
  game_id: number;
  game_name: string;
  image_url?: string | null;
  max_team_size?: number;
}

interface TemplatesManagementProps {
  onUseTemplate?: (template: Template) => void;
}

const TemplatesManagement: React.FC<TemplatesManagementProps> = ({ onUseTemplate }) => {
  const { user } = useAuth();
  const dialog = useDialog();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [officialTemplates, setOfficialTemplates] = useState<Template[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterGame, setFilterGame] = useState<string>('all');
  const [filterView, setFilterView] = useState<'all' | 'mine'>('all');
  const [sortBy, setSortBy] = useState<string>('popular');
  const [searchQuery, setSearchQuery] = useState('');
  const [showOfficialTemplates, setShowOfficialTemplates] = useState(true);

  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [editRoleEntries, setEditRoleEntries] = useState<RoleEntry[]>([]);
  const [editCustomFields, setEditCustomFields] = useState<CustomField[]>([]);
  const [editCharacterMappings, setEditCharacterMappings] = useState<CharacterRoleMappings>({});
  const [editMetrics, setEditMetrics] = useState<MetricDefinition[]>([]);
  const [editMetricWeight, setEditMetricWeight] = useState<number>(0);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMappingModal, setShowMappingModal] = useState(false);

  // File-based import
  const fileImportRef = useRef<HTMLInputElement>(null);
  const [fileImportError, setFileImportError] = useState<string | null>(null);

  const isPlatformAdmin = user?.is_platform_admin === true;

  useEffect(() => {
    fetchGames();
    fetchTemplates();
    fetchOfficialTemplates();
  }, [filterGame, sortBy, searchQuery]);

  const fetchGames = async () => {
    try {
      const data = await templatesService.getTemplateGames();
      setGames((data.games || []).map(g => ({ ...g, image_url: g.game_image_url })) as unknown as Game[]);
    } catch {
      // Non-critical
    }
  };

  const fetchOfficialTemplates = async () => {
    try {
      const params = new URLSearchParams();
      if (filterGame !== 'all') params.append('game_id', filterGame);
      const data = await templatesService.getOfficialTemplates(params);
      setOfficialTemplates((data.templates || []) as unknown as Template[]);
    } catch {
      // Non-critical
    }
  };

  const fetchTemplates = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterGame !== 'all') params.append('game_id', filterGame);
      if (searchQuery) params.append('search', searchQuery);
      params.append('sort', sortBy);
      params.append('limit', '50');

      const data = await templatesService.getTemplates(params);
      setTemplates(data.templates as unknown as Template[]);
    } catch {
      setError('Failed to fetch templates');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFavourite = async (templateId: number) => {
    try {
      await templatesService.toggleTemplateFavourite(templateId);
      fetchTemplates();
    } catch {
      // Non-critical
    }
  };

  const handleDelete = async (templateId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to delete this template? This cannot be undone.', variant: 'danger' });
    if (!ok) return;

    try {
      await templatesService.deleteTemplate(templateId);
      fetchTemplates();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to delete template', variant: 'danger' });
    }
  };

  const openEditModal = (template: Template) => {
    setEditingTemplate(template);
    // Convert role config to entries, always ensuring Flex is present
    const rawEntries: RoleEntry[] = Object.entries(template.custom_role_config || {}).map(([name, config]) => ({
      id: `role_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name,
      count: config.count,
      strictness: config.strictness ?? 0,
      description: config.description ?? '',
    }));
    const hasFlex = rawEntries.some(r => r.name.toLowerCase() === 'flex');
    const entries = hasFlex ? rawEntries : [
      { id: 'role_flex', name: 'Flex', count: 0, strictness: 0, description: 'Any role or character - used for preference-only sign-ups.' },
      ...rawEntries,
    ];
    setEditRoleEntries(entries);
    setEditCustomFields(template.custom_fields || []);
    setEditCharacterMappings(template.character_role_mappings || {});
    setEditMetrics(template.settings?.metrics || []);
    setEditMetricWeight(template.settings?.metric_weight ?? 0);
    setShowEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!editingTemplate) return;

    // Build request body based on permissions
    const requestBody: Record<string, any> = {
      template_name: editingTemplate.template_name,
      template_description: editingTemplate.template_description,
    };

    // Build role config - all template owners can update roles on their own templates
    const roleConfig: Record<string, { count: number; strictness: number; description?: string }> = {};
    editRoleEntries.forEach(entry => {
      if (entry.name.trim()) {
        roleConfig[entry.name.trim()] = {
          count: entry.count,
          strictness: entry.strictness,
          ...(entry.description?.trim() ? { description: entry.description.trim() } : {}),
        };
      }
    });
    requestBody.custom_fields = editCustomFields;
    requestBody.custom_role_config = roleConfig;
    requestBody.character_role_mappings = Object.keys(editCharacterMappings).length > 0 ? editCharacterMappings : null;
    requestBody.settings = { ...(editingTemplate.settings || {}), metrics: editMetrics, metric_weight: editMetricWeight };

    const isNew = !editingTemplate.template_id || editingTemplate.template_id === 0;
    if (isNew) {
      requestBody.game_id = editingTemplate.game_id;
    }

    // Platform admins also update metrics/fields on official templates (already covered above)
    void isPlatformAdmin; // retained for future gating if needed

    try {
      if (isNew) {
        await templatesService.createTemplate(requestBody as any);
      } else {
        await templatesService.updateTemplate(editingTemplate.template_id, requestBody as any);
      }
      setShowEditModal(false);
      setEditingTemplate(null);
      fetchTemplates();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to save template', variant: 'danger' });
    }
  };

  // Role editing helpers
  const addRole = () => {
    setEditRoleEntries([...editRoleEntries, {
      id: `role_${Date.now()}`,
      name: `Role ${editRoleEntries.length + 1}`,
      count: 1,
      strictness: 0,
      description: '',
    }]);
  };

  const updateRole = (id: string, updates: Partial<RoleEntry>) => {
    setEditRoleEntries(editRoleEntries.map(r => r.id === id ? { ...r, ...updates } : r));
  };

  const removeRole = (id: string) => {
    setEditRoleEntries(editRoleEntries.filter(r => r.id !== id));
  };

  // Field editing helpers
  const addField = () => {
    setEditCustomFields([...editCustomFields, {
      field_id: `field_${Date.now()}`,
      label: '',
      type: 'text',
      required: false,
    }]);
  };

  const updateField = (index: number, updates: Partial<CustomField>) => {
    const updated = [...editCustomFields];
    updated[index] = { ...updated[index], ...updates };

    // If setting isPrimaryRank to true, unset it on all other rank_selectors
    if (updates.isPrimaryRank === true) {
      updated.forEach((field, i) => {
        if (i !== index && field.type === 'rank_selector') {
          field.isPrimaryRank = false;
        }
      });
    }

    setEditCustomFields(updated);
  };

  // Option helpers for select fields
  const addOption = (fieldIndex: number) => {
    const updated = [...editCustomFields];
    if (!updated[fieldIndex].options) {
      updated[fieldIndex].options = [];
    }
    updated[fieldIndex].options!.push('');
    setEditCustomFields(updated);
  };

  const updateOption = (fieldIndex: number, optionIndex: number, value: string) => {
    const updated = [...editCustomFields];
    updated[fieldIndex].options![optionIndex] = value;
    setEditCustomFields(updated);
  };

  const removeOption = (fieldIndex: number, optionIndex: number) => {
    const updated = [...editCustomFields];
    updated[fieldIndex].options = updated[fieldIndex].options!.filter((_, i) => i !== optionIndex);
    setEditCustomFields(updated);
  };

  // Get available roles from role entries for role_selector
  // Always includes "Flex" as a special option meaning any position
  const getAvailableRoles = (): string[] => {
    const roles = editRoleEntries.map(r => r.name).filter(name => name.trim() !== '');
    // Add Flex if not already present
    if (!roles.some(r => r.toLowerCase() === 'flex')) {
      roles.push('Flex');
    }
    return roles;
  };

  // Check if the selected game supports characters
  const gameSupportsCharacters = (gameName?: string): boolean => {
    if (!gameName) return true;
    // CS2 and Rocket League don't have characters
    const noCharacterGames = ['Counter-Strike 2', 'Rocket League'];
    return !noCharacterGames.includes(gameName);
  };

  const removeField = (index: number) => {
    const field = editCustomFields[index];
    if (field.isCore) return; // Can't remove core fields
    setEditCustomFields(editCustomFields.filter((_, i) => i !== index));
  };

  const getDisplayedTemplates = () => {
    let filtered = templates;
    if (filterView === 'mine') {
      filtered = templates.filter(t => t.creator_id === user?.user_id);
    }
    return filtered;
  };

  /**
   * Handle "Use Template from File" - reads a .trial-template.json file,
   * validates the essential fields, then opens the edit/create modal pre-populated
   * with the template data (without importing it to the library).
   */
  const handleFileTemplateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset so same file can be re-selected
    e.target.value = '';
    setFileImportError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        let parsed: TemplatePayload;
        try {
          parsed = JSON.parse(text);
        } catch {
          setFileImportError('The selected file is not valid JSON.');
          return;
        }

        // Basic validation
        if (!parsed.template_name || typeof parsed.template_name !== 'string') {
          setFileImportError('Invalid template file: missing template_name.');
          return;
        }
        if (!parsed.game_id) {
          setFileImportError('Invalid template file: missing game_id.');
          return;
        }
        if (parsed.custom_fields !== undefined && parsed.custom_fields !== null && !Array.isArray(parsed.custom_fields)) {
          setFileImportError('Invalid template file: custom_fields must be an array.');
          return;
        }
        if (parsed.custom_role_config !== undefined && parsed.custom_role_config !== null &&
            (typeof parsed.custom_role_config !== 'object' || Array.isArray(parsed.custom_role_config))) {
          setFileImportError('Invalid template file: custom_role_config must be an object.');
          return;
        }

        // Look up game name from loaded games list (best-effort; falls back to empty string)
        const matchedGame = games.find(g => g.game_id === Number(parsed.game_id));
        const gameName = matchedGame?.game_name || parsed.game_name || '';

        // Build a synthetic Template object and open the modal
        const synthetic: Template = {
          template_id: 0,
          template_name: parsed.template_name,
          template_description: parsed.template_description || '',
          game_id: Number(parsed.game_id),
          game_name: gameName,
          custom_fields: parsed.custom_fields || [],
          custom_role_config: parsed.custom_role_config || {},
          character_role_mappings: parsed.character_role_mappings || undefined,
          settings: parsed.settings || {},
          is_featured: false,
          is_official: false,
          upvote_count: 0,
          usage_count: 0,
          created_at: new Date().toISOString(),
        };

        openEditModal(synthetic);
      } catch (err) {
        setFileImportError('An unexpected error occurred reading the file.');
      }
    };
    reader.onerror = () => {
      setFileImportError('Failed to read the selected file.');
    };
    reader.readAsText(file);
  };

  if (isLoading && templates.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
        <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading templates...</p>
      </div>
    );
  }

  return (
    <div>
      {/* Filters */}
      <div className="mb-6 flex flex-wrap gap-4">
        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>View</label>
          <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: `${homeTheme.accents.primary}33` }}>
            <button
              onClick={() => setFilterView('all')}
              className="px-4 py-2 text-sm font-medium transition-colors"
              style={{
                backgroundColor: filterView === 'all' ? homeTheme.accents.primary : homeTheme.background.secondary,
                color: filterView === 'all' ? 'white' : homeTheme.text.primary,
              }}
            >
              All Templates
            </button>
            <button
              onClick={() => setFilterView('mine')}
              className="px-4 py-2 text-sm font-medium transition-colors"
              style={{
                backgroundColor: filterView === 'mine' ? homeTheme.accents.primary : homeTheme.background.secondary,
                color: filterView === 'mine' ? 'white' : homeTheme.text.primary,
              }}
            >
              My Templates
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Game</label>
          <select
            value={filterGame}
            onChange={(e) => setFilterGame(e.target.value)}
            className="px-4 py-2 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All Games</option>
            {games.map(game => (
              <option key={game.game_id} value={game.game_id}>{game.game_name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Sort By</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="popular">Most Popular</option>
            <option value="recent">Most Recent</option>
            <option value="most_used">Most Used</option>
          </select>
        </div>

        <div className="flex-1 min-w-[200px]">
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Search</label>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates..."
            className="w-full px-4 py-2 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          />
        </div>
      </div>

      {/* Use Template from File */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {/* Hidden file input */}
        <input
          ref={fileImportRef}
          type="file"
          accept=".json,.trial-template.json"
          onChange={handleFileTemplateChange}
          className="hidden"
          aria-hidden="true"
        />
        <button
          onClick={() => {
            setFileImportError(null);
            fileImportRef.current?.click();
          }}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors min-h-[44px]"
          style={{
            backgroundColor: homeTheme.background.secondary,
            color: homeTheme.text.secondary,
            border: `1px solid ${homeTheme.accents.primary}33`,
          }}
        >
          <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Use Template from File
        </button>
        {fileImportError && (
          <p className="text-sm" style={{ color: '#f87171' }}>{fileImportError}</p>
        )}
      </div>

      {/* Official Templates Section */}
      {officialTemplates.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="#6366f1" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: '#6366f1' }}>Official Templates</h3>
            </div>
            <button
              onClick={() => setShowOfficialTemplates(v => !v)}
              className="text-xs px-2 py-1 rounded transition-colors"
              style={{ color: '#6366f1', backgroundColor: '#6366f122' }}
            >
              {showOfficialTemplates ? 'Hide' : 'Show'}
            </button>
          </div>
          {showOfficialTemplates && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {officialTemplates.map(template => (
                <div
                  key={template.template_id}
                  className="rounded-xl border p-5"
                  style={{
                    backgroundColor: homeTheme.background.secondary,
                    borderColor: '#6366f144',
                  }}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-bold" style={{ color: homeTheme.text.primary }}>{template.template_name}</h3>
                        <span className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: '#6366f133', color: '#6366f1' }}>Official</span>
                      </div>
                      <p className="text-sm" style={{ color: homeTheme.text.muted }}>{template.game_name}</p>
                    </div>
                  </div>
                  {template.template_description && (
                    <p className="text-sm mb-3 line-clamp-2" style={{ color: homeTheme.text.secondary }}>{template.template_description}</p>
                  )}
                  {template.custom_role_config && Object.keys(template.custom_role_config).length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {Object.entries(template.custom_role_config).map(([role, config]) => (
                        <span key={role} className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.primary }}>
                          {config.count}x {role}
                        </span>
                      ))}
                    </div>
                  )}
                  {template.custom_fields && template.custom_fields.length > 0 && (
                    <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>{template.custom_fields.length} sign-up questions included</p>
                  )}
                  {template.settings?.metrics && template.settings.metrics.length > 0 && (
                    <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>{template.settings.metrics.length} performance metrics included</p>
                  )}
                  <div className="space-y-2">
                    {onUseTemplate && (
                      <button
                        onClick={() => onUseTemplate(template)}
                        className="w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors text-center"
                        style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
                      >
                        Use Template
                      </button>
                    )}
                    <button
                      onClick={() => openEditModal({ ...template, template_id: 0, template_name: `${template.template_name} (Copy)`, is_official: false })}
                      className="w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors text-center"
                      style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                    >
                      Save as My Template
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Templates Grid */}
      {getDisplayedTemplates().length === 0 ? (
        <div className="text-center py-12 rounded-xl border" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <p style={{ color: homeTheme.text.secondary }}>
            {filterView === 'mine' ? "You haven't created any templates yet" : 'No templates found'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {getDisplayedTemplates().map(template => (
            <div
              key={template.template_id}
              className="rounded-xl border p-5"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: template.is_featured ? homeTheme.accents.primary : `${homeTheme.accents.primary}22`,
              }}
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-bold" style={{ color: homeTheme.text.primary }}>
                      {template.template_name}
                    </h3>
                    {template.is_official && (
                      <span className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: '#6366f133', color: '#6366f1' }}>Official</span>
                    )}
                    {template.is_featured && !template.is_official && (
                      <span className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}>
                        Featured
                      </span>
                    )}
                  </div>
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    {template.game_name} &bull; by {template.creator_name || 'Unknown'}
                  </p>
                </div>
              </div>

              {/* Description */}
              {template.template_description && (
                <p className="text-sm mb-3 line-clamp-2" style={{ color: homeTheme.text.secondary }}>
                  {template.template_description}
                </p>
              )}

              {/* Role Config */}
              {template.custom_role_config && Object.keys(template.custom_role_config).length > 0 && (
                <div className="mb-3">
                  <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Roles</p>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(template.custom_role_config).map(([role, config]) => (
                      <span
                        key={role}
                        className="text-xs px-2 py-0.5 rounded"
                        style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.primary }}
                      >
                        {config.count}x {role}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom Fields Summary */}
              {template.custom_fields && template.custom_fields.length > 0 && (
                <div className="mb-3">
                  <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
                    {template.custom_fields.length} questions configured
                  </p>
                </div>
              )}

              {/* Character-Role Mappings */}
              {template.character_role_mappings && Object.keys(template.character_role_mappings).length > 0 && (
                <div className="mb-3">
                  <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Character Mappings</p>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(template.character_role_mappings).map(([role, charIds]) => (
                      <span
                        key={role}
                        className="text-xs px-2 py-0.5 rounded"
                        style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary }}
                      >
                        {role}: {charIds.length} chars
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Stats */}
              <div className="flex items-center gap-4 mb-4 text-sm" style={{ color: homeTheme.text.muted }}>
                <span className="flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                  </svg>
                  {template.upvote_count}
                </span>
                <span className="flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  {template.usage_count} uses
                </span>
              </div>

              {/* Actions */}
              <div className="space-y-2">
                {onUseTemplate && (
                  <button
                    onClick={() => onUseTemplate(template)}
                    className="w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                    style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
                  >
                    Use Template
                  </button>
                )}
              <div className="flex gap-2">
                {!template.is_official && (
                  <button
                    onClick={() => handleFavourite(template.template_id)}
                    className="flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1"
                    style={{
                      backgroundColor: template.has_favourited ? '#b45309' : `${homeTheme.accents.primary}22`,
                      color: template.has_favourited ? 'white' : homeTheme.accents.primary,
                    }}
                  >
                    <svg className="w-4 h-4" fill={template.has_favourited ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                    </svg>
                    {template.has_favourited ? 'Favourited' : 'Favourite'}
                  </button>
                )}

                {/* Edit button - for admins or template owners (not official) */}
                {!template.is_official && (isPlatformAdmin || template.creator_id === user?.user_id) && (
                  <button
                    onClick={() => openEditModal(template)}
                    className="px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                    style={{
                      backgroundColor: `${homeTheme.accents.secondary}22`,
                      color: homeTheme.accents.secondary,
                    }}
                  >
                    Edit
                  </button>
                )}

                {/* Delete button - for template owners (not official) */}
                {!template.is_official && template.creator_id === user?.user_id && (
                  <button
                    onClick={() => handleDelete(template.template_id)}
                    className="px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                    style={{
                      backgroundColor: '#fee2e2',
                      color: '#ef4444',
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Modal - Full editing for admins */}
      {showEditModal && editingTemplate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div
            className="rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: homeTheme.background.secondary }}
          >
            <div className="p-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>
                {editingTemplate.template_id === 0 ? 'Create from Official Base' : 'Edit Template'}
              </h2>
              <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
                {editingTemplate.game_name}
              </p>
            </div>

            <div className="p-6 space-y-6">
              {/* Basic Info */}
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                    Template Name
                  </label>
                  <input
                    type="text"
                    value={editingTemplate.template_name}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, template_name: e.target.value })}
                    className="w-full px-4 py-2 rounded-lg border"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                    Description
                  </label>
                  <textarea
                    value={editingTemplate.template_description || ''}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, template_description: e.target.value })}
                    rows={3}
                    className="w-full px-4 py-2 rounded-lg border"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  />
                </div>
              </div>

              {/* Admin-only notice for non-admins */}
              {!isPlatformAdmin && (
                <div
                  className="p-4 rounded-lg text-sm"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}11`,
                    color: homeTheme.text.secondary,
                  }}
                >
                  Only platform administrators can edit template roles and questions. You can update the name and description above.
                </div>
              )}

              {/* Roles Configuration - Admin Only */}
              {isPlatformAdmin && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                    Team Roles
                  </label>
                  <button
                    type="button"
                    onClick={addRole}
                    className="text-sm font-medium"
                    style={{ color: homeTheme.accents.primary }}
                  >
                    + Add Role
                  </button>
                </div>
                <div className="space-y-2">
                  {editRoleEntries.map(role => {
                    const isFlex = role.name.toLowerCase() === 'flex';
                    return (
                    <div
                      key={role.id}
                      className="flex flex-col gap-2 p-3 rounded-lg border"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: isFlex ? `${homeTheme.accents.secondary}44` : `${homeTheme.accents.primary}22`,
                        opacity: role.count === 0 ? 0.85 : 1,
                      }}
                    >
                      <div className="flex items-center gap-3">
                        {isFlex ? (
                          <span
                            className="flex-1 px-3 py-1 rounded border text-sm font-medium"
                            style={{
                              backgroundColor: `${homeTheme.accents.secondary}11`,
                              borderColor: `${homeTheme.accents.secondary}33`,
                              color: homeTheme.accents.secondary,
                            }}
                          >
                            Flex
                          </span>
                        ) : (
                          <input
                            type="text"
                            value={role.name}
                            onChange={(e) => updateRole(role.id, { name: e.target.value })}
                            className="flex-1 px-3 py-1 rounded border text-sm"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                            }}
                            placeholder="Role name"
                          />
                        )}
                        <span
                          className="text-xs px-2 py-0.5 rounded flex-shrink-0"
                          style={{
                            backgroundColor: role.count === 0 ? `${homeTheme.accents.secondary}22` : `${homeTheme.accents.primary}15`,
                            color: role.count === 0 ? homeTheme.accents.secondary : homeTheme.accents.primary,
                          }}
                        >
                          {role.count === 0 ? 'preference only' : `${role.count} slot${role.count !== 1 ? 's' : ''}`}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateRole(role.id, { count: Math.max(0, role.count - 1) })}
                            disabled={role.count <= 0}
                            className="w-8 h-8 rounded flex items-center justify-center disabled:opacity-40"
                            style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}
                          >
                            -
                          </button>
                          <span className="w-8 text-center font-medium" style={{ color: homeTheme.text.primary }}>
                            {role.count}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateRole(role.id, { count: role.count + 1 })}
                            disabled={editRoleEntries.reduce((s, r) => s + r.count, 0) >= (games.find(g => g.game_id === editingTemplate?.game_id)?.max_team_size ?? 99)}
                            className="w-8 h-8 rounded flex items-center justify-center disabled:opacity-40"
                            style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}
                          >
                            +
                          </button>
                        </div>
                        {!isFlex && (
                          <button
                            type="button"
                            onClick={() => removeRole(role.id)}
                            className="text-sm px-2"
                            style={{ color: '#ef4444' }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {/* Description */}
                      <input
                        type="text"
                        value={role.description ?? ''}
                        onChange={(e) => updateRole(role.id, { description: e.target.value })}
                        className="w-full px-3 py-1 rounded border text-xs"
                        style={{
                          backgroundColor: homeTheme.background.secondary,
                          borderColor: `${homeTheme.accents.primary}22`,
                          color: homeTheme.text.secondary,
                        }}
                        placeholder={isFlex ? 'Any role or character - preference-only sign-ups' : 'Role description (shown to players on sign-up)'}
                      />
                      {/* Strictness slider - hidden for Flex */}
                      {!isFlex && (
                        <div className="flex items-center gap-3">
                          <span className="text-xs w-16 flex-shrink-0" style={{ color: homeTheme.text.muted }}>
                            Strictness
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={role.strictness}
                            onChange={(e) => updateRole(role.id, { strictness: Number(e.target.value) })}
                            className="flex-1 h-1.5 rounded appearance-none cursor-pointer"
                            style={{ accentColor: homeTheme.accents.primary }}
                          />
                          <span className="text-xs font-mono w-8 text-right" style={{
                            color: role.strictness === 0 ? homeTheme.text.muted : role.strictness >= 80 ? '#f87171' : homeTheme.accents.primary,
                          }}>
                            {role.strictness}%
                          </span>
                          <span className="text-xs w-20 flex-shrink-0" style={{ color: homeTheme.text.muted }}>
                            {role.strictness === 0 ? 'Overall only' : role.strictness >= 80 ? 'Strict' : 'Preferred'}
                          </span>
                        </div>
                      )}
                    </div>
                    );
                  })}
                  {editRoleEntries.length === 0 && (
                    <p className="text-sm text-center py-4" style={{ color: homeTheme.text.muted }}>
                      No roles defined.
                    </p>
                  )}
                  {editRoleEntries.length > 0 && (
                    <p className="text-xs mt-2" style={{ color: homeTheme.text.muted }}>
                      Strictness controls how much a player's role-specific skill matters when assigning them to a slot. 0% = overall skill only, 100% = role skill only.
                      Set count to 0 to make a role preference-only with no reserved team slots.
                    </p>
                  )}
                </div>

                {/* Character-Role Mappings Button */}
                {editRoleEntries.length > 0 && gameSupportsCharacters(editingTemplate?.game_name) && (
                  <div className="mt-4 pt-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                          Character-Role Mappings
                        </p>
                        <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                          Define which characters belong to each role
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowMappingModal(true)}
                        className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                        style={{
                          backgroundColor: `${homeTheme.accents.primary}22`,
                          color: homeTheme.accents.primary,
                        }}
                      >
                        Configure
                        {Object.keys(editCharacterMappings).length > 0 && (
                          <span
                            className="px-1.5 py-0.5 rounded text-xs"
                            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
                          >
                            {Object.keys(editCharacterMappings).length}
                          </span>
                        )}
                      </button>
                    </div>

                    {/* Mapping summary */}
                    {Object.keys(editCharacterMappings).length > 0 && (
                      <div
                        className="mt-3 p-3 rounded-lg"
                        style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
                      >
                        <p className="text-xs mb-2" style={{ color: homeTheme.text.secondary }}>
                          Configured mappings:
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(editCharacterMappings).map(([role, ids]) => (
                            <span
                              key={role}
                              className="px-2 py-0.5 rounded text-xs"
                              style={{
                                backgroundColor: homeTheme.background.secondary,
                                color: homeTheme.text.primary,
                              }}
                            >
                              {role}: {ids.length}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Metrics Configuration */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                    Player Metrics
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditMetrics([...editMetrics, {
                      id: `metric_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
                      name: '',
                      roles: [],
                      weight: 1,
                    }])}
                    className="text-sm font-medium"
                    style={{ color: homeTheme.accents.primary }}
                  >
                    + Add Metric
                  </button>
                </div>
                <div className="space-y-2">
                  {editMetrics.map((metric, idx) => (
                    <div
                      key={metric.id}
                      className="flex items-start gap-3 p-3 rounded-lg border"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: `${homeTheme.accents.primary}22`,
                      }}
                    >
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={metric.name}
                            onChange={(e) => {
                              const updated = [...editMetrics];
                              updated[idx] = { ...metric, name: e.target.value };
                              setEditMetrics(updated);
                            }}
                            placeholder="Metric name (e.g. Healing, Comms)"
                            className="flex-1 px-3 py-1 rounded border text-sm"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                            }}
                          />
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className="text-xs" style={{ color: homeTheme.text.muted }}>Weight:</span>
                            <div className="flex gap-0.5">
                              {[1, 2, 3, 4, 5].map(w => (
                                <button
                                  key={w}
                                  type="button"
                                  onClick={() => {
                                    const updated = [...editMetrics];
                                    updated[idx] = { ...metric, weight: w };
                                    setEditMetrics(updated);
                                  }}
                                  className="w-6 h-6 rounded text-xs font-medium transition-all"
                                  style={{
                                    backgroundColor: (metric.weight || 1) >= w ? homeTheme.accents.primary : `${homeTheme.accents.primary}15`,
                                    color: (metric.weight || 1) >= w ? 'white' : homeTheme.text.muted,
                                  }}
                                >
                                  {w}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div>
                          <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
                            Applies to roles {metric.roles.length === 0 ? '(all)' : ''}:
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {editRoleEntries.filter(role => role.name.toLowerCase() !== 'flex').map(role => {
                              const isSelected = metric.roles.includes(role.name);
                              return (
                                <button
                                  key={role.id}
                                  type="button"
                                  onClick={() => {
                                    const updated = [...editMetrics];
                                    const newRoles = isSelected
                                      ? metric.roles.filter(r => r !== role.name)
                                      : [...metric.roles, role.name];
                                    updated[idx] = { ...metric, roles: newRoles };
                                    setEditMetrics(updated);
                                  }}
                                  className="px-2 py-0.5 rounded text-xs transition-colors"
                                  style={{
                                    backgroundColor: isSelected ? homeTheme.accents.primary : `${homeTheme.accents.primary}15`,
                                    color: isSelected ? 'white' : homeTheme.text.muted,
                                  }}
                                >
                                  {role.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditMetrics(editMetrics.filter((_, i) => i !== idx))}
                        className="text-sm px-2 mt-1"
                        style={{ color: '#ef4444' }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {editMetrics.length === 0 && (
                    <p className="text-sm text-center py-4" style={{ color: homeTheme.text.muted }}>
                      No metrics defined. Add metrics to rate players on specific skills during trials.
                    </p>
                  )}
                </div>
                {/* Metric Weight Slider */}
                {editMetrics.length > 0 && (
                  <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${homeTheme.accents.primary}15` }}>
                    <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                      Metric influence on final teams
                    </label>
                    <div className="flex items-center gap-3">
                      <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>Pure trial</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={editMetricWeight}
                        onChange={(e) => setEditMetricWeight(parseInt(e.target.value))}
                        className="flex-1 h-2 rounded-lg appearance-none cursor-pointer"
                        style={{
                          background: `linear-gradient(to right, ${homeTheme.accents.primary} ${editMetricWeight}%, ${homeTheme.background.primary} ${editMetricWeight}%)`,
                        }}
                      />
                      <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>Pure metrics</span>
                      <span
                        className="text-sm font-bold min-w-[3ch] text-right"
                        style={{ color: editMetricWeight > 0 ? homeTheme.accents.primary : homeTheme.text.muted }}
                      >
                        {editMetricWeight}%
                      </span>
                    </div>
                    <p className="text-xs mt-1.5" style={{ color: homeTheme.text.muted }}>
                      Controls how much committee metric ratings affect final team recommendations vs TrueSkill match performance.
                    </p>
                  </div>
                )}
              </div>

              {/* Questions Configuration - Admin Only */}
              {isPlatformAdmin && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                    Signup Questions
                  </label>
                  <button
                    type="button"
                    onClick={addField}
                    className="text-sm font-medium"
                    style={{ color: homeTheme.accents.primary }}
                  >
                    + Add Question
                  </button>
                </div>
                <div className="space-y-3">
                  {editCustomFields.map((field, index) => (
                    <div
                      key={field.field_id}
                      className="p-4 rounded-lg border"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: `${homeTheme.accents.primary}22`,
                      }}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                            Question {index + 1}
                          </span>
                          {field.isCore && (
                            <span className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                              Required
                            </span>
                          )}
                        </div>
                        {!field.isCore && (
                          <button
                            type="button"
                            onClick={() => removeField(index)}
                            className="text-sm"
                            style={{ color: '#ef4444' }}
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="space-y-3">
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => updateField(index, { label: e.target.value })}
                          disabled={field.isCore}
                          placeholder="Question text"
                          className="w-full px-3 py-2 rounded border text-sm disabled:opacity-60"
                          style={{
                            backgroundColor: homeTheme.background.secondary,
                            borderColor: `${homeTheme.accents.primary}33`,
                            color: homeTheme.text.primary,
                          }}
                        />

                        <div className="grid grid-cols-2 gap-3">
                          <select
                            value={field.type}
                            onChange={(e) => updateField(index, { type: e.target.value as CustomField['type'] })}
                            disabled={field.isCore}
                            className="px-3 py-2 rounded border text-sm disabled:opacity-60"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                            }}
                          >
                            <option value="text">Short Text</option>
                            <option value="textarea">Long Text</option>
                            <option value="select">Multiple Choice</option>
                            {gameSupportsCharacters(editingTemplate?.game_name) && (
                              <option value="multiselect_characters">Character Selector</option>
                            )}
                            <option value="rank_selector">Rank Selector</option>
                            <option value="role_selector">Role Selector</option>
                          </select>

                          <div className="flex items-center gap-4">
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={field.required}
                                onChange={(e) => updateField(index, { required: e.target.checked })}
                                disabled={field.isCore}
                                style={{ accentColor: homeTheme.accents.primary }}
                              />
                              <span className="text-sm" style={{ color: homeTheme.text.primary }}>Required</span>
                            </label>
                            {!field.isCore && (
                              <label className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={field.showOnCard || false}
                                  onChange={(e) => updateField(index, { showOnCard: e.target.checked })}
                                  style={{ accentColor: homeTheme.accents.primary }}
                                />
                                <span className="text-sm" style={{ color: homeTheme.text.primary }}>Show on Card</span>
                              </label>
                            )}
                          </div>
                        </div>

                        {/* Options for Select Type */}
                        {field.type === 'select' && (
                          <div className="mt-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>
                                Options
                              </span>
                              <button
                                type="button"
                                onClick={() => addOption(index)}
                                className="text-xs"
                                style={{ color: homeTheme.accents.primary }}
                              >
                                + Add Option
                              </button>
                            </div>
                            {field.options && field.options.map((option, optionIndex) => (
                              <div key={optionIndex} className="flex gap-2">
                                <input
                                  type="text"
                                  value={option}
                                  onChange={(e) => updateOption(index, optionIndex, e.target.value)}
                                  placeholder={`Option ${optionIndex + 1}`}
                                  className="flex-1 px-3 py-1 rounded border text-sm"
                                  style={{
                                    backgroundColor: homeTheme.background.secondary,
                                    borderColor: `${homeTheme.accents.primary}33`,
                                    color: homeTheme.text.primary,
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => removeOption(index, optionIndex)}
                                  className="text-xs px-2"
                                  style={{ color: '#ef4444' }}
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Info for Character Selector Type */}
                        {field.type === 'multiselect_characters' && (
                          <div
                            className="mt-3 p-3 rounded-lg"
                            style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
                          >
                            <p className="text-xs" style={{ color: homeTheme.text.secondary }}>
                              Players will select from the platform-wide list of characters for this game.
                            </p>
                          </div>
                        )}

                        {/* Options for Rank Selector Type */}
                        {field.type === 'rank_selector' && (
                          <div className="mt-3 space-y-3">
                            <div
                              className="p-3 rounded-lg"
                              style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
                            >
                              <p className="text-xs" style={{ color: homeTheme.text.secondary }}>
                                Players will select their rank from the official ranking system for this game.
                              </p>
                            </div>
                            <label className="flex items-center gap-2 px-3 py-2 rounded border" style={{
                              backgroundColor: field.isPrimaryRank ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
                              borderColor: field.isPrimaryRank ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                            }}>
                              <input
                                type="checkbox"
                                checked={field.isPrimaryRank || false}
                                onChange={(e) => updateField(index, { isPrimaryRank: e.target.checked })}
                                style={{ accentColor: homeTheme.accents.primary }}
                              />
                              <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                                Primary Rank (for sorting/filtering)
                              </span>
                            </label>
                            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                              Only one rank can be the primary rank. This determines the rank badge shown on player cards.
                            </p>
                          </div>
                        )}

                        {/* Options for Role Selector Type */}
                        {field.type === 'role_selector' && (
                          <div
                            className="mt-3 p-3 rounded-lg"
                            style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
                          >
                            <p className="text-xs mb-2" style={{ color: homeTheme.text.secondary }}>
                              Players will select their preferred team role. "Flex" is always available as a special option meaning they can play any position.
                            </p>
                            <div>
                              <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                                Available roles:
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {getAvailableRoles().map(role => (
                                  <span
                                    key={role}
                                    className={`px-2 py-0.5 rounded text-xs ${role === 'Flex' ? 'font-medium' : ''}`}
                                    style={{
                                      backgroundColor: role === 'Flex' ? `${homeTheme.accents.secondary}22` : homeTheme.background.secondary,
                                      color: role === 'Flex' ? homeTheme.accents.secondary : homeTheme.text.primary,
                                    }}
                                  >
                                    {role}{role === 'Flex' && ' (any)'}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>

            <div className="p-6 border-t flex justify-end gap-3" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingTemplate(null);
                }}
                className="px-6 py-2 rounded-lg font-medium"
                style={{
                  backgroundColor: homeTheme.background.tertiary,
                  color: homeTheme.text.primary,
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-6 py-2 rounded-lg font-medium"
                style={{
                  backgroundColor: homeTheme.accents.primary,
                  color: 'white',
                }}
              >
                {editingTemplate?.template_id === 0 ? 'Create Template' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Character Role Mapping Modal */}
      {editingTemplate && editRoleEntries.length > 0 && gameSupportsCharacters(editingTemplate.game_name) && (
        <CharacterRoleMappingModal
          isOpen={showMappingModal}
          onClose={() => setShowMappingModal(false)}
          onSave={(mappings) => {
            setEditCharacterMappings(mappings);
            setShowMappingModal(false);
          }}
          gameId={editingTemplate.game_id}
          gameName={editingTemplate.game_name}
          roleConfig={Object.fromEntries(
            editRoleEntries.map(r => [r.name, { count: r.count }])
          )}
          initialMappings={editCharacterMappings}
        />
      )}
    </div>
  );
};

export default TemplatesManagement;
