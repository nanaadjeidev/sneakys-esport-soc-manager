import React, { useState, useEffect, useRef } from 'react';
import { homeTheme } from '../../config/homeTheme';

interface Character {
  character_id: number;
  character_name: string;
  character_type: string;
  icon_url?: string;
  icon_main_url?: string;
}

interface CharacterSelection {
  character_ids: number[];
  main_character_id?: number;
}

interface MultiSelectCharactersProps {
  gameId: number;
  value: CharacterSelection;
  onChange: (selection: CharacterSelection) => void;
  minSelections?: number;
  maxSelections?: number;
  required?: boolean;
  error?: string;
  characterRoleMappings?: Record<string, number[]> | null;
}

export const MultiSelectCharacters: React.FC<MultiSelectCharactersProps> = ({
  gameId,
  value,
  onChange,
  minSelections = 1,
  maxSelections = 5,
  required = false,
  error,
  characterRoleMappings
}) => {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  /* v8 ignore next -- `|| []` is a defensive fallback; callers always provide character_ids */
  const selectedIds = value.character_ids || [];
  const mainCharacterId = value.main_character_id;

  useEffect(() => {
    if (gameId) {
      fetchCharacters();
    }
  }, [gameId]);

  // Close dropdown when clicking/touching outside or pressing Escape
  useEffect(() => {
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setSearchTerm('');
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('touchstart', handleOutside);
      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleOutside);
        document.removeEventListener('touchstart', handleOutside);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isOpen]);

  const fetchCharacters = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/trials/games/${gameId}/characters`, {
        credentials: 'include'
      });

      if (!res.ok) {
        throw new Error('Failed to fetch characters');
      }

      const data = await res.json();
      /* v8 ignore next -- `|| []` defensive fallback; API always returns characters array */
      setCharacters(data.characters || []);
    } catch (err) {
      console.error('Failed to fetch characters:', err);
      setCharacters([]);
    }
    setLoading(false);
  };

  const filteredCharacters = characters.filter(c =>
    c.character_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleCharacter = (id: number) => {
    let newIds: number[];
    let newMainId = mainCharacterId;

    if (selectedIds.includes(id)) {
      // Removing a character
      newIds = selectedIds.filter(cid => cid !== id);
      // If removing the main character, clear main selection
      if (id === mainCharacterId) {
        newMainId = undefined;
      }
    } else if (selectedIds.length < maxSelections) {
      // Adding a character
      newIds = [...selectedIds, id];
      // If this is the first character, make it the main
      if (newIds.length === 1) {
        newMainId = id;
      }
    /* v8 ignore start */
    } else {
      return; // Max selections reached — disabled checkbox prevents user from reaching this in jsdom
    }
    /* v8 ignore end */

    onChange({
      character_ids: newIds,
      main_character_id: newMainId
    });
  };

  const removeCharacter = (id: number) => {
    const newIds = selectedIds.filter(cid => cid !== id);
    let newMainId = mainCharacterId;

    // If removing the main character, clear main selection
    if (id === mainCharacterId) {
      newMainId = undefined;
    }

    onChange({
      character_ids: newIds,
      main_character_id: newMainId
    });
  };

  const setMainCharacter = (id: number) => {
    onChange({
      character_ids: selectedIds,
      main_character_id: id
    });
  };

  const selectedCharacters = characters.filter(c =>
    selectedIds.includes(c.character_id)
  );

  // Group characters by role mappings if available, otherwise by character_type
  const groupedCharacters = React.useMemo(() => {
    if (characterRoleMappings && Object.keys(characterRoleMappings).length > 0) {
      // Create a map of character_id to roles
      const charToRoles = new Map<number, string[]>();
      Object.entries(characterRoleMappings).forEach(([role, charIds]) => {
        charIds.forEach(charId => {
          if (!charToRoles.has(charId)) {
            charToRoles.set(charId, []);
          }
          charToRoles.get(charId)!.push(role);
        });
      });

      // Group characters by their primary role (first role in mapping)
      const grouped: Record<string, Character[]> = {};
      const unmapped: Character[] = [];

      filteredCharacters.forEach(char => {
        const roles = charToRoles.get(char.character_id);
        if (roles && roles.length > 0) {
          // Add to first role group (primary role)
          const primaryRole = roles[0];
          if (!grouped[primaryRole]) grouped[primaryRole] = [];
          grouped[primaryRole].push(char);
        } else {
          unmapped.push(char);
        }
      });

      // Add unmapped characters to "Other" if any
      if (unmapped.length > 0) {
        grouped['Other'] = unmapped;
      }

      return grouped;
    } else {
      // Fall back to character_type grouping
      return filteredCharacters.reduce((acc, char) => {
        const type = char.character_type || 'Other';
        if (!acc[type]) acc[type] = [];
        acc[type].push(char);
        return acc;
      }, {} as Record<string, Character[]>);
    }
  }, [filteredCharacters, characterRoleMappings]);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Selected tags */}
      {selectedCharacters.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {selectedCharacters.map(char => {
            const isMain = char.character_id === mainCharacterId;
            // Use main icon if this is the main character and icon_main_url exists
            const iconUrl = (isMain && char.icon_main_url) ? char.icon_main_url : char.icon_url;

            return (
              <div key={char.character_id} className="relative group">
                <span
                  className="px-3 py-1 rounded-full text-sm flex items-center gap-2 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isMain ? homeTheme.accents.primary : homeTheme.accents.primary + '22',
                    color: isMain ? 'white' : homeTheme.accents.primary,
                    fontWeight: isMain ? 'bold' : 'normal'
                  }}
                  onClick={() => !isMain && setMainCharacter(char.character_id)}
                  title={isMain ? 'Main character' : 'Click to set as main'}
                >
                  {iconUrl && (
                    <img
                      src={iconUrl}
                      alt={char.character_name}
                      className="w-5 h-5 object-contain rounded"
                      style={{ flexShrink: 0 }}
                    />
                  )}
                  {isMain && <span className="text-xs">★</span>}
                  {char.character_name}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeCharacter(char.character_id);
                    }}
                    className="hover:opacity-70 transition-opacity font-bold text-base"
                    aria-label={`Remove ${char.character_name}`}
                  >
                    ×
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Helper text for main selection */}
      {selectedCharacters.length > 1 && !mainCharacterId && (
        <p className="text-xs mb-2" style={{ color: homeTheme.accents.secondary }}>
          Click a character to mark it as your main
        </p>
      )}

      {/* Search input */}
      <input
        type="text"
        placeholder={`Search characters... (${selectedIds.length}/${maxSelections} selected)`}
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        onFocus={() => setIsOpen(true)}
        className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2 transition-colors"
        style={{
          backgroundColor: homeTheme.background.secondary,
          borderColor: error ? '#ef4444' : `${homeTheme.accents.primary}33`,
          color: homeTheme.text.primary
        }}
      />

      {/* Dropdown */}
      {isOpen && (
        <div
          className="absolute z-50 w-full mt-1 rounded-lg border shadow-lg max-h-96 overflow-y-auto"
          style={{
            backgroundColor: homeTheme.background.secondary,
            borderColor: `${homeTheme.accents.primary}33`
          }}
        >
          {/* Dropdown header with close button */}
          <div
            className="flex items-center justify-between px-4 py-2 sticky top-0 z-20 border-b"
            style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}
          >
            <span className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>
              {selectedIds.length}/{maxSelections} selected
            </span>
            <button
              type="button"
              onClick={() => { setIsOpen(false); setSearchTerm(''); }}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-opacity hover:opacity-70"
              style={{ color: homeTheme.accents.primary, backgroundColor: `${homeTheme.accents.primary}15` }}
              aria-label="Close selector"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              Done
            </button>
          </div>
          {loading ? (
            <div className="p-4 text-center" style={{ color: homeTheme.text.muted }}>
              Loading characters...
            </div>
          ) : filteredCharacters.length === 0 ? (
            <div className="p-4 text-center" style={{ color: homeTheme.text.muted }}>
              {searchTerm ? 'No characters found' : 'No characters available'}
            </div>
          ) : (
            Object.entries(groupedCharacters).map(([type, chars]) => (
              <div key={type} className="border-b last:border-b-0" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
                <div
                  className="px-4 py-2 text-sm font-semibold sticky top-0 z-10"
                  style={{
                    color: homeTheme.text.muted,
                    backgroundColor: homeTheme.background.tertiary
                  }}
                >
                  {type}
                </div>
                {chars.map(char => (
                  <label
                    key={char.character_id}
                    className="flex items-center gap-3 px-4 py-2 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: selectedIds.includes(char.character_id)
                        ? homeTheme.accents.primary + '11'
                        : 'transparent'
                    }}
                    onMouseEnter={(e) => {
                      /* v8 ignore next 3 -- inline style hover effect; not reliably testable in jsdom */
                      if (!selectedIds.includes(char.character_id)) {
                        e.currentTarget.style.backgroundColor = homeTheme.background.tertiary;
                      }
                    }}
                    onMouseLeave={(e) => {
                      /* c8 ignore next 3 -- inline style hover effect; mouseLeave not fired by userEvent in jsdom */
                      if (!selectedIds.includes(char.character_id)) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(char.character_id)}
                      onChange={() => toggleCharacter(char.character_id)}
                      disabled={!selectedIds.includes(char.character_id) && selectedIds.length >= maxSelections}
                      className="rounded"
                      style={{
                        accentColor: homeTheme.accents.primary
                      }}
                    />
                    {char.icon_url && (
                      <img
                        src={char.icon_url}
                        alt={char.character_name}
                        className="w-6 h-6 object-contain rounded"
                      />
                    )}
                    <span style={{ color: homeTheme.text.primary }}>
                      {char.character_name}
                    </span>
                  </label>
                ))}
              </div>
            ))
          )}
        </div>
      )}

      {/* Error message */}
      {error && (
        <p className="mt-1 text-sm text-red-500">{error}</p>
      )}

      {/* Helper text */}
      {required && !error && (
        <p className="mt-1 text-xs" style={{ color: homeTheme.text.muted }}>
          Select {minSelections}-{maxSelections} characters, then click one to mark as your main
        </p>
      )}
    </div>
  );
};

export default MultiSelectCharacters;
