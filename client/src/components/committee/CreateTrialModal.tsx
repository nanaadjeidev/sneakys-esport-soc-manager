import React, { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

interface CreateTrialModalProps {
  isOpen: boolean;
  onClose: () => void;
  uniId: number;
  onTrialCreated: () => void;
}

interface Game {
  game_id: number;
  game_name: string;
  team_size?: number;
  role_config?: Record<string, number>;
}

interface RoleConfig {
  [roleName: string]: number;
}

interface CustomField {
  field_id: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'multiselect_characters';
  required: boolean;
  options?: string[];
}

const CreateTrialModal: React.FC<CreateTrialModalProps> = ({ isOpen, onClose, uniId, onTrialCreated }) => {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTrialUrl, setCreatedTrialUrl] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);

  const [formData, setFormData] = useState({
    game_id: '',
    title: '',
    description: '',
    max_signups: '',
    signup_deadline: '',
    auto_accept: true,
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
      options: []
    },
    {
      field_id: 'current_rank',
      label: 'Current Rank',
      type: 'text',
      required: false,
      options: []
    },
    {
      field_id: 'peak_rank',
      label: 'Peak Rank',
      type: 'text',
      required: false,
      options: []
    },
    {
      field_id: 'roles_positions',
      label: 'Preferred Roles/Positions',
      type: 'text',
      required: false,
      options: []
    },
    {
      field_id: 'main_characters',
      label: 'Main Characters/Agents',
      type: 'multiselect_characters',
      required: true,
      options: []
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

  // Custom role configuration
  const [useCustomRoles, setUseCustomRoles] = useState(false);
  const [customRoleConfig, setCustomRoleConfig] = useState<RoleConfig>({});
  const [selectedGameConfig, setSelectedGameConfig] = useState<{ teamSize: number; roleConfig: RoleConfig } | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchManagedGames();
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
      setCustomRoleConfig({});
    }
  }, [formData.game_id, games]);

  // Fetch game configuration (team size, default roles)
  const fetchGameConfig = async (gameId: number) => {
    try {
      const response = await fetch(`/api/admin/games/${gameId}`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        const config = {
          teamSize: data.game.team_size || 5,
          roleConfig: data.game.role_config || {}
        };
        setSelectedGameConfig(config);
        setCustomRoleConfig(config.roleConfig);
      }
    } catch (err) {
      console.error('Error fetching game config:', err);
    }
  };

  const fetchManagedGames = async () => {
    try {
      // Fetch user's permissions to get games they can manage
      const permissionsRes = await fetch(`/api/committee/${uniId}/my-permissions`, {
        credentials: 'include',
      });

      if (!permissionsRes.ok) {
        throw new Error('Failed to fetch permissions');
      }

      const permissionsData = await permissionsRes.json();
      const permissions = permissionsData.permissions;

      // Get unique game IDs where user has manage_teams permission
      const managedGameIds = new Set<number>();
      permissions.forEach((perm: any) => {
        if (perm.permission_type === 'manage_teams' && perm.game_id) {
          managedGameIds.add(perm.game_id);
        } else if (perm.permission_type === 'admin') {
          // Admin has access to all games - fetch all games
          managedGameIds.add(-1); // Use -1 as a flag for admin
        }
      });

      // Fetch all games
      const gamesRes = await fetch('/api/admin/games', {
        credentials: 'include',
      });

      if (gamesRes.ok) {
        const gamesData = await gamesRes.json();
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
      }
    } catch (err) {
      console.error('Error fetching games:', err);
      setError('Failed to load games. Please try again.');
    }
  };

  // Role configuration helpers
  const addRole = () => {
    const newRoleName = `Role ${Object.keys(customRoleConfig).length + 1}`;
    setCustomRoleConfig(prev => ({ ...prev, [newRoleName]: 1 }));
  };

  const updateRoleName = (oldName: string, newName: string) => {
    if (oldName === newName || !newName.trim()) return;
    const updated: RoleConfig = {};
    Object.entries(customRoleConfig).forEach(([name, count]) => {
      updated[name === oldName ? newName.trim() : name] = count;
    });
    setCustomRoleConfig(updated);
  };

  const updateRoleCount = (roleName: string, count: number) => {
    if (count < 1) return;
    setCustomRoleConfig(prev => ({ ...prev, [roleName]: count }));
  };

  const removeRole = (roleName: string) => {
    const updated = { ...customRoleConfig };
    delete updated[roleName];
    setCustomRoleConfig(updated);
  };

  const getTotalPlayers = () => {
    return Object.values(customRoleConfig).reduce((sum, count) => sum + count, 0);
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
    setCustomFields(updated);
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
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: any = {
        game_id: parseInt(formData.game_id),
        title: formData.title.trim(),
        description: formData.description.trim() || undefined,
        max_signups: formData.max_signups ? parseInt(formData.max_signups) : undefined,
        signup_deadline: formData.signup_deadline || undefined,
        custom_fields: customFields,
        auto_accept: formData.auto_accept,
        custom_role_config: useCustomRoles ? customRoleConfig : undefined,
      };

      const response = await fetch(`/api/committee/${uniId}/trials`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to create trial');
      }

      // Success - show the trial URL
      if (data.public_url) {
        setCreatedTrialUrl(data.public_url);
      }
      onTrialCreated();
      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!createdTrialUrl) return;

    try {
      const fullUrl = `${window.location.origin}${createdTrialUrl}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleClose = () => {
    setFormData({
      game_id: '',
      title: '',
      description: '',
      max_signups: '',
      signup_deadline: '',
      auto_accept: true,
    });
    setCustomFields(getDefaultFields());
    setValidationErrors({});
    setError(null);
    setCreatedTrialUrl(null);
    setCopySuccess(false);
    setUseCustomRoles(false);
    setCustomRoleConfig({});
    setSelectedGameConfig(null);
    onClose();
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
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                Game <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                value={formData.game_id}
                onChange={(e) => {
                  setFormData({ ...formData, game_id: e.target.value });
                  setValidationErrors({ ...validationErrors, game_id: '' });
                }}
                className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: validationErrors.game_id ? '#ef4444' : `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="">Select a game...</option>
                {games.map((game) => (
                  <option key={game.game_id} value={game.game_id}>
                    {game.game_name}
                  </option>
                ))}
              </select>
              {validationErrors.game_id && (
                <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>{validationErrors.game_id}</p>
              )}
            </div>

            {/* Role Configuration */}
            {selectedGameConfig && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <label className="block text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                      Team Roles
                    </label>
                    <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                      Configure the roles for each team (default: {selectedGameConfig.teamSize} players)
                    </p>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCustomRoles}
                      onChange={(e) => {
                        setUseCustomRoles(e.target.checked);
                        if (!e.target.checked) {
                          setCustomRoleConfig(selectedGameConfig.roleConfig);
                        }
                      }}
                      style={{ accentColor: homeTheme.accents.primary }}
                    />
                    <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                      Customize roles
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
                  {Object.entries(customRoleConfig).length === 0 ? (
                    <p className="text-sm text-center py-4" style={{ color: homeTheme.text.muted }}>
                      No roles defined. All players will be "Flex".
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {Object.entries(customRoleConfig).map(([roleName, count]) => (
                        <div key={roleName} className="flex items-center gap-3">
                          <input
                            type="text"
                            value={roleName}
                            onChange={(e) => updateRoleName(roleName, e.target.value)}
                            disabled={!useCustomRoles}
                            className="flex-1 px-3 py-2 rounded border text-sm"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                            }}
                          />
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateRoleCount(roleName, count - 1)}
                              disabled={!useCustomRoles || count <= 1}
                              className="w-8 h-8 rounded flex items-center justify-center disabled:opacity-40"
                              style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}
                            >
                              -
                            </button>
                            <span
                              className="w-8 text-center font-medium"
                              style={{ color: homeTheme.text.primary }}
                            >
                              {count}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateRoleCount(roleName, count + 1)}
                              disabled={!useCustomRoles}
                              className="w-8 h-8 rounded flex items-center justify-center disabled:opacity-40"
                              style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeRole(roleName)}
                            disabled={!useCustomRoles}
                            className="text-sm px-2 disabled:opacity-40"
                            style={{ color: '#ef4444' }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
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
                        + Add Role
                      </button>
                      <span className="text-sm" style={{ color: homeTheme.text.muted }}>
                        Total: {getTotalPlayers()} players per team
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Title */}
            <div>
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
                    Customize what information you want to collect from applicants. Edit, remove, or add questions as needed.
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
                        <h4 className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                          Question {fieldIndex + 1}
                        </h4>
                        <button
                          type="button"
                          onClick={() => removeCustomField(fieldIndex)}
                          className="text-sm"
                          style={{ color: '#ef4444' }}
                        >
                          Remove
                        </button>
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
                            onChange={(e) => updateCustomField(fieldIndex, { type: e.target.value as 'text' | 'textarea' | 'select' | 'multiselect_characters' })}
                            className="px-3 py-2 rounded border text-sm"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                            }}
                          >
                            <option value="text">Short Text</option>
                            <option value="textarea">Long Text</option>
                            <option value="select">Multiple Choice</option>
                            <option value="multiselect_characters">Character Selector</option>
                          </select>

                          <label className="flex items-center gap-2 px-3 py-2 rounded border" style={{
                            backgroundColor: homeTheme.background.secondary,
                            borderColor: `${homeTheme.accents.primary}33`,
                          }}>
                            <input
                              type="checkbox"
                              checked={field.required}
                              onChange={(e) => updateCustomField(fieldIndex, { required: e.target.checked })}
                              style={{ accentColor: homeTheme.accents.primary }}
                            />
                            <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                              Required
                            </span>
                          </label>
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
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="p-6 border-t flex justify-end gap-3" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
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
              disabled={loading}
              className="px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: homeTheme.accents.primary,
                color: 'white',
              }}
            >
              {loading ? 'Creating...' : 'Create Trial'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};

export default CreateTrialModal;
