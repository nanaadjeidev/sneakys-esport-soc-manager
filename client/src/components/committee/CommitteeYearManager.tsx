import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import * as committeeService from '../../services/committeeService';

interface CommitteeYearManagerProps {
  uniId: number;
  isPresident: boolean;
}

interface PreAssignRow {
  id: number;
  userId: number | null;
  roleId: number | null;
}

type HandoverUser = { user_id: number; username: string; display_name: string; avatar_url: string | null };

const CommitteeYearManager = ({ uniId, isPresident }: CommitteeYearManagerProps) => {
  const dialog = useDialog();
  const [years, setYears] = useState<committeeService.CommitteeYear[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Create first year
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Rename
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  // Year handover modal
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [handoverLabel, setHandoverLabel] = useState('');
  const [isHandingOver, setIsHandingOver] = useState(false);
  const [handoverStep, setHandoverStep] = useState<1 | 2>(1);

  // Pre-assignment data
  const [handoverUsers, setHandoverUsers] = useState<HandoverUser[]>([]);
  const [handoverRoles, setHandoverRoles] = useState<committeeService.CommitteeRole[]>([]);
  const [loadingHandoverData, setLoadingHandoverData] = useState(false);
  const [preAssignRows, setPreAssignRows] = useState<PreAssignRow[]>([]);
  const [nextRowId, setNextRowId] = useState(1);

  // Presidency handover
  const [handoverPresidency, setHandoverPresidency] = useState(false);
  const [presidencyUserId, setPresidencyUserId] = useState<number | null>(null);
  const [showPresidencyTooltip, setShowPresidencyTooltip] = useState(false);

  useEffect(() => {
    fetchYears();
  }, [uniId]);

  // Pre-fetch users and roles when modal opens
  useEffect(() => {
    if (!showHandoverModal) return;
    let cancelled = false;
    setLoadingHandoverData(true);
    Promise.all([
      committeeService.getAllMembers(uniId),
      committeeService.getRoles(uniId),
    ]).then(([usersData, rolesData]) => {
      if (cancelled) return;
      setHandoverUsers((usersData.members ?? []) as HandoverUser[]);
      setHandoverRoles(rolesData.roles ?? []);
    }).catch(() => {}).finally(() => {
      if (!cancelled) setLoadingHandoverData(false);
    });
    return () => { cancelled = true; };
  }, [showHandoverModal, uniId]);

  const fetchYears = async () => {
    setIsLoading(true);
    try {
      const data = await committeeService.getCommitteeYears(uniId);
      setYears(data.years);
    } catch {
      // Non-critical - stays empty
    } finally {
      setIsLoading(false);
    }
  };

  const currentYear = years.find(y => y.is_current);

  const handleCreateYear = async () => {
    const label = newYearLabel.trim();
    if (!label) return;
    setIsCreating(true);
    try {
      await committeeService.createCommitteeYear(uniId, label, years.length === 0);
      setNewYearLabel('');
      setShowCreateForm(false);
      await fetchYears();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to create year', variant: 'danger' });
    } finally {
      setIsCreating(false);
    }
  };

  const handleRename = async (yearId: number) => {
    const label = renameValue.trim();
    if (!label) return;
    setIsRenaming(true);
    try {
      await committeeService.renameCommitteeYear(uniId, yearId, label);
      setRenamingId(null);
      await fetchYears();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to rename year', variant: 'danger' });
    } finally {
      setIsRenaming(false);
    }
  };

  const closeHandoverModal = () => {
    setShowHandoverModal(false);
    setHandoverLabel('');
    setHandoverStep(1);
    setPreAssignRows([]);
    setNextRowId(1);
    setHandoverPresidency(false);
    setPresidencyUserId(null);
  };

  const addPreAssignRow = () => {
    setPreAssignRows(prev => [...prev, { id: nextRowId, userId: null, roleId: null }]);
    setNextRowId(prev => prev + 1);
  };

  const removePreAssignRow = (id: number) => {
    setPreAssignRows(prev => prev.filter(r => r.id !== id));
  };

  const updatePreAssignRow = (id: number, field: 'userId' | 'roleId', value: number | null) => {
    setPreAssignRows(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));
  };

  const handleYearHandover = async () => {
    const label = handoverLabel.trim();
    if (!label) return;
    setIsHandingOver(true);
    try {
      // 1. Perform year handover
      const result = await committeeService.performYearHandover(uniId, label);

      // 2. Pre-assign roles (skip incomplete rows silently)
      const validRows = preAssignRows.filter(r => r.userId && r.roleId);
      for (const row of validRows) {
        try {
          await committeeService.assignMemberRole(uniId, row.userId!, row.roleId!);
        } catch { /* non-fatal - user can assign manually */ }
      }

      // 3. Optionally hand over presidency
      if (handoverPresidency && presidencyUserId) {
        const presidencyUser = handoverUsers.find(u => u.user_id === presidencyUserId);
        if (presidencyUser) {
          try {
            await committeeService.performHandover(uniId, {
              target_user_id: presidencyUserId,
              confirm_username: presidencyUser.username,
            });
          } catch { /* non-fatal */ }
        }
      }

      closeHandoverModal();
      await fetchYears();
      await dialog.alert({
        message: `Handover complete. ${result.roles_ended} role assignment${result.roles_ended !== 1 ? 's' : ''} ended. The new committee year "${result.new_year.year_label}" is now active.`,
        variant: 'info',
      });
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to perform handover', variant: 'danger' });
    } finally {
      setIsHandingOver(false);
    }
  };

  const nonPresidentRoles = handoverRoles.filter(r => !r.is_president);

  if (isLoading) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Committee Years
          </h2>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.secondary }}>
            Track which academic year each committee cohort belongs to.
          </p>
        </div>
        {isPresident && (
          <div className="flex gap-2 flex-wrap">
            {currentYear && (
              <button
                onClick={() => setShowHandoverModal(true)}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                  color: '#fff',
                }}
              >
                Perform Handover
              </button>
            )}
            {!showCreateForm && (
              <button
                onClick={() => setShowCreateForm(true)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-all"
                style={{
                  background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                }}
              >
                + New Year
              </button>
            )}
          </div>
        )}
      </div>

      {/* No years yet */}
      {years.length === 0 && !showCreateForm && (
        <div
          className="rounded-xl border p-8 text-center"
          style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
        >
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            No committee years set up yet. Create your first year to start tracking cohorts.
          </p>
          {isPresident && (
            <button
              onClick={() => setShowCreateForm(true)}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white"
              style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
            >
              Create First Year
            </button>
          )}
        </div>
      )}

      {/* Create form */}
      {showCreateForm && isPresident && (
        <div
          className="rounded-xl border p-5 mb-4"
          style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33` }}
        >
          <p className="text-sm font-semibold mb-3" style={{ color: homeTheme.text.primary }}>
            New committee year
          </p>
          <div className="flex gap-2 flex-wrap">
            <input
              type="text"
              value={newYearLabel}
              onChange={e => setNewYearLabel(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreateYear(); if (e.key === 'Escape') setShowCreateForm(false); }}
              placeholder='e.g. 25/26'
              maxLength={20}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm border"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
                fontSize: '16px',
              }}
              autoFocus
            />
            <button
              onClick={handleCreateYear}
              disabled={isCreating || !newYearLabel.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
              style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
            >
              {isCreating ? 'Creating...' : 'Create'}
            </button>
            <button
              onClick={() => { setShowCreateForm(false); setNewYearLabel(''); }}
              className="px-4 py-2 rounded-lg text-sm font-medium"
              style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
            >
              Cancel
            </button>
          </div>
          {years.length === 0 && (
            <p className="text-xs mt-2" style={{ color: homeTheme.text.muted }}>
              This will be set as the current year automatically.
            </p>
          )}
        </div>
      )}

      {/* Years list */}
      <div className="space-y-3">
        {years.map(year => (
          <div
            key={year.year_id}
            className="rounded-xl border p-4 flex items-center gap-4"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: year.is_current ? `${homeTheme.accents.primary}44` : `${homeTheme.accents.primary}18`,
            }}
          >
            {/* Year label / rename form */}
            <div className="flex-1 min-w-0">
              {renamingId === year.year_id ? (
                <div className="flex gap-2 flex-wrap">
                  <input
                    type="text"
                    value={renameValue}
                    onChange={e => setRenameValue(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleRename(year.year_id); if (e.key === 'Escape') setRenamingId(null); }}
                    maxLength={20}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-sm border"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                      fontSize: '16px',
                    }}
                    autoFocus
                  />
                  <button
                    onClick={() => handleRename(year.year_id)}
                    disabled={isRenaming || !renameValue.trim()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50"
                    style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
                  >
                    {isRenaming ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    onClick={() => setRenamingId(null)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold" style={{ color: homeTheme.text.primary }}>
                    {year.year_label}
                  </span>
                  {year.is_current && (
                    <span
                      className="text-xs px-2 py-0.5 rounded-full font-medium"
                      style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                    >
                      Current
                    </span>
                  )}
                  {!year.is_current && year.ended_at && (
                    <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                      Ended {new Date(year.ended_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Rename button */}
            {isPresident && renamingId !== year.year_id && (
              <button
                onClick={() => { setRenamingId(year.year_id); setRenameValue(year.year_label); }}
                className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
                onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`; }}
              >
                Rename
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Year Handover Modal */}
      {showHandoverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60" onClick={() => !isHandingOver && closeHandoverModal()} />
          <div
            className="relative rounded-2xl p-6 w-full max-w-lg shadow-2xl overflow-y-auto max-h-[90vh]"
            style={{ backgroundColor: homeTheme.background.secondary }}
          >
            {/* Step indicator */}
            <div className="flex items-center gap-2 mb-4">
              <div className="flex items-center gap-1.5 text-xs" style={{ color: homeTheme.text.muted }}>
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold"
                  style={{
                    backgroundColor: handoverStep === 1 ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                    color: handoverStep === 1 ? '#fff' : homeTheme.text.muted,
                  }}
                >
                  1
                </span>
                <span style={{ color: handoverStep === 1 ? homeTheme.text.primary : homeTheme.text.muted }}>Year label</span>
                <svg className="w-3 h-3 mx-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold"
                  style={{
                    backgroundColor: handoverStep === 2 ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                    color: handoverStep === 2 ? '#fff' : homeTheme.text.muted,
                  }}
                >
                  2
                </span>
                <span style={{ color: handoverStep === 2 ? homeTheme.text.primary : homeTheme.text.muted }}>Pre-assign</span>
              </div>
            </div>

            <h3 className="text-xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
              Perform Committee Handover
            </h3>

            {/* ── Step 1 ── */}
            {handoverStep === 1 && (
              <>
                <p className="text-sm mb-5" style={{ color: homeTheme.text.secondary }}>
                  This will end <strong style={{ color: homeTheme.text.primary }}>all active committee role assignments</strong> and close the current year{currentYear ? ` (${currentYear.year_label})` : ''}. A new committee year will be created.
                </p>

                <div
                  className="rounded-lg p-3 mb-5 text-sm border"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.08)',
                    borderColor: 'rgba(245, 158, 11, 0.3)',
                    color: '#f59e0b',
                  }}
                >
                  This action cannot be undone. All current role assignments will be archived under the current year.
                </div>

                <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                  New year label
                </label>
                <input
                  type="text"
                  value={handoverLabel}
                  onChange={e => setHandoverLabel(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && handoverLabel.trim()) setHandoverStep(2); }}
                  placeholder='e.g. 26/27'
                  maxLength={20}
                  className="w-full px-3 py-2 rounded-lg text-sm border mb-5"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                    fontSize: '16px',
                  }}
                  autoFocus
                />

                <div className="flex gap-3 justify-end flex-wrap">
                  <button
                    onClick={closeHandoverModal}
                    className="px-4 py-2 rounded-lg text-sm font-medium"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setHandoverStep(2)}
                    disabled={!handoverLabel.trim()}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                    style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
                  >
                    Next →
                  </button>
                </div>
              </>
            )}

            {/* ── Step 2 ── */}
            {handoverStep === 2 && (
              <>
                <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
                  New year: <strong style={{ color: homeTheme.text.primary }}>{handoverLabel}</strong>
                </p>
                <p className="text-sm mb-5" style={{ color: homeTheme.text.muted }}>
                  Optionally pre-assign members to roles in the new committee. You can always do this later from the Members tab.
                </p>

                {/* Pre-assignment rows */}
                <div className="mb-4">
                  <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: homeTheme.text.muted }}>
                    Pre-assign roles
                  </p>
                  {loadingHandoverData ? (
                    <div className="flex items-center gap-2 py-3" style={{ color: homeTheme.text.muted }}>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
                      <span className="text-sm">Loading members and roles...</span>
                    </div>
                  ) : (
                    <>
                      {preAssignRows.length === 0 && (
                        <p className="text-sm mb-3" style={{ color: homeTheme.text.muted }}>No pre-assignments added.</p>
                      )}
                      <div className="space-y-2 mb-3">
                        {preAssignRows.map(row => (
                          <div key={row.id} className="flex items-center gap-2 flex-wrap">
                            <select
                              value={row.userId ?? ''}
                              onChange={e => updatePreAssignRow(row.id, 'userId', e.target.value ? parseInt(e.target.value) : null)}
                              className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm border"
                              style={{
                                backgroundColor: homeTheme.background.primary,
                                borderColor: `${homeTheme.accents.primary}33`,
                                color: homeTheme.text.primary,
                                fontSize: '16px',
                              }}
                            >
                              <option value="">Select member...</option>
                              {handoverUsers.map(u => (
                                <option key={u.user_id} value={u.user_id}>{u.display_name} (@{u.username})</option>
                              ))}
                            </select>
                            <select
                              value={row.roleId ?? ''}
                              onChange={e => updatePreAssignRow(row.id, 'roleId', e.target.value ? parseInt(e.target.value) : null)}
                              className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm border"
                              style={{
                                backgroundColor: homeTheme.background.primary,
                                borderColor: `${homeTheme.accents.primary}33`,
                                color: homeTheme.text.primary,
                                fontSize: '16px',
                              }}
                            >
                              <option value="">Select role...</option>
                              {nonPresidentRoles.map(r => (
                                <option key={r.role_id} value={r.role_id}>{r.role_name}</option>
                              ))}
                            </select>
                            <button
                              onClick={() => removePreAssignRow(row.id)}
                              className="shrink-0 p-2 rounded-lg transition-colors"
                              style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#f87171' }}
                              title="Remove row"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        onClick={addPreAssignRow}
                        className="text-sm font-medium transition-colors"
                        style={{ color: homeTheme.accents.primary }}
                      >
                        + Add row
                      </button>
                    </>
                  )}
                </div>

                {/* Divider */}
                <div className="my-5 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }} />

                {/* Presidency handover section */}
                <div className="mb-5">
                  <div className="flex items-center gap-2 mb-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={handoverPresidency}
                        onChange={e => {
                          setHandoverPresidency(e.target.checked);
                          if (!e.target.checked) setPresidencyUserId(null);
                        }}
                        className="rounded"
                      />
                      <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                        Also hand over presidency?
                      </span>
                    </label>
                    <div className="relative">
                      <button
                        onMouseEnter={() => setShowPresidencyTooltip(true)}
                        onMouseLeave={() => setShowPresidencyTooltip(false)}
                        className="w-4 h-4 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                        style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                        type="button"
                      >
                        i
                      </button>
                      {showPresidencyTooltip && (
                        <div
                          className="absolute bottom-6 left-0 z-10 w-64 text-xs rounded-lg p-3 shadow-xl"
                          style={{
                            backgroundColor: homeTheme.background.primary,
                            border: `1px solid ${homeTheme.accents.primary}22`,
                            color: homeTheme.text.secondary,
                          }}
                        >
                          Presidency is normally managed via the Members tab. This shortcut hands it over at the same time as the year handover.
                        </div>
                      )}
                    </div>
                  </div>

                  {handoverPresidency && (
                    <select
                      value={presidencyUserId ?? ''}
                      onChange={e => setPresidencyUserId(e.target.value ? parseInt(e.target.value) : null)}
                      className="w-full px-3 py-2 rounded-lg text-sm border mt-2"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: `${homeTheme.accents.primary}33`,
                        color: homeTheme.text.primary,
                        fontSize: '16px',
                      }}
                    >
                      <option value="">Select new president...</option>
                      {handoverUsers.map(u => (
                        <option key={u.user_id} value={u.user_id}>{u.display_name} (@{u.username})</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex gap-3 justify-end flex-wrap">
                  <button
                    onClick={() => setHandoverStep(1)}
                    disabled={isHandingOver}
                    className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
                  >
                    ← Back
                  </button>
                  <button
                    onClick={handleYearHandover}
                    disabled={isHandingOver}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                    style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
                  >
                    {isHandingOver ? 'Processing...' : 'Confirm Handover'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CommitteeYearManager;
