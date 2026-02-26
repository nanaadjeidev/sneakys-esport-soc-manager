import React, { useState, useEffect } from 'react';

interface Character {
  character_id: number;
  character_name: string;
  character_type: string;
  icon_url?: string;
}

interface RoleConfig {
  [roleName: string]: {
    count: number;
    displayName?: string;
  };
}

interface CharacterRoleMappings {
  [roleName: string]: number[]; // role name -> array of character_ids
}

interface CharacterRoleMappingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (mappings: CharacterRoleMappings) => Promise<void> | void;
  gameId: number;
  gameName: string;
  roleConfig: RoleConfig;
  initialMappings?: CharacterRoleMappings;
}

const CharacterRoleMappingModal: React.FC<CharacterRoleMappingModalProps> = ({
  isOpen,
  onClose,
  onSave,
  gameId,
  gameName,
  roleConfig,
  initialMappings,
}) => {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [mappings, setMappings] = useState<CharacterRoleMappings>({});
  const [isLoading, setIsLoading] = useState(true);
  const [draggedCharacter, setDraggedCharacter] = useState<Character | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Fetch characters for the game
  useEffect(() => {
    if (isOpen && gameId) {
      fetchCharacters();
    }
  }, [isOpen, gameId]);

  // Initialize mappings when modal opens
  useEffect(() => {
    if (isOpen) {
      // Start with initial mappings or empty
      const initial: CharacterRoleMappings = {};
      Object.keys(roleConfig).forEach(role => {
        initial[role] = initialMappings?.[role] || [];
      });
      // Add "Unassigned" bucket
      initial['_unassigned'] = [];
      setMappings(initial);
    }
  }, [isOpen, roleConfig, initialMappings]);

  const fetchCharacters = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/trials/games/${gameId}/characters`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setCharacters(data.characters || []);
      }
    } catch (err) {
      console.error('Failed to fetch characters:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Get characters that are assigned to a specific role
  const getCharactersForRole = (roleName: string): Character[] => {
    const ids = mappings[roleName] || [];
    return characters.filter(c => ids.includes(c.character_id));
  };

  // Get unassigned characters
  const getUnassignedCharacters = (): Character[] => {
    const assignedIds = new Set<number>();
    Object.entries(mappings).forEach(([role, ids]) => {
      if (role !== '_unassigned') {
        ids.forEach(id => assignedIds.add(id));
      }
    });
    return characters.filter(c => !assignedIds.has(c.character_id));
  };

  // Filter characters by search
  const filterBySearch = (chars: Character[]): Character[] => {
    if (!searchQuery.trim()) return chars;
    const query = searchQuery.toLowerCase();
    return chars.filter(c =>
      c.character_name.toLowerCase().includes(query) ||
      c.character_type?.toLowerCase().includes(query)
    );
  };

  // Drag handlers
  const handleDragStart = (e: React.DragEvent, character: Character) => {
    setDraggedCharacter(character);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetRole: string) => {
    e.preventDefault();
    if (!draggedCharacter) return;

    setMappings(prev => {
      const newMappings = { ...prev };

      // Add to target role (if not the "all characters" panel)
      // Characters can be in multiple roles, so we don't remove from other roles
      if (targetRole !== '_unassigned') {
        if (!newMappings[targetRole]) {
          newMappings[targetRole] = [];
        }
        // Only add if not already in this role
        if (!newMappings[targetRole].includes(draggedCharacter.character_id)) {
          newMappings[targetRole] = [...newMappings[targetRole], draggedCharacter.character_id];
        }
      }

      return newMappings;
    });

    setDraggedCharacter(null);
  };

  // Remove a character from a specific role
  const removeFromRole = (roleName: string, characterId: number) => {
    setMappings(prev => ({
      ...prev,
      [roleName]: prev[roleName].filter(id => id !== characterId),
    }));
  };

  // Quick assign all characters to a role
  const assignAllToRole = (roleName: string) => {
    const currentIds = mappings[roleName] || [];
    // Add all characters that aren't already in this role
    const newIds = characters
      .filter(c => !currentIds.includes(c.character_id))
      .map(c => c.character_id);

    setMappings(prev => ({
      ...prev,
      [roleName]: [...currentIds, ...newIds],
    }));
  };

  // Clear a role
  const clearRole = (roleName: string) => {
    setMappings(prev => ({
      ...prev,
      [roleName]: [],
    }));
  };

  const handleSave = async () => {
    setSaveError(null);
    setIsSaving(true);
    // Remove _unassigned and empty arrays before saving
    const cleanMappings: CharacterRoleMappings = {};
    Object.entries(mappings).forEach(([role, ids]) => {
      if (role !== '_unassigned' && ids.length > 0) {
        cleanMappings[role] = ids;
      }
    });
    try {
      await onSave(cleanMappings);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save mappings. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const roles = Object.keys(roleConfig);
  const allCharactersFiltered = filterBySearch(characters);

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-lg w-full max-w-6xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-gray-700 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-white">
              Configure Character Roles
            </h2>
            <p className="text-sm text-gray-400 mt-1">
              Drag {gameName} characters into roles. Characters can be in multiple roles. Click to remove.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors text-2xl"
          >
            ×
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-gray-700">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search characters..."
            className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex">
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">
              Loading characters...
            </div>
          ) : (
            <>
              {/* All Characters */}
              <div className="w-64 border-r border-gray-700 flex flex-col">
                <div className="p-3 bg-gray-750 border-b border-gray-700">
                  <h3 className="font-medium text-gray-300">
                    All Characters ({allCharactersFiltered.length})
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">
                    Drag to add to roles
                  </p>
                </div>
                <div
                  className="flex-1 overflow-y-auto p-2 bg-gray-900/50"
                >
                  <div className="flex flex-wrap gap-1">
                    {allCharactersFiltered.map(char => {
                      // Check how many roles this character is in
                      const roleCount = Object.entries(mappings).filter(
                        ([role, ids]) => role !== '_unassigned' && ids.includes(char.character_id)
                      ).length;

                      return (
                        <div
                          key={char.character_id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, char)}
                          className={`flex items-center gap-1 px-2 py-1 rounded text-sm cursor-move hover:bg-gray-600 transition-colors ${
                            roleCount > 0 ? 'bg-blue-900/50 border border-blue-700' : 'bg-gray-700'
                          }`}
                          title={`${char.character_name}${roleCount > 0 ? ` (in ${roleCount} role${roleCount > 1 ? 's' : ''})` : ''}`}
                        >
                          {char.icon_url && (
                            <img
                              src={char.icon_url}
                              alt=""
                              className="w-5 h-5 rounded object-cover"
                            />
                          )}
                          <span className="text-gray-200 truncate max-w-[80px]">
                            {char.character_name}
                          </span>
                          {roleCount > 0 && (
                            <span className="text-xs bg-blue-600 text-white px-1 rounded">
                              {roleCount}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {allCharactersFiltered.length === 0 && (
                      <p className="text-gray-500 text-sm p-2">
                        {searchQuery ? 'No matches' : 'No characters found'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Role Buckets */}
              <div className="flex-1 overflow-y-auto p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {roles.map(role => {
                    const config = roleConfig[role];
                    const roleCharacters = filterBySearch(getCharactersForRole(role));
                    const allRoleCharacters = getCharactersForRole(role);

                    return (
                      <div
                        key={role}
                        className="bg-gray-700/50 rounded-lg border border-gray-600 overflow-hidden"
                        onDragOver={handleDragOver}
                        onDrop={(e) => handleDrop(e, role)}
                      >
                        <div className="p-3 bg-gray-700 border-b border-gray-600 flex items-center justify-between">
                          <div>
                            <h4 className="font-medium text-white">
                              {config.displayName || role}
                            </h4>
                            <p className="text-xs text-gray-400">
                              {allRoleCharacters.length} characters • {config.count} per team
                            </p>
                          </div>
                          <div className="flex gap-1">
                            <button
                              onClick={() => assignAllToRole(role)}
                              className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                              title="Add all unassigned"
                            >
                              +All
                            </button>
                            <button
                              onClick={() => clearRole(role)}
                              className="px-2 py-1 text-xs bg-gray-600 text-gray-300 rounded hover:bg-gray-500 transition-colors"
                              title="Clear role"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        <div className="p-2 min-h-[100px] max-h-[200px] overflow-y-auto">
                          <div className="flex flex-wrap gap-1">
                            {roleCharacters.map(char => (
                              <div
                                key={char.character_id}
                                draggable
                                onDragStart={(e) => handleDragStart(e, char)}
                                onClick={() => removeFromRole(role, char.character_id)}
                                className="flex items-center gap-1 px-2 py-1 bg-gray-600 rounded text-sm cursor-pointer hover:bg-red-900/50 hover:border-red-500 border border-transparent transition-colors group"
                                title={`${char.character_name} - Click to remove`}
                              >
                                {char.icon_url && (
                                  <img
                                    src={char.icon_url}
                                    alt=""
                                    className="w-5 h-5 rounded object-cover"
                                  />
                                )}
                                <span className="text-gray-200 truncate max-w-[70px]">
                                  {char.character_name}
                                </span>
                                <span className="text-gray-500 group-hover:text-red-400 text-xs">
                                  ×
                                </span>
                              </div>
                            ))}
                            {roleCharacters.length === 0 && (
                              <p className="text-gray-500 text-sm p-2 w-full text-center">
                                Drop characters here
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-700 flex flex-col gap-3">
          {saveError && (
            <div className="px-4 py-2 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
              {saveError}
            </div>
          )}
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-400">
              {characters.length} total characters •
              {' '}{Object.values(mappings).filter((_, i) => Object.keys(mappings)[i] !== '_unassigned').reduce((sum, ids) => sum + ids.length, 0)} assignments across roles
            </p>
            <div className="flex gap-3">
              <button
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save Mappings'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CharacterRoleMappingModal;
