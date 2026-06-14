import { useState, useEffect, useRef } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import Modal from './shared/Modal';
import * as adminService from '../../services/adminService';
import type { AdminCharacter, AdminGame } from '../../services/adminService';

interface CharacterFormData {
  character_name: string;
  character_type: string;
  icon_url: string;
  icon_main_url: string;
  display_order: string;
}

const EMPTY_FORM: CharacterFormData = {
  character_name: '',
  character_type: '',
  icon_url: '',
  icon_main_url: '',
  display_order: '0',
};

const CharactersManager = () => {
  const dialog = useDialog();
  const iconInputRef = useRef<HTMLInputElement>(null);
  const iconMainInputRef = useRef<HTMLInputElement>(null);

  const [games, setGames] = useState<AdminGame[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<number | null>(null);
  const [characters, setCharacters] = useState<AdminCharacter[]>([]);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedCharacter, setSelectedCharacter] = useState<AdminCharacter | null>(null);

  const [formData, setFormData] = useState<CharacterFormData>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Partial<CharacterFormData>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [iconUploading, setIconUploading] = useState(false);
  const [iconMainUploading, setIconMainUploading] = useState(false);

  useEffect(() => {
    fetchGames();
  }, []);

  useEffect(() => {
    if (selectedGameId !== null) fetchCharacters();
  }, [selectedGameId]);

  const fetchGames = async () => {
    try {
      const data = await adminService.getAdminGames();
      setGames(data.games);
      if (data.games.length > 0) setSelectedGameId(data.games[0].game_id);
    } catch {
      setError('Failed to load games');
    }
  };

  const fetchCharacters = async () => {
    if (!selectedGameId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await adminService.getAdminCharacters(selectedGameId);
      setCharacters(data.characters);
    } catch {
      setError('Failed to load characters');
    } finally {
      setIsLoading(false);
    }
  };

  const filtered = characters.filter((c) => {
    if (!showInactive && !c.is_active) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.character_name.toLowerCase().includes(q) ||
        (c.character_type?.toLowerCase().includes(q) ?? false)
      );
    }
    return true;
  });

  const validateForm = (): boolean => {
    const errors: Partial<CharacterFormData> = {};
    if (!formData.character_name.trim()) errors.character_name = 'Name is required';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleIconUpload = async (file: File, field: 'icon_url' | 'icon_main_url') => {
    const setUploading = field === 'icon_url' ? setIconUploading : setIconMainUploading;
    setUploading(true);
    try {
      const result = await adminService.uploadCharacterIcon(file);
      setFormData((prev) => ({ ...prev, [field]: result.path }));
    } catch {
      await dialog.alert({ message: 'Failed to upload image. Max size is 2 MB.', variant: 'danger' });
    } finally {
      setUploading(false);
    }
  };

  const handleAdd = async () => {
    if (!validateForm() || !selectedGameId) return;
    setIsSubmitting(true);
    try {
      await adminService.createAdminCharacter(selectedGameId, {
        character_name: formData.character_name.trim(),
        character_type: formData.character_type.trim() || null,
        icon_url: formData.icon_url.trim() || null,
        icon_main_url: formData.icon_main_url.trim() || null,
        display_order: parseInt(formData.display_order, 10) || 0,
      });
      setShowAddModal(false);
      setFormData(EMPTY_FORM);
      fetchCharacters();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to create character', variant: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = async () => {
    if (!validateForm() || !selectedCharacter || !selectedGameId) return;
    setIsSubmitting(true);
    try {
      await adminService.updateAdminCharacter(selectedGameId, selectedCharacter.character_id, {
        character_name: formData.character_name.trim(),
        character_type: formData.character_type.trim() || null,
        icon_url: formData.icon_url.trim() || null,
        icon_main_url: formData.icon_main_url.trim() || null,
        display_order: parseInt(formData.display_order, 10) || 0,
        is_active: selectedCharacter.is_active,
      });
      setShowEditModal(false);
      setSelectedCharacter(null);
      fetchCharacters();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update character', variant: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (character: AdminCharacter) => {
    const action = character.is_active ? 'deactivate' : 'reactivate';
    const confirmed = await dialog.confirm({
      message: `${action.charAt(0).toUpperCase() + action.slice(1)} "${character.character_name}"?`,
      confirmLabel: action.charAt(0).toUpperCase() + action.slice(1),
      variant: character.is_active ? 'danger' : 'info',
    });
    if (!confirmed || !selectedGameId) return;
    try {
      await adminService.updateAdminCharacter(selectedGameId, character.character_id, {
        is_active: !character.is_active,
      });
      fetchCharacters();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update character', variant: 'danger' });
    }
  };

  const openEdit = (character: AdminCharacter) => {
    setSelectedCharacter(character);
    setFormData({
      character_name: character.character_name,
      character_type: character.character_type ?? '',
      icon_url: character.icon_url ?? '',
      icon_main_url: character.icon_main_url ?? '',
      display_order: String(character.display_order),
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  const openAdd = () => {
    setFormData(EMPTY_FORM);
    setFormErrors({});
    setShowAddModal(true);
  };

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    color: homeTheme.text.primary,
    borderColor: `${homeTheme.accents.primary}33`,
  };

  const renderIconUploadField = (
    field: 'icon_url' | 'icon_main_url',
    label: string,
    inputRef: React.RefObject<HTMLInputElement>,
    uploading: boolean
  ) => (
    <div>
      <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
        {label}
      </label>
      <div className="flex gap-2 items-center">
        {formData[field] && (
          <img
            src={formData[field]}
            alt="preview"
            className="w-10 h-10 rounded object-contain border"
            style={{ borderColor: `${homeTheme.accents.primary}33`, backgroundColor: homeTheme.background.primary }}
          />
        )}
        <input
          type="text"
          className="flex-1 px-3 py-2 rounded-lg border text-sm"
          style={inputStyle}
          placeholder="URL (or upload below)"
          value={formData[field]}
          onChange={(e) => setFormData((prev) => ({ ...prev, [field]: e.target.value }))}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="px-3 py-2 rounded-lg text-sm font-medium border transition-colors"
          style={{
            backgroundColor: `${homeTheme.accents.primary}22`,
            color: homeTheme.accents.primary,
            borderColor: `${homeTheme.accents.primary}44`,
          }}
        >
          {uploading ? 'Uploading...' : 'Upload'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleIconUpload(file, field);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );

  const renderForm = () => (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
          Character Name <span style={{ color: '#ef4444' }}>*</span>
        </label>
        <input
          type="text"
          className="w-full px-3 py-2 rounded-lg border text-sm"
          style={inputStyle}
          placeholder="e.g. Jett, Genji, Jinx"
          value={formData.character_name}
          onChange={(e) => setFormData((prev) => ({ ...prev, character_name: e.target.value }))}
        />
        {formErrors.character_name && (
          <p className="text-xs mt-1" style={{ color: '#ef4444' }}>{formErrors.character_name}</p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
          Character Type
        </label>
        <input
          type="text"
          className="w-full px-3 py-2 rounded-lg border text-sm"
          style={inputStyle}
          placeholder="e.g. Duelist, Tank, Support, Weapon"
          value={formData.character_type}
          onChange={(e) => setFormData((prev) => ({ ...prev, character_type: e.target.value }))}
        />
      </div>

      {renderIconUploadField('icon_url', 'Icon', iconInputRef, iconUploading)}
      {renderIconUploadField('icon_main_url', 'Main Icon (optional, used when selected as main)', iconMainInputRef, iconMainUploading)}

      <div>
        <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
          Display Order
        </label>
        <input
          type="number"
          className="w-full px-3 py-2 rounded-lg border text-sm"
          style={inputStyle}
          min={0}
          value={formData.display_order}
          onChange={(e) => setFormData((prev) => ({ ...prev, display_order: e.target.value }))}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Characters
          </h1>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
            Manage game characters, agents, weapons, and heroes per game.
          </p>
        </div>
        {selectedGameId && (
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              color: '#fff',
            }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Character
          </button>
        )}
      </div>

      {/* Game selector + filters */}
      <div
        className="p-4 rounded-xl border flex flex-col sm:flex-row gap-3 flex-wrap"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <label className="text-sm font-medium whitespace-nowrap" style={{ color: homeTheme.text.secondary }}>Game</label>
          <select
            className="flex-1 px-3 py-2 rounded-lg border text-sm"
            style={inputStyle}
            value={selectedGameId ?? ''}
            onChange={(e) => setSelectedGameId(Number(e.target.value))}
          >
            {games.map((g) => (
              <option key={g.game_id} value={g.game_id}>{g.game_name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            className="flex-1 px-3 py-2 rounded-lg border text-sm"
            style={inputStyle}
            placeholder="Search characters..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <label className="flex items-center gap-2 cursor-pointer" style={{ color: homeTheme.text.secondary }}>
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="rounded"
          />
          <span className="text-sm">Show inactive</span>
        </label>
      </div>

      {/* Character count */}
      {selectedGameId && !isLoading && (
        <p className="text-sm" style={{ color: homeTheme.text.muted }}>
          {filtered.length} character{filtered.length !== 1 ? 's' : ''} shown
          {!showInactive && characters.some((c) => !c.is_active) && (
            <span> ({characters.filter((c) => !c.is_active).length} inactive hidden)</span>
          )}
        </p>
      )}

      {/* States */}
      {error && (
        <div className="p-4 rounded-xl border" style={{ backgroundColor: '#ef444422', borderColor: '#ef4444' }}>
          <p className="text-sm" style={{ color: '#ef4444' }}>{error}</p>
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
        </div>
      )}

      {/* Grid */}
      {!isLoading && !error && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
          {filtered.map((character) => (
            <div
              key={character.character_id}
              className="rounded-xl border p-3 flex flex-col items-center gap-2 transition-all"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: character.is_active
                  ? `${homeTheme.accents.primary}22`
                  : `${homeTheme.text.muted}33`,
                opacity: character.is_active ? 1 : 0.55,
              }}
            >
              {/* Icon */}
              <div
                className="w-14 h-14 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0"
                style={{ backgroundColor: homeTheme.background.primary }}
              >
                {character.icon_url ? (
                  <img
                    src={character.icon_url}
                    alt={character.character_name}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                )}
              </div>

              {/* Name + type */}
              <div className="text-center min-w-0 w-full">
                <p className="text-xs font-semibold truncate" style={{ color: homeTheme.text.primary }} title={character.character_name}>
                  {character.character_name}
                </p>
                {character.character_type && (
                  <p className="text-xs truncate" style={{ color: homeTheme.text.muted }} title={character.character_type}>
                    {character.character_type}
                  </p>
                )}
                {!character.is_active && (
                  <span className="inline-block text-xs px-1.5 py-0.5 rounded mt-0.5" style={{ backgroundColor: '#ef444422', color: '#ef4444' }}>
                    Inactive
                  </span>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-1 w-full">
                <button
                  onClick={() => openEdit(character)}
                  className="flex-1 py-1 rounded text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}22`,
                    color: homeTheme.accents.primary,
                  }}
                  title="Edit"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleToggleActive(character)}
                  className="flex-1 py-1 rounded text-xs font-medium transition-colors"
                  style={
                    character.is_active
                      ? { backgroundColor: '#ef444422', color: '#ef4444' }
                      : { backgroundColor: '#22c55e22', color: '#22c55e' }
                  }
                  title={character.is_active ? 'Deactivate' : 'Reactivate'}
                >
                  {character.is_active ? 'Off' : 'On'}
                </button>
              </div>
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-full py-16 text-center" style={{ color: homeTheme.text.muted }}>
              {selectedGameId
                ? search.trim()
                  ? 'No characters match your search.'
                  : 'No characters found for this game.'
                : 'Select a game to view characters.'}
            </div>
          )}
        </div>
      )}

      {/* Add Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => { setShowAddModal(false); setFormData(EMPTY_FORM); }}
        title="Add Character"
      >
        {renderForm()}
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={() => { setShowAddModal(false); setFormData(EMPTY_FORM); }}
            className="px-4 py-2 rounded-lg text-sm font-medium"
            style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary }}
          >
            Cancel
          </button>
          <button
            onClick={handleAdd}
            disabled={isSubmitting || iconUploading || iconMainUploading}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              opacity: isSubmitting ? 0.6 : 1,
            }}
          >
            {isSubmitting ? 'Adding...' : 'Add Character'}
          </button>
        </div>
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => { setShowEditModal(false); setSelectedCharacter(null); }}
        title={`Edit: ${selectedCharacter?.character_name ?? ''}`}
      >
        {renderForm()}
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={() => { setShowEditModal(false); setSelectedCharacter(null); }}
            className="px-4 py-2 rounded-lg text-sm font-medium"
            style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary }}
          >
            Cancel
          </button>
          <button
            onClick={handleEdit}
            disabled={isSubmitting || iconUploading || iconMainUploading}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              opacity: isSubmitting ? 0.6 : 1,
            }}
          >
            {isSubmitting ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default CharactersManager;
