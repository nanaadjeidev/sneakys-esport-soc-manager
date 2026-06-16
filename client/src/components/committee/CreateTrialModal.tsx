import React, { useState, useEffect, useRef } from 'react';
import homeTheme from '../../config/homeTheme';
import { TemplateSelector, CharacterRoleMappingModal } from '../templates';
import { GameSelect } from '../shared/GameBadge';
import * as committeeService from '../../services/committeeService';
import * as publicService from '../../services/publicService';
import * as templatesService from '../../services/templatesService';

interface CharacterRoleMappings {
  [roleName: string]: number[];
}

interface CreateTrialModalProps {
  isOpen: boolean;
  onClose: () => void;
  uniId: number;
  onTrialCreated: () => void;
  initialTemplate?: Template | null;
  onInitialTemplateConsumed?: () => void;
}

interface Game {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  team_size?: number | null;
  role_config?: Record<string, number> | null;
  supports_characters?: boolean | null;
}

interface RoleConfig {
  [roleName: string]: number;
}

const FLEX_ROLE_ID = 'role_flex_permanent';

interface RoleEntry {
  id: string;
  name: string;
  count: number;
  description?: string;
}

interface CustomField {
  field_id: string;
  label: string;
  type: string;
  required: boolean;
  options?: string[];
  showOnCard?: boolean; // Whether to show this field on player card
  isPrimaryRank?: boolean; // For rank_selector - only one can be primary (used for sorting/filtering)
  requireEvidence?: boolean; // For rank_selector - show evidence upload inline after this rank field
  evidenceRequired?: boolean; // For rank_selector - whether evidence upload is mandatory
  cardOrder?: number; // Order in which this field appears on the card (lower = first)
  isCore?: boolean; // Core fields cannot be deleted (e.g., in_game_name)
}

interface Template {
  template_id: number;
  template_name: string;
  template_description?: string;
  game_id: number;
  game_name: string;
  custom_fields?: CustomField[];
  custom_role_config: Record<string, { count: number; displayName?: string }>;
  is_featured: boolean;
  is_official?: boolean;
  upvote_count: number;
  usage_count: number;
  created_at: string;
  creator_name?: string;
  creator_id?: number;
  has_favourited?: boolean;
}

const CreateTrialModal: React.FC<CreateTrialModalProps> = ({ isOpen, onClose, uniId, onTrialCreated, initialTemplate, onInitialTemplateConsumed }) => {
  const [games, setGames] = useState<Game[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTrialUrl, setCreatedTrialUrl] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [discordGuildLinked, setDiscordGuildLinked] = useState(false);

  const [formData, setFormData] = useState({
    game_id: '',
    title: '',
    description: '',
    max_signups: '',
    signup_deadline: '',
    auto_accept: true,
    create_discord_scheduled_event: false,
  });

  // Helper to get the character field label based on game
  const getCharacterLabel = (gameName: string): string => {
    const labelMap: Record<string, string> = {
      'Valorant': 'Agents',
      'Overwatch 2': 'Heroes',
      'Rainbow Six Siege': 'Operators',
      'League of Legends': 'Champions',
      'Splatoon 3': 'Weapons',
      'Counter-Strike 2': 'Weapons',
      'Rocket League': 'Cars'
    };
    return labelMap[gameName] || 'Characters';
  };

  // Pre-populate with default gaming fields
  const getDefaultFields = (): CustomField[] => [
    {
      field_id: 'in_game_name',
      label: 'In-Game Name',
      type: 'text',
      required: true,
      options: [],
      isCore: true // Core field - cannot be deleted, always shown on card
    },
    {
      field_id: 'current_rank',
      label: 'Current Rank',
      type: 'rank_selector',
      required: false,
      options: [],
      isPrimaryRank: true,
      showOnCard: true,
      cardOrder: 2
    },
    {
      field_id: 'peak_rank',
      label: 'Peak Rank',
      type: 'rank_selector',
      required: false,
      options: []
    },
    {
      field_id: 'roles_positions',
      label: 'Preferred Role',
      type: 'role_selector',
      required: false,
      options: [],
      showOnCard: true,
      cardOrder: 3
    },
    {
      field_id: 'main_characters',
      label: 'Main Characters/Agents',
      type: 'multiselect_characters',
      required: true,
      options: [],
      showOnCard: true,
      cardOrder: 1
    },
    {
      field_id: 'previous_experience',
      label: 'Previous Competitive Experience',
      type: 'textarea',
      required: false,
      options: []
    },
    {
      field_id: 'availability',
      label: 'Availability',
      type: 'textarea',
      required: false,
      options: []
    }
  ];

  const [customFields, setCustomFields] = useState<CustomField[]>(getDefaultFields());
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);

  // Custom role configuration
  const [useCustomRoles, setUseCustomRoles] = useState(false);
  const [roleEntries, setRoleEntries] = useState<RoleEntry[]>([]);
  const [selectedGameConfig, setSelectedGameConfig] = useState<{ teamSize: number; maxTeamSize: number; roleConfig: RoleConfig } | null>(null);

  // Character-role mappings
  const [characterMappings, setCharacterMappings] = useState<CharacterRoleMappings>({});
  const [showMappingModal, setShowMappingModal] = useState(false);

  // Save as template
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Holds a template to apply once games have loaded (set via initialTemplate prop)
  const pendingTemplateRef = useRef<Template | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchManagedGames();
      committeeService.getDiscordStatus(uniId)
        .then(data => setDiscordGuildLinked(data?.linked === true))
        .catch(() => {});
      if (initialTemplate) {
        pendingTemplateRef.current = initialTemplate;
        setFormData(prev => ({ ...prev, game_id: initialTemplate.game_id.toString() }));
        onInitialTemplateConsumed?.();
      }
    }
  }, [isOpen]);

  // Update character field label and fetch game config when game changes
  useEffect(() => {
    if (formData.game_id && games.length > 0) {
      const selectedGame = games.find(g => g.game_id.toString() === formData.game_id);
      if (selectedGame) {
        const characterLabel = getCharacterLabel(selectedGame.game_name);
        setCustomFields(prev => prev.map(field =>
          field.field_id === 'main_characters'
            ? { ...field, label: characterLabel }
            : field
        ));

        // Fetch game config for role configuration
        fetchGameConfig(parseInt(formData.game_id));
      }
    } else {
      setSelectedGameConfig(null);
      setUseCustomRoles(false);
      setRoleEntries([]);
    }
  }, [formData.game_id, games]);

  // Convert role config object to role entries array.
  // Flex is always injected at the end (count 0) if not already present.
  const roleConfigToEntries = (config: RoleConfig): RoleEntry[] => {
    const entries: RoleEntry[] = Object.entries(config).map(([name, count]) => ({
      id: name.toLowerCase() === 'flex'
        ? FLEX_ROLE_ID
        : `role_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name,
      count,
    }));
    if (!entries.some(e => e.name.toLowerCase() === 'flex')) {
      entries.push({ id: FLEX_ROLE_ID, name: 'Flex', count: 0 });
    }
    // Flex always first
    return entries.sort((a, b) => (a.id === FLEX_ROLE_ID ? -1 : b.id === FLEX_ROLE_ID ? 1 : 0));
  };

  // Convert role entries array to role config object
  const entriesToRoleConfig = (entries: RoleEntry[]): Record<string, { count: number; description?: string }> => {
    const config: Record<string, { count: number; description?: string }> = {};
    entries.forEach(entry => {
      if (entry.name.trim()) {
        config[entry.name.trim()] = {
          count: entry.count,
          ...(entry.description?.trim() ? { description: entry.description.trim() } : {}),
        };
      }
    });
    return config;
  };

  const updateRoleDescription = (id: string, description: string) => {
    setRoleEntries(prev => prev.map(role =>
      role.id === id ? { ...role, description } : role
    ));
  };

  // Load game configuration from the already-fetched games list (no admin route needed)
  const fetchGameConfig = (gameId: number) => {
    const game = games.find(g => g.game_id === gameId);
    if (!game) return;
    const config = {
      teamSize: game.team_size || 5,
      maxTeamSize: game.team_size || 6,
      roleConfig: (game.role_config as RoleConfig) || {}
    };
    setSelectedGameConfig(config);
    if (pendingTemplateRef.current) {
      handleTemplateSelect(pendingTemplateRef.current);
      pendingTemplateRef.current = null;
    } else {
      setRoleEntries(roleConfigToEntries(config.roleConfig));
    }
  };

  const fetchManagedGames = async () => {
    try {
      const [permissionsData, gamesData] = await Promise.all([
        committeeService.getMyPermissions(uniId),
        publicService.getGames(),
      ]);

      const permissions = permissionsData.permissions;

      // Get unique game IDs where user has manage_teams permission.
      // -1 is a sentinel meaning "all games" (admin or global manage_teams with no game_id restriction).
      const managedGameIds = new Set<number>();
      permissions.forEach((perm: any) => {
        if (perm.permission_type === 'admin') {
          managedGameIds.add(-1);
        } else if (perm.permission_type === 'manage_teams') {
          if (perm.game_id) {
            managedGameIds.add(perm.game_id);
          } else {
            // Global manage_teams (no game restriction) - treat same as admin
            managedGameIds.add(-1);
          }
        }
      });

      const allGames = gamesData.games;

      // Filter to only games user can manage (or all if admin)
      const filteredGames = managedGameIds.has(-1)
        ? allGames
        : allGames.filter((game: Game) => managedGameIds.has(game.game_id));

      setGames(filteredGames);

      // Auto-select if only one game
      if (filteredGames.length === 1) {
        setFormData(prev => ({ ...prev, game_id: filteredGames[0].game_id.toString() }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load games. Please try again.');
    }
  };

  // Role configuration helpers
  const addRole = () => {
    // If team max is met, create as preference-only (count 0)
    const isMaxMet = selectedGameConfig && getTotalPlayers() >= selectedGameConfig.maxTeamSize;
    const newRole: RoleEntry = {
      id: `role_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: `Role ${roleEntries.length + 1}`,
      count: isMaxMet ? 0 : 1,
    };
    setRoleEntries(prev => [...prev, newRole]);
  };

  const updateRoleName = (id: string, newName: string) => {
    setRoleEntries(prev => prev.map(role =>
      role.id === id ? { ...role, name: newName } : role
    ));
  };

  const updateRoleCount = (id: string, count: number) => {
    if (count < 0) return; // Allow 0 count (role exists for selection but no team slots)
    // Check if this would exceed max team size
    const currentTotal = roleEntries.reduce((sum, r) => r.id === id ? sum : sum + r.count, 0);
    if (selectedGameConfig && currentTotal + count > selectedGameConfig.maxTeamSize) {
      return; // Don't allow exceeding max team size
    }
    setRoleEntries(prev => prev.map(role =>
      role.id === id ? { ...role, count } : role
    ));
  };

  const removeRole = (id: string) => {
    if (id === FLEX_ROLE_ID) return; // Flex is permanent
    setRoleEntries(prev => prev.filter(role => role.id !== id));
  };

  const getTotalPlayers = () => {
    return roleEntries.reduce((sum, role) => sum + role.count, 0);
  };

  const canAddMorePlayers = () => {
    if (!selectedGameConfig) return true;
    return getTotalPlayers() < selectedGameConfig.maxTeamSize;
  };

  const addCustomField = () => {
    const newField: CustomField = {
      field_id: `field_${Date.now()}`,
      label: '',
      type: 'text',
      required: false,
      options: [],
    };
    setCustomFields([...customFields, newField]);
  };

  const updateCustomField = (index: number, updates: Partial<CustomField>) => {
    const updated = [...customFields];
    updated[index] = { ...updated[index], ...updates };

    // If setting isPrimaryRank to true, unset it on all other rank_selectors
    if (updates.isPrimaryRank === true) {
      updated.forEach((field, i) => {
        if (i !== index && field.type === 'rank_selector') {
          field.isPrimaryRank = false;
        }
      });
    }

    setCustomFields(updated);
  };

  // Get available roles from role entries for role_selector
  // Always includes "Flex" as a special option meaning any position
  const getAvailableRoles = (): string[] => {
    const roles = roleEntries.map(r => r.name).filter(name => name.trim() !== '');
    // Add Flex if not already present
    if (!roles.some(r => r.toLowerCase() === 'flex')) {
      roles.push('Flex');
    }
    return roles;
  };

  const hasRolesConfigured = (): boolean => {
    return roleEntries.some(r => r.name.trim() !== '');
  };

  // Check if the selected game supports characters
  const gameSupportsCharacters = (): boolean => {
    if (!formData.game_id) return true;
    const selectedGame = games.find(g => g.game_id.toString() === formData.game_id);
    if (!selectedGame) return true;
    // CS2 and Rocket League don't have characters
    const noCharacterGames = ['Counter-Strike 2', 'Rocket League'];
    return !noCharacterGames.includes(selectedGame.game_name);
  };

  const removeCustomField = (index: number) => {
    setCustomFields(customFields.filter((_, i) => i !== index));
  };

  const addOption = (fieldIndex: number) => {
    const updated = [...customFields];
    if (!updated[fieldIndex].options) {
      updated[fieldIndex].options = [];
    }
    updated[fieldIndex].options!.push('');
    setCustomFields(updated);
  };

  const updateOption = (fieldIndex: number, optionIndex: number, value: string) => {
    const updated = [...customFields];
    updated[fieldIndex].options![optionIndex] = value;
    setCustomFields(updated);
  };

  const removeOption = (fieldIndex: number, optionIndex: number) => {
    const updated = [...customFields];
    updated[fieldIndex].options = updated[fieldIndex].options!.filter((_, i) => i !== optionIndex);
    setCustomFields(updated);
  };

  // Get fields that will show on the player card, sorted by cardOrder
  // Excludes core fields which are shown in the header
  const getCardFields = (): CustomField[] => {
    return customFields
      .filter(f => !f.isCore && (f.showOnCard || f.type === 'multiselect_characters'))
      .sort((a, b) => (a.cardOrder ?? 999) - (b.cardOrder ?? 999));
  };

  // Update card order when showOnCard changes
  const handleShowOnCardChange = (fieldIndex: number, showOnCard: boolean) => {
    const updated = [...customFields];
    updated[fieldIndex].showOnCard = showOnCard;

    if (showOnCard) {
      // Assign the next available cardOrder
      const maxOrder = Math.max(0, ...customFields.filter(f => f.showOnCard).map(f => f.cardOrder ?? 0));
      updated[fieldIndex].cardOrder = maxOrder + 1;
    } else {
      // Remove cardOrder
      delete updated[fieldIndex].cardOrder;
    }

    setCustomFields(updated);
  };

  // Move a card field up in the display order
  const moveCardFieldUp = (field: CustomField) => {
    const cardFields = getCardFields();
    const currentIndex = cardFields.findIndex(f => f.field_id === field.field_id);
    if (currentIndex <= 0) return;

    const prevField = cardFields[currentIndex - 1];
    const updated = customFields.map(f => {
      if (f.field_id === field.field_id) {
        return { ...f, cardOrder: prevField.cardOrder };
      }
      if (f.field_id === prevField.field_id) {
        return { ...f, cardOrder: field.cardOrder };
      }
      return f;
    });
    setCustomFields(updated);
  };

  // Move a card field down in the display order
  const moveCardFieldDown = (field: CustomField) => {
    const cardFields = getCardFields();
    const currentIndex = cardFields.findIndex(f => f.field_id === field.field_id);
    if (currentIndex >= cardFields.length - 1) return;

    const nextField = cardFields[currentIndex + 1];
    const updated = customFields.map(f => {
      if (f.field_id === field.field_id) {
        return { ...f, cardOrder: nextField.cardOrder };
      }
      if (f.field_id === nextField.field_id) {
        return { ...f, cardOrder: field.cardOrder };
      }
      return f;
    });
    setCustomFields(updated);
  };

  // Get display name for a field type
  const getFieldDisplayName = (field: CustomField): string => {
    if (field.type === 'multiselect_characters') return 'Mains';
    if (field.type === 'rank_selector') return field.label || 'Rank';
    if (field.type === 'role_selector') return field.label || 'Role';
    return field.label || 'Field';
  };

  // Apply template to form
  const handleTemplateSelect = (template: Template | null) => {
    setSelectedTemplate(template);

    if (template) {
      // Apply role config from template
      if (template.custom_role_config) {
        // Convert template format to role entries
        const entries: RoleEntry[] = Object.entries(template.custom_role_config).map(([role, config]) => ({
          id: `role_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: role,
          count: config.count,
          description: (config as any).description,
        }));
        setRoleEntries(entries);
        setUseCustomRoles(true);
      }

      // Apply custom fields if template has them
      // Always preserve core fields (like in_game_name)
      if (template.custom_fields && template.custom_fields.length > 0) {
        const coreFields = getDefaultFields().filter(f => f.isCore);
        const templateNonCoreFields = template.custom_fields.filter(f => !f.isCore && f.field_id !== 'in_game_name');
        setCustomFields([...coreFields, ...templateNonCoreFields]);
      }
    } else {
      // Clear template-applied settings
      if (selectedGameConfig) {
        setRoleEntries(roleConfigToEntries(selectedGameConfig.roleConfig));
      }
      setUseCustomRoles(false);
      setCustomFields(getDefaultFields());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    const errors: Record<string, string> = {};
    if (!formData.game_id) {
      errors.game_id = 'Please select a game';
    }
    if (!formData.title.trim()) {
      errors.title = 'Title is required';
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      setTimeout(() => {
        const firstKey = Object.keys(errors)[0];
        document.getElementById(`field-${firstKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 0);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const payload: Record<string, unknown> = {
        game_id: parseInt(formData.game_id),
        title: formData.title.trim(),
        description: formData.description.trim() || undefined,
        max_signups: formData.max_signups ? parseInt(formData.max_signups) : undefined,
        signup_deadline: formData.signup_deadline || undefined,
        custom_fields: customFields,
        auto_accept: formData.auto_accept,
        custom_role_config: useCustomRoles ? entriesToRoleConfig(roleEntries) : undefined,
        character_role_mappings: Object.keys(characterMappings).length > 0 ? characterMappings : undefined,
        template_id: selectedTemplate?.template_id || undefined,
        create_discord_scheduled_event: formData.create_discord_scheduled_event,
      };

      const data = await committeeService.createTrial(uniId, payload);

      // Success - show the trial URL
      if (data.public_url) {
        setCreatedTrialUrl(data.public_url);
      }
      onTrialCreated();
      setIsLoading(false);
    } catch (err: any) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!createdTrialUrl) return;

    try {
      const fullUrl = `${window.location.origin}${createdTrialUrl}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch {
      // Non-critical - clipboard API may be blocked in some contexts
    }
  };

  const handleClose = () => {
    pendingTemplateRef.current = null;
    setFormData({
      game_id: '',
      title: '',
      description: '',
      max_signups: '',
      signup_deadline: '',
      auto_accept: true,
      create_discord_scheduled_event: false,
    });
    setCustomFields(getDefaultFields());
    setValidationErrors({});
    setError(null);
    setCreatedTrialUrl(null);
    setCopySuccess(false);
    setUseCustomRoles(false);
    setRoleEntries([]);
    setSelectedGameConfig(null);
    setSelectedTemplate(null);
    // Reset character mappings and template save state
    setCharacterMappings({});
    setShowMappingModal(false);
    setShowSaveTemplateModal(false);
    setTemplateName('');
    setTemplateDescription('');
    setSavingTemplate(false);
    onClose();
  };

  // Get role config in format needed for CharacterRoleMappingModal
  const getRoleConfigForModal = () => {
    const config: { [key: string]: { count: number; displayName?: string } } = {};
    roleEntries.forEach((role) => {
      if (role.name.trim()) {
        config[role.name.trim()] = { count: role.count };
      }
    });
    return config;
  };

  // Save current configuration as a template
  const saveAsTemplate = async () => {
    if (!templateName.trim()) {
      setError('Template name is required');
      return;
    }

    if (templateName.trim().length < 3) {
      setError('Template name must be at least 3 characters');
      return;
    }

    if (!formData.game_id) {
      setError('Please select a game first');
      return;
    }

    setSavingTemplate(true);
    setError(null);

    try {
      // Build role config in template format
      const templateRoleConfig: { [key: string]: { count: number; displayName?: string } } = {};
      roleEntries.forEach((role) => {
        if (role.name.trim()) {
          templateRoleConfig[role.name.trim()] = { count: role.count };
        }
      });

      const payload = {
        template_name: templateName.trim(),
        template_description: templateDescription.trim() || undefined,
        game_id: parseInt(formData.game_id),
        custom_role_config: templateRoleConfig,
        custom_fields: customFields,
        character_role_mappings: Object.keys(characterMappings).length > 0 ? characterMappings : undefined,
      };

      await templatesService.createTemplateRaw(payload);
      // Success - close the save template modal
      setShowSaveTemplateModal(false);
      setTemplateName('');
      setTemplateDescription('');
      // Could show a success message here
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingTemplate(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div
        className="rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: homeTheme.background.secondary }}
      >
        {createdTrialUrl ? (
          // Success Screen
          <div>
            <div className="p-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: '#10b981' }}>
                  <svg className="w-6 h-6" fill="none" stroke="white" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
                  Trial Created Successfully!
                </h2>
              </div>
              <p className="mt-1" style={{ color: homeTheme.text.secondary }}>
                Share this link with players to sign up for trials
              </p>
            </div>

            <div className="p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                  Public Sign-up URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}${createdTrialUrl}`}
                    className="flex-1 px-4 py-2 rounded-lg border"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  />
                  <button
                    onClick={handleCopyLink}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: copySuccess ? '#10b981' : homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    {copySuccess ? (
                      <span className="flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        Copied!
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        Copy Link
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-lg" style={{ backgroundColor: `${homeTheme.accents.primary}11` }}>
                <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                  <strong>Next steps:</strong> Share this link on social media, Discord, or email it to potential players. You can manage signups from the Trials dashboard.
                </p>
              </div>
            </div>

            <div className="p-6 border-t flex justify-end" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <button
                onClick={handleClose}
                className="px-6 py-2 rounded-lg font-medium transition-colors"
                style={{
                  backgroundColor: homeTheme.accents.primary,
                  color: 'white',
                }}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          // Create Form
          <form onSubmit={handleSubmit}>
            {/* Header */}
            <div className="p-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
                Create New Trial
              </h2>
              <p className="mt-1" style={{ color: homeTheme.text.secondary }}>
                Set up a new trial session for player recruitment
              </p>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6">
            {error && (
              <div className="p-4 rounded-lg border" style={{ backgroundColor: '#fee2e2', borderColor: '#ef4444', color: '#7f1d1d' }}>
                {error}
              </div>
            )}

            {/* Game Selection */}
            <div id="field-game_id">
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                Game <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <GameSelect
                games={games}
                value={formData.game_id}
                onChange={(id) => {
                  setFormData({ ...formData, game_id: id });
                  setValidationErrors({ ...validationErrors, game_id: '' });
                }}
                placeholder="Select a game…"
                style={{
                  '--gs-bg': homeTheme.background.primary,
                  '--gs-border': validationErrors.game_id ? '#ef4444' : `${homeTheme.accents.primary}33`,
                  '--gs-text': homeTheme.text.primary,
                  '--gs-muted': homeTheme.text.muted,
                } as React.CSSProperties}
              />
              {validationErrors.game_id && (
                <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>{validationErrors.game_id}</p>
              )}
            </div>

            {/* Template Selection */}
            {formData.game_id && (
              <div
                className="p-4 rounded-lg border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                <div className="mb-3">
                  <label className="block text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                    Use a Template (Optional)
                  </label>
                  <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                    Templates pre-configure roles and questions. You can still customise after selecting.
                  </p>
                </div>
                <TemplateSelector
                  gameId={parseInt(formData.game_id)}
                  onSelect={handleTemplateSelect}
                  selectedTemplateId={selectedTemplate?.template_id}
                />
                {selectedTemplate && (
                  <div
                    className="mt-3 p-3 rounded-lg flex items-center justify-between"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
                  >
                    <div>
                      <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                        Using: {selectedTemplate.template_name}
                      </p>
                      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                        by {selectedTemplate.creator_name || 'Unknown'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTemplateSelect(null)}
                      className="text-sm px-2 py-1 rounded"
                      style={{ color: homeTheme.accents.primary }}
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Role Configuration */}
            {selectedGameConfig && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <label className="block text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                      Team Roles
                    </label>
                    <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                      Each role's slot count is how many of that role you are recruiting. Set count to 0 to let players express a preference for that role without reserving spots. Example for Overwatch 2: Tank at 1, DPS at 2, Support at 2, and Flex at 0 for players willing to fill any role.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCustomRoles}
                      onChange={(e) => {
                        setUseCustomRoles(e.target.checked);
                        if (!e.target.checked && selectedGameConfig) {
                          setRoleEntries(roleConfigToEntries(selectedGameConfig.roleConfig));
                        }
                      }}
                      style={{ accentColor: homeTheme.accents.primary }}
                    />
                    <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                      Customise roles
                    </span>
                  </label>
                </div>

                <div
                  className="p-4 rounded-lg border"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}22`,
                    opacity: useCustomRoles ? 1 : 0.7,
                  }}
                >
                  {roleEntries.length === 0 ? (
                    <p className="text-sm text-center py-4" style={{ color: homeTheme.text.muted }}>
                      No roles defined. All players will be "Flex".
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {roleEntries.map((role) => {
                        const isFlex = role.id === FLEX_ROLE_ID;
                        return (
                        <div
                          key={role.id}
                          className="rounded-lg p-3 border space-y-2"
                          style={{
                            opacity: (!isFlex && role.count === 0) ? 0.8 : 1,
                            borderColor: isFlex ? `${homeTheme.accents.secondary}44` : `${homeTheme.accents.primary}22`,
                            backgroundColor: homeTheme.background.secondary,
                          }}
                        >
                          <div className="flex items-center gap-3">
                            {isFlex ? (
                              <span
                                className="flex-1 px-3 py-2 rounded border text-sm font-medium"
                                style={{
                                  backgroundColor: homeTheme.background.primary,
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
                                onChange={(e) => updateRoleName(role.id, e.target.value)}
                                disabled={!useCustomRoles}
                                className="flex-1 px-3 py-2 rounded border text-sm"
                                style={{
                                  backgroundColor: homeTheme.background.primary,
                                  borderColor: `${homeTheme.accents.primary}33`,
                                  color: homeTheme.text.primary,
                                }}
                                placeholder="Role name"
                              />
                            )}
                            {role.count === 0 && (
                              <span
                                className="text-xs px-2 py-0.5 rounded shrink-0"
                                style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary }}
                              >
                                pref. only
                              </span>
                            )}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateRoleCount(role.id, role.count - 1)}
                                disabled={!useCustomRoles || role.count <= 0}
                                className="w-8 h-8 rounded flex items-center justify-center disabled:opacity-40"
                                style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.primary }}
                              >
                                -
                              </button>
                              <span
                                className="w-8 text-center font-medium"
                                style={{ color: homeTheme.text.primary }}
                              >
                                {role.count}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateRoleCount(role.id, role.count + 1)}
                                disabled={!useCustomRoles || !canAddMorePlayers()}
                                className="w-8 h-8 rounded flex items-center justify-center disabled:opacity-40"
                                style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.primary }}
                              >
                                +
                              </button>
                            </div>
                            {!isFlex && (
                              <button
                                type="button"
                                onClick={() => removeRole(role.id)}
                                disabled={!useCustomRoles}
                                className="text-sm px-2 disabled:opacity-40 shrink-0"
                                style={{ color: '#ef4444' }}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          {isFlex ? (
                            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                              Flex means the player is comfortable in any role. Set count to 0 if you have no dedicated Flex spots but still want players to declare it. This role cannot be deleted.
                            </p>
                          ) : (
                          <input
                            type="text"
                            value={role.description || ''}
                            onChange={(e) => updateRoleDescription(role.id, e.target.value)}
                            disabled={!useCustomRoles}
                            className="w-full px-3 py-1.5 rounded border text-xs"
                            style={{
                              backgroundColor: homeTheme.background.primary,
                              borderColor: `${homeTheme.accents.primary}22`,
                              color: homeTheme.text.secondary,
                            }}
                            placeholder="Role description shown to applicants (optional) - e.g. 'Frontline tank who creates space and soaks damage for the team'"
                          />
                          )}
                        </div>
                        );
                      })}
                      <p className="text-xs mt-2" style={{ color: homeTheme.text.muted }}>
                        Descriptions appear as a tooltip on the signup form when players choose their role.
                      </p>
                    </div>
                  )}

                  {useCustomRoles && (
                    <div className="mt-3 pt-3 border-t flex items-center justify-between" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                      <button
                        type="button"
                        onClick={addRole}
                        className="text-sm font-medium"
                        style={{ color: homeTheme.accents.primary }}
                      >
                        + Add Role {!canAddMorePlayers() && '(preference only)'}
                      </button>
                      <span
                        className="text-sm"
                        style={{
                          color: getTotalPlayers() > (selectedGameConfig?.maxTeamSize || 99)
                            ? '#ef4444'
                            : homeTheme.text.muted
                        }}
                      >
                        Total: {getTotalPlayers()} / {selectedGameConfig?.maxTeamSize || '?'} max
                      </span>
                    </div>
                  )}

                  {/* Configure Characters Button */}
                  {roleEntries.length > 0 && (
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
                          Configure Characters
                          {Object.keys(characterMappings).length > 0 && (
                            <span
                              className="px-1.5 py-0.5 rounded text-xs"
                              style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
                            >
                              {Object.keys(characterMappings).length}
                            </span>
                          )}
                        </button>
                      </div>

                      {/* Character mapping summary */}
                      {Object.keys(characterMappings).length > 0 && (
                        <div
                          className="mt-3 p-3 rounded-lg"
                          style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
                        >
                          <p className="text-xs mb-2" style={{ color: homeTheme.text.secondary }}>
                            Configured mappings:
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(characterMappings).map(([role, ids]) => (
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
              </div>
            )}

            {/* Title */}
            <div id="field-title">
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                Trial Title <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => {
                  setFormData({ ...formData, title: e.target.value });
                  setValidationErrors({ ...validationErrors, title: '' });
                }}
                className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: validationErrors.title ? '#ef4444' : `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
                placeholder="e.g., Spring 2026 Valorant Trials"
              />
              {validationErrors.title && (
                <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>{validationErrors.title}</p>
              )}
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={4}
                className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
                placeholder="Describe what you're looking for in new players..."
              />
            </div>

            {/* Max Signups */}
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                Maximum Signups (Optional)
              </label>
              <input
                type="number"
                min="1"
                value={formData.max_signups}
                onChange={(e) => setFormData({ ...formData, max_signups: e.target.value })}
                className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
                placeholder="Leave empty for unlimited"
              />
              <p className="mt-1 text-sm" style={{ color: homeTheme.text.muted }}>
                Leave empty to accept unlimited signups
              </p>
            </div>

            {/* Signup Deadline */}
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                Signup Deadline (Optional)
              </label>
              <input
                type="datetime-local"
                value={formData.signup_deadline}
                onChange={(e) => setFormData({ ...formData, signup_deadline: e.target.value })}
                className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              />
              <p className="mt-1 text-sm" style={{ color: homeTheme.text.muted }}>
                Leave empty for no deadline
              </p>
            </div>

            {/* Discord Scheduled Event - only shown when a Discord server is linked */}
            {discordGuildLinked && (
              <div>
                <label
                  className="flex items-start gap-3 p-4 rounded-lg border cursor-pointer transition-colors"
                  style={{
                    backgroundColor: formData.create_discord_scheduled_event ? `${homeTheme.accents.primary}11` : homeTheme.background.primary,
                    borderColor: formData.create_discord_scheduled_event ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={formData.create_discord_scheduled_event}
                    onChange={(e) => setFormData({ ...formData, create_discord_scheduled_event: e.target.checked })}
                    className="w-5 h-5 mt-0.5 shrink-0"
                    style={{ accentColor: homeTheme.accents.primary }}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                        Publish as Discord Scheduled Event
                      </span>
                      {/* Discord icon */}
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2' }}>
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.044.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
                      </svg>
                    </div>
                    <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
                      Creates a visible Scheduled Event in your Discord server. Requires a signup deadline to be set above.
                    </p>
                    {formData.create_discord_scheduled_event && !formData.signup_deadline && (
                      <p className="text-sm mt-1 font-medium" style={{ color: '#f59e0b' }}>
                        A signup deadline is required to publish a Discord event.
                      </p>
                    )}
                  </div>
                </label>
              </div>
            )}

            {/* Auto Accept */}
            <div>
              <label className="flex items-center gap-3 p-4 rounded-lg border cursor-pointer transition-colors hover:bg-opacity-50" style={{
                backgroundColor: formData.auto_accept ? `${homeTheme.accents.primary}11` : homeTheme.background.primary,
                borderColor: formData.auto_accept ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
              }}>
                <input
                  type="checkbox"
                  checked={formData.auto_accept}
                  onChange={(e) => setFormData({ ...formData, auto_accept: e.target.checked })}
                  className="w-5 h-5"
                  style={{ accentColor: homeTheme.accents.primary }}
                />
                <div>
                  <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                    Auto-accept applications
                  </span>
                  <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
                    Automatically accept all signups. You can disapprove them later if needed.
                  </p>
                </div>
              </label>
            </div>

            {/* Signup Questions */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <label className="block text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                    Signup Questions
                  </label>
                  <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                    Customise what information you want to collect from applicants. Edit, remove, or add questions as needed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addCustomField}
                  className="px-3 py-1 rounded-lg text-sm font-medium transition-colors"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}22`,
                    color: homeTheme.accents.primary,
                  }}
                >
                  + Add Question
                </button>
              </div>

              {customFields.length > 0 && (
                <div className="space-y-4">
                  {customFields.map((field, fieldIndex) => (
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
                          <h4 className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                            Question {fieldIndex + 1}
                          </h4>
                          {field.isCore && (
                            <span
                              className="text-xs px-2 py-0.5 rounded"
                              style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                            >
                              Required
                            </span>
                          )}
                        </div>
                        {!field.isCore && (
                          <button
                            type="button"
                            onClick={() => removeCustomField(fieldIndex)}
                            className="text-sm"
                            style={{ color: '#ef4444' }}
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="space-y-3">
                        {/* Field Label */}
                        <div>
                          <input
                            type="text"
                            value={field.label}
                            onChange={(e) => updateCustomField(fieldIndex, { label: e.target.value })}
                            placeholder="Question text (e.g., Preferred Weapon Type)"
                            className="w-full px-3 py-2 rounded border text-sm"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                            }}
                          />
                        </div>

                        {/* Field Type and Required */}
                        <div className="grid grid-cols-2 gap-3">
                          <select
                            value={field.type}
                            onChange={(e) => updateCustomField(fieldIndex, { type: e.target.value as CustomField['type'] })}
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
                            {gameSupportsCharacters() && (
                              <option value="multiselect_characters">Character Selector</option>
                            )}
                            <option value="rank_selector">Rank Selector</option>
                            {hasRolesConfigured() && (
                              <option value="role_selector">Role Selector</option>
                            )}
                          </select>

                          <label className="flex items-center gap-2 px-3 py-2 rounded border" style={{
                            backgroundColor: homeTheme.background.secondary,
                            borderColor: `${homeTheme.accents.primary}33`,
                            opacity: field.isCore ? 0.6 : 1,
                          }}>
                            <input
                              type="checkbox"
                              disabled={field.isCore}
                              checked={field.required}
                              onChange={(e) => updateCustomField(fieldIndex, { required: e.target.checked })}
                              style={{ accentColor: homeTheme.accents.primary }}
                            />
                            <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                              Required
                            </span>
                          </label>
                        </div>

                        {/* Show on Card option - available for non-core field types */}
                        {!field.isCore && (
                          <label className="flex items-center gap-2 px-3 py-2 rounded border" style={{
                            backgroundColor: homeTheme.background.secondary,
                            borderColor: `${homeTheme.accents.primary}33`,
                          }}>
                            <input
                              type="checkbox"
                              checked={field.showOnCard || false}
                              onChange={(e) => handleShowOnCardChange(fieldIndex, e.target.checked)}
                              style={{ accentColor: homeTheme.accents.primary }}
                            />
                            <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                              Show on Player Card
                            </span>
                          </label>
                        )}
                        {field.isCore && (
                          <p className="text-xs px-3 py-2" style={{ color: homeTheme.text.muted }}>
                            This field always appears on the player card header.
                          </p>
                        )}

                        {/* Options for Select Type */}
                        {field.type === 'select' && (
                          <div className="mt-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>
                                Options
                              </span>
                              <button
                                type="button"
                                onClick={() => addOption(fieldIndex)}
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
                                  onChange={(e) => updateOption(fieldIndex, optionIndex, e.target.value)}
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
                                  onClick={() => removeOption(fieldIndex, optionIndex)}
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
                            <p className="text-sm mb-2" style={{ color: homeTheme.text.secondary }}>
                              Players will select from a platform-wide list of characters for this game.
                            </p>
                            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                              Character lists are managed by platform administrators and automatically updated when new characters are released.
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
                              <p className="text-sm mb-2" style={{ color: homeTheme.text.secondary }}>
                                Players will select their rank from the official ranking system for this game.
                              </p>
                              <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                                Rank icons and tiers are managed by platform administrators and include all competitive ranks (Bronze through Champion, etc.).
                              </p>
                            </div>
                            <label className="flex items-center gap-2 px-3 py-2 rounded border" style={{
                              backgroundColor: field.isPrimaryRank ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
                              borderColor: field.isPrimaryRank ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                            }}>
                              <input
                                type="checkbox"
                                checked={field.isPrimaryRank || false}
                                onChange={(e) => updateCustomField(fieldIndex, { isPrimaryRank: e.target.checked })}
                                style={{ accentColor: homeTheme.accents.primary }}
                              />
                              <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                                Primary Rank (for sorting/filtering)
                              </span>
                            </label>
                            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                              Only one rank can be the primary rank. This determines the rank badge shown on player cards and enables sorting players by rank.
                            </p>
                            <label className="flex items-center gap-2 px-3 py-2 rounded border mt-3" style={{
                              backgroundColor: field.requireEvidence ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
                              borderColor: field.requireEvidence ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                            }}>
                              <input
                                type="checkbox"
                                checked={field.requireEvidence || false}
                                onChange={(e) => updateCustomField(fieldIndex, { requireEvidence: e.target.checked, evidenceRequired: e.target.checked ? field.evidenceRequired : false })}
                                style={{ accentColor: homeTheme.accents.primary }}
                              />
                              <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                                Require rank evidence
                              </span>
                            </label>
                            {field.requireEvidence && (
                              <div className="ml-4 mt-2 space-y-2">
                                <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                                  Players can upload a screenshot or paste a tracker link (e.g. tracker.gg) to verify their rank.
                                </p>
                                <label className="flex items-center gap-2 px-3 py-2 rounded border" style={{
                                  backgroundColor: homeTheme.background.secondary,
                                  borderColor: `${homeTheme.accents.primary}33`,
                                }}>
                                  <input
                                    type="checkbox"
                                    checked={field.evidenceRequired || false}
                                    onChange={(e) => updateCustomField(fieldIndex, { evidenceRequired: e.target.checked })}
                                    style={{ accentColor: homeTheme.accents.primary }}
                                  />
                                  <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                                    Evidence is mandatory
                                  </span>
                                </label>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Options for Role Selector Type */}
                        {field.type === 'role_selector' && (
                          <div
                            className="mt-3 p-3 rounded-lg"
                            style={{ backgroundColor: hasRolesConfigured() ? `${homeTheme.accents.primary}11` : '#ef444411' }}
                          >
                            {!hasRolesConfigured() && (
                              <p className="text-sm mb-2 font-medium" style={{ color: '#ef4444' }}>
                                No roles are configured for this trial. Add roles in the Roles section above before using a Role Selector field.
                              </p>
                            )}
                            <p className="text-sm mb-2" style={{ color: homeTheme.text.secondary }}>
                              Players select one preferred team role. "Flex" is always available as a special option meaning they can play any role.
                            </p>
                            <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
                              This allows you to filter and organise players by their preferred role when reviewing signups.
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
              )}
            </div>

            {/* Player Card Layout */}
            {getCardFields().length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <label className="block text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                      Player Card Layout
                    </label>
                    <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                      Configure the order of fields shown on each player's card. Drag to reorder.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Field Order List */}
                  <div
                    className="p-4 rounded-lg border"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}22`,
                    }}
                  >
                    <p className="text-xs font-medium mb-3" style={{ color: homeTheme.text.secondary }}>
                      Field Order (top to bottom)
                    </p>
                    <div className="space-y-2">
                      {getCardFields().map((field, index) => (
                        <div
                          key={field.field_id}
                          className="flex items-center gap-2 p-2 rounded border"
                          style={{
                            backgroundColor: homeTheme.background.secondary,
                            borderColor: `${homeTheme.accents.primary}22`,
                          }}
                        >
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              onClick={() => moveCardFieldUp(field)}
                              disabled={index === 0}
                              className="w-5 h-4 flex items-center justify-center rounded text-xs disabled:opacity-30 hover:bg-black/10"
                              style={{ color: homeTheme.text.muted }}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              onClick={() => moveCardFieldDown(field)}
                              disabled={index === getCardFields().length - 1}
                              className="w-5 h-4 flex items-center justify-center rounded text-xs disabled:opacity-30 hover:bg-black/10"
                              style={{ color: homeTheme.text.muted }}
                            >
                              ▼
                            </button>
                          </div>
                          <span className="text-sm flex-1" style={{ color: homeTheme.text.primary }}>
                            {getFieldDisplayName(field)}
                          </span>
                          <span
                            className="text-xs px-2 py-0.5 rounded"
                            style={{
                              backgroundColor: `${homeTheme.accents.primary}22`,
                              color: homeTheme.text.muted,
                            }}
                          >
                            {field.type === 'multiselect_characters' ? 'icons' :
                             field.type === 'rank_selector' ? 'rank' :
                             field.type === 'role_selector' ? 'role' :
                             field.type === 'textarea' ? 'long text' :
                             field.type === 'select' ? 'choice' : 'text'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mock Player Card Preview */}
                  <div
                    className="p-4 rounded-lg border"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}22`,
                    }}
                  >
                    <p className="text-xs font-medium mb-3" style={{ color: homeTheme.text.secondary }}>
                      Preview
                    </p>
                    <div
                      className="rounded-xl border p-4"
                      style={{
                        backgroundColor: homeTheme.background.secondary,
                        borderColor: `${homeTheme.accents.primary}22`,
                      }}
                    >
                      {/* Header with name and status */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          {/* Show rank badge if there's a primary rank field */}
                          {customFields.some(f => f.type === 'rank_selector' && f.isPrimaryRank) && (
                            <div
                              className="w-8 h-8 rounded flex items-center justify-center"
                              style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
                            >
                              <span className="text-xs" style={{ color: homeTheme.accents.primary }}>🏆</span>
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-sm" style={{ color: homeTheme.text.primary }}>Player Name</p>
                            <p className="text-xs" style={{ color: homeTheme.text.muted }}>IGN • email@example.com</p>
                          </div>
                        </div>
                        <span
                          className="px-2 py-0.5 rounded-full text-xs"
                          style={{ backgroundColor: '#f59e0b', color: 'white' }}
                        >
                          Pending
                        </span>
                      </div>

                      {/* Card fields in configured order */}
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        {getCardFields().map(field => (
                          <div key={field.field_id}>
                            <p className="font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                              {getFieldDisplayName(field)}
                            </p>
                            {field.type === 'multiselect_characters' ? (
                              <div className="flex gap-1">
                                <div
                                  className="w-6 h-6 rounded border"
                                  style={{
                                    backgroundColor: homeTheme.background.tertiary,
                                    borderColor: homeTheme.accents.primary,
                                  }}
                                />
                                <div
                                  className="w-6 h-6 rounded border"
                                  style={{
                                    backgroundColor: homeTheme.background.tertiary,
                                    borderColor: `${homeTheme.accents.primary}33`,
                                  }}
                                />
                                <div
                                  className="w-6 h-6 rounded border"
                                  style={{
                                    backgroundColor: homeTheme.background.tertiary,
                                    borderColor: `${homeTheme.accents.primary}33`,
                                  }}
                                />
                              </div>
                            ) : field.type === 'rank_selector' ? (
                              <p style={{ color: homeTheme.text.primary }}>Diamond 2</p>
                            ) : field.type === 'role_selector' ? (
                              <p style={{ color: homeTheme.text.primary }}>
                                {roleEntries.length > 0 ? roleEntries[0].name : 'DPS'}
                              </p>
                            ) : field.type === 'textarea' ? (
                              <p style={{ color: homeTheme.text.primary }} className="truncate">Sample long text...</p>
                            ) : field.type === 'select' ? (
                              <p style={{ color: homeTheme.text.primary }}>
                                {field.options && field.options.length > 0 ? field.options[0] : 'Option 1'}
                              </p>
                            ) : (
                              <p style={{ color: homeTheme.text.primary }}>Sample text</p>
                            )}
                          </div>
                        ))}
                        <div>
                          <p className="font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Signed Up</p>
                          <p style={{ color: homeTheme.text.primary }}>Today</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* No primary rank warning */}
          {customFields.some(f => f.type === 'rank_selector') && !customFields.some(f => f.type === 'rank_selector' && f.isPrimaryRank) && (
            <div className="px-6 pb-2">
              <div
                className="flex items-start gap-2 p-3 rounded-lg text-xs"
                style={{ backgroundColor: '#f59e0b15', border: '1px solid #f59e0b33', color: '#92400e' }}
              >
                <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <span>
                  <strong>No primary rank selected.</strong> Rank-based team sorting will be unavailable when starting this trial. Tick <strong>Primary Rank</strong> on one of your rank questions to enable it.
                </span>
              </div>
            </div>
          )}

          {/* Footer */}
          {error && (
            <div className="px-6 pb-2">
              <div className="p-3 rounded-lg border text-sm" style={{ backgroundColor: '#fee2e2', borderColor: '#ef4444', color: '#7f1d1d' }}>
                {error}
              </div>
            </div>
          )}
          <div className="p-6 border-t flex justify-between" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
            {/* Save as Template button */}
            <button
              type="button"
              onClick={() => setShowSaveTemplateModal(true)}
              disabled={isLoading || !formData.game_id}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: `${homeTheme.accents.secondary}22`,
                color: homeTheme.accents.secondary,
              }}
            >
              Save as Template
            </button>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                className="px-6 py-2 rounded-lg font-medium transition-colors"
                style={{
                  backgroundColor: homeTheme.background.tertiary,
                  color: homeTheme.text.primary,
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: homeTheme.accents.primary,
                  color: 'white',
                }}
              >
                {isLoading ? 'Creating...' : 'Create Trial'}
              </button>
            </div>
          </div>
        </form>
        )}
      </div>

      {/* Character Role Mapping Modal */}
      {formData.game_id && roleEntries.length > 0 && (
        <CharacterRoleMappingModal
          isOpen={showMappingModal}
          onClose={() => setShowMappingModal(false)}
          onSave={setCharacterMappings}
          gameId={parseInt(formData.game_id)}
          gameName={games.find(g => g.game_id.toString() === formData.game_id)?.game_name || ''}
          roleConfig={getRoleConfigForModal()}
          initialMappings={characterMappings}
        />
      )}

      {/* Save as Template Modal */}
      {showSaveTemplateModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
          <div
            className="rounded-xl max-w-md w-full"
            style={{ backgroundColor: homeTheme.background.secondary }}
          >
            <div className="p-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <h3 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>
                Save as Template
              </h3>
              <p className="mt-1 text-sm" style={{ color: homeTheme.text.secondary }}>
                Save this trial configuration as a reusable template
              </p>
            </div>

            <div className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-lg border" style={{ backgroundColor: '#fee2e2', borderColor: '#ef4444', color: '#7f1d1d' }}>
                  {error}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                  Template Name <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                  }}
                  placeholder="e.g., Standard 5v5 Comp"
                  maxLength={200}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                  Description
                </label>
                <textarea
                  value={templateDescription}
                  onChange={(e) => setTemplateDescription(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2 resize-none"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                  }}
                  placeholder="Describe your template configuration..."
                  maxLength={2000}
                />
              </div>

              {/* Summary of what will be saved */}
              <div
                className="p-3 rounded-lg"
                style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
              >
                <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                  This template will include:
                </p>
                <ul className="text-xs space-y-1" style={{ color: homeTheme.text.muted }}>
                  <li>• {roleEntries.length} roles configured</li>
                  <li>• {customFields.length} signup questions</li>
                  {Object.keys(characterMappings).length > 0 && (
                    <li>• Character-role mappings for {Object.keys(characterMappings).length} roles</li>
                  )}
                </ul>
              </div>
            </div>

            <div className="p-6 border-t flex justify-end gap-3" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <button
                type="button"
                onClick={() => {
                  setShowSaveTemplateModal(false);
                  setTemplateName('');
                  setTemplateDescription('');
                  setError(null);
                }}
                disabled={savingTemplate}
                className="px-4 py-2 rounded-lg font-medium transition-colors"
                style={{
                  backgroundColor: homeTheme.background.tertiary,
                  color: homeTheme.text.primary,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveAsTemplate}
                disabled={savingTemplate || !templateName.trim()}
                className="px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: homeTheme.accents.primary,
                  color: 'white',
                }}
              >
                {savingTemplate ? 'Saving...' : 'Save Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreateTrialModal;
