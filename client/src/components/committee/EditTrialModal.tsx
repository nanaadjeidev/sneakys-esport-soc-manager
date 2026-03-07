import React, { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { CharacterRoleMappingModal } from '../templates';

interface RoleEntry {
  id: string;
  name: string;
  count: number;
  description?: string;
}

const FLEX_ROLE_ID = 'role_flex_permanent';

interface CustomField {
  field_id: string;
  label: string;
  type: string;
  required: boolean;
  options?: string[];
  showOnCard?: boolean;
  isPrimaryRank?: boolean;
  cardOrder?: number;
  isCore?: boolean;
}

interface TrialDetail {
  trial_session_id: number;
  game_id: number;
  game_name: string;
  team_size: number;
  title: string;
  description: string | null;
  max_signups: number | null;
  signup_deadline: string | null;
  custom_role_config: Record<string, { count: number; displayName?: string; description?: string }> | null;
  custom_fields: CustomField[];
  character_role_mappings: Record<string, number[]> | null;
  status: string;
}

interface EditTrialModalProps {
  isOpen: boolean;
  onClose: () => void;
  uniId: number;
  trialSessionId: number;
  onTrialUpdated: () => void;
}

const EditTrialModal: React.FC<EditTrialModalProps> = ({ isOpen, onClose, uniId, trialSessionId, onTrialUpdated }) => {
  const [trial, setTrial] = useState<TrialDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [maxSignups, setMaxSignups] = useState('');
  const [signupDeadline, setSignupDeadline] = useState('');
  const [roleEntries, setRoleEntries] = useState<RoleEntry[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [characterMappings, setCharacterMappings] = useState<Record<string, number[]>>({});
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [showRoleWarning, setShowRoleWarning] = useState(false);

  useEffect(() => {
    if (isOpen && trialSessionId) {
      loadTrialDetail();
    }
  }, [isOpen, trialSessionId]);

  const loadTrialDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/detail`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to load trial');
      }
      const data = await res.json();
      const t: TrialDetail = data.trial;
      setTrial(t);
      setTitle(t.title);
      setDescription(t.description || '');
      setMaxSignups(t.max_signups ? String(t.max_signups) : '');
      setSignupDeadline(t.signup_deadline ? t.signup_deadline.split('T')[0] : '');
      setCustomFields(Array.isArray(t.custom_fields) ? t.custom_fields : []);
      setCharacterMappings(t.character_role_mappings || {});

      // Convert role config to entries; Flex is always injected (count 0, permanent)
      const buildEntries = (config: Record<string, { count: number; description?: string }>): RoleEntry[] => {
        const entries: RoleEntry[] = Object.entries(config).map(([name, cfg]) => ({
          id: name.toLowerCase() === 'flex' ? FLEX_ROLE_ID : `role_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name,
          count: name.toLowerCase() === 'flex' ? 0 : cfg.count,
          description: cfg.description,
        }));
        if (!entries.some(e => e.name.toLowerCase() === 'flex')) {
          entries.push({ id: FLEX_ROLE_ID, name: 'Flex', count: 0 });
        }
        return entries;
      };
      setRoleEntries(t.custom_role_config ? buildEntries(t.custom_role_config) : [{ id: FLEX_ROLE_ID, name: 'Flex', count: 0 }]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateRoleName = (id: string, name: string) => {
    setRoleEntries(prev => prev.map(r => r.id === id ? { ...r, name } : r));
    setShowRoleWarning(true);
  };

  const updateRoleCount = (id: string, count: number) => {
    if (count < 0) return;
    const maxSize = trial?.team_size || 10;
    const currentTotal = roleEntries.reduce((sum, r) => r.id === id ? sum : sum + r.count, 0);
    if (currentTotal + count > maxSize) return;
    setRoleEntries(prev => prev.map(r => r.id === id ? { ...r, count } : r));
  };

  const updateRoleDescription = (id: string, description: string) => {
    setRoleEntries(prev => prev.map(r => r.id === id ? { ...r, description } : r));
  };

  const addRole = () => {
    setRoleEntries(prev => [...prev, {
      id: `role_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: `Role ${prev.length + 1}`,
      count: 0,
    }]);
  };

  const removeRole = (id: string) => {
    if (id === FLEX_ROLE_ID) return; // Flex is permanent
    setRoleEntries(prev => prev.filter(r => r.id !== id));
    setShowRoleWarning(true);
  };

  const getRoleConfigForModal = () => {
    const config: Record<string, { count: number; displayName?: string }> = {};
    roleEntries.forEach(r => {
      if (r.name.trim()) config[r.name.trim()] = { count: r.count };
    });
    return config;
  };

  const handleSave = async () => {
    if (!title.trim()) { setError('Title is required'); return; }
    setSaving(true);
    setError(null);
    try {
      const custom_role_config: Record<string, { count: number; description?: string }> = {};
      roleEntries.forEach(r => {
        if (r.name.trim()) {
          custom_role_config[r.name.trim()] = {
            count: r.count,
            ...(r.description?.trim() ? { description: r.description.trim() } : {}),
          };
        }
      });

      const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          max_signups: maxSignups ? parseInt(maxSignups) : null,
          signup_deadline: signupDeadline || null,
          custom_role_config: Object.keys(custom_role_config).length > 0 ? custom_role_config : null,
          custom_fields: customFields,
          character_role_mappings: Object.keys(characterMappings).length > 0 ? characterMappings : null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to save');
      }

      onTrialUpdated();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
      <div
        className="rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: homeTheme.background.secondary }}
      >
        {/* Header */}
        <div className="p-6 border-b flex items-center justify-between sticky top-0 z-10" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <div>
            <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Edit Trial</h2>
            {trial && <p className="text-sm mt-0.5" style={{ color: homeTheme.text.muted }}>{trial.game_name}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:opacity-70 transition-opacity"
            style={{ color: homeTheme.text.muted }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {loading && (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
            </div>
          )}

          {!loading && error && (
            <div className="p-4 rounded-lg border text-sm" style={{ backgroundColor: '#fee2e2', borderColor: '#ef4444', color: '#7f1d1d' }}>
              {error}
            </div>
          )}

          {!loading && trial && (
            <>
              {/* Warning for active trials */}
              {trial.status !== 'open' && (
                <div className="p-3 rounded-lg text-sm" style={{ backgroundColor: '#fef3c7', border: '1px solid #f59e0b', color: '#92400e' }}>
                  This trial is <strong>{trial.status}</strong>. Editing role/field config may affect how existing signups are displayed. Existing signup data is preserved.
                </div>
              )}

              {/* Role rename warning */}
              {showRoleWarning && (
                <div className="p-3 rounded-lg text-xs" style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}>
                  Renaming or removing roles may cause existing signups to show the old role name since their responses reference the original names.
                </div>
              )}

              {/* Title */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                  Title <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Description</label>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                />
              </div>

              {/* Max signups + deadline */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Max Signups</label>
                  <input
                    type="number"
                    min="1"
                    value={maxSignups}
                    onChange={e => setMaxSignups(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Signup Deadline</label>
                  <input
                    type="date"
                    value={signupDeadline}
                    onChange={e => setSignupDeadline(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                  />
                </div>
              </div>

              {/* Roles */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                    Roles
                  </label>
                  <div className="flex items-center gap-2">
                    {Object.keys(characterMappings).length === 0 && roleEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowMappingModal(true)}
                        className="text-xs px-3 py-1 rounded-lg border transition-colors"
                        style={{ borderColor: homeTheme.accents.primary, color: homeTheme.accents.primary }}
                      >
                        Set Character Mappings
                      </button>
                    )}
                    {Object.keys(characterMappings).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowMappingModal(true)}
                        className="text-xs px-3 py-1 rounded-lg border transition-colors"
                        style={{ borderColor: homeTheme.accents.primary, color: homeTheme.accents.primary }}
                      >
                        Edit Character Mappings ({Object.keys(characterMappings).length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addRole}
                      className="text-xs px-3 py-1 rounded-lg transition-colors"
                      style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                    >
                      + Add Role
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {roleEntries.map(role => {
                    const isFlex = role.id === FLEX_ROLE_ID;
                    return (
                      <div
                        key={role.id}
                        className="rounded-lg p-3 border space-y-2"
                        style={{
                          borderColor: isFlex ? `${homeTheme.accents.secondary}44` : `${homeTheme.accents.primary}22`,
                          backgroundColor: homeTheme.background.primary,
                        }}
                      >
                        <div className="flex items-center gap-2">
                          {isFlex ? (
                            <span
                              className="flex-1 px-3 py-2 rounded border text-sm font-medium"
                              style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.secondary}33`, color: homeTheme.accents.secondary }}
                            >
                              Flex
                            </span>
                          ) : (
                            <input
                              type="text"
                              value={role.name}
                              onChange={e => updateRoleName(role.id, e.target.value)}
                              className="flex-1 px-3 py-2 rounded border text-sm"
                              style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                              placeholder="Role name"
                            />
                          )}
                          {(isFlex || role.count === 0) && (
                            <span className="text-xs px-2 py-0.5 rounded shrink-0" style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary }}>
                              pref. only
                            </span>
                          )}
                          {!isFlex && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button type="button" onClick={() => updateRoleCount(role.id, role.count - 1)} disabled={role.count <= 0}
                                className="w-7 h-7 rounded flex items-center justify-center disabled:opacity-40 text-sm"
                                style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}>-</button>
                              <span className="w-7 text-center text-sm font-medium" style={{ color: homeTheme.text.primary }}>{role.count}</span>
                              <button type="button" onClick={() => updateRoleCount(role.id, role.count + 1)}
                                className="w-7 h-7 rounded flex items-center justify-center text-sm"
                                style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}>+</button>
                            </div>
                          )}
                          {!isFlex && (
                            <button type="button" onClick={() => removeRole(role.id)}
                              className="text-xs px-2 py-1 rounded shrink-0"
                              style={{ color: '#ef4444', backgroundColor: '#fee2e2' }}>
                              Remove
                            </button>
                          )}
                        </div>
                        {isFlex ? (
                          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                            Always available as a preference — players who select Flex can fill any slot. This role can&apos;t be deleted. For rigid team compositions with no flexibility, set all specific roles to exact slot counts.
                          </p>
                        ) : (
                          <input
                            type="text"
                            value={role.description || ''}
                            onChange={e => updateRoleDescription(role.id, e.target.value)}
                            className="w-full px-3 py-1.5 rounded border text-xs"
                            style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.secondary }}
                            placeholder="Role description for applicants (optional)"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom fields info */}
              <div className="p-3 rounded-lg text-xs" style={{ backgroundColor: homeTheme.background.primary, border: `1px solid ${homeTheme.accents.primary}22`, color: homeTheme.text.muted }}>
                <strong style={{ color: homeTheme.text.secondary }}>Custom fields:</strong> {customFields.length} field{customFields.length !== 1 ? 's' : ''} configured. To edit questions in depth, create a new trial with the updated template. Existing signup responses are always preserved.
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!loading && trial && (
          <div className="p-6 border-t flex justify-end gap-3 sticky bottom-0" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium"
              style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: homeTheme.accents.primary }}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        )}
      </div>

      {/* Character role mapping modal */}
      {showMappingModal && trial && (
        <CharacterRoleMappingModal
          isOpen={showMappingModal}
          onClose={() => setShowMappingModal(false)}
          gameId={trial.game_id}
          gameName={trial.game_name}
          roleConfig={getRoleConfigForModal()}
          initialMappings={characterMappings}
          onSave={(mappings) => {
            setCharacterMappings(mappings);
            setShowMappingModal(false);
          }}
        />
      )}
    </div>
  );
};

export default EditTrialModal;
