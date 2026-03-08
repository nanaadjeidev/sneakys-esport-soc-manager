import React, { useState, useEffect } from 'react';

interface Channel {
  id: string;
  name: string;
  parentId?: string | null;
}

interface Category {
  id: string;
  name: string;
}

interface DiscordChannelPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  uniId: string;
  trialSessionId: string;
  /** The currently linked category ID (if any) */
  currentCategoryId: string | null;
  /** The currently linked staging voice ID (if any) */
  currentStagingVoiceId: string | null;
  /** Called after a successful category or staging update */
  onUpdated: (update: { categoryId?: string; stagingVoiceId?: string }) => void;
  /** Whether to show the category picker section */
  showCategory?: boolean;
  /** Whether to show the staging channel picker section */
  showStaging?: boolean;
  /** Whether to show the "Create staging" option (POST /create-staging) */
  canCreateStaging?: boolean;
}

export const DiscordChannelPickerModal: React.FC<DiscordChannelPickerModalProps> = ({
  isOpen,
  onClose,
  uniId,
  trialSessionId,
  currentCategoryId,
  currentStagingVoiceId,
  onUpdated,
  showCategory = true,
  showStaging = true,
  canCreateStaging = true,
}) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [voiceChannels, setVoiceChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(currentCategoryId || '');
  const [selectedStagingId, setSelectedStagingId] = useState<string>(currentStagingVoiceId || '');

  const [savingCategory, setSavingCategory] = useState(false);
  const [savingStaging, setSavingStaging] = useState(false);
  const [creatingStaging, setCreatingStaging] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [stagingError, setStagingError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    fetch(`/api/committee/${uniId}/discord/channels`, { credentials: 'include' })
      .then(r => r.json())
      .then(data => {
        if (data.error) { setError(data.error); return; }
        setCategories(data.categories || []);
        setVoiceChannels(data.voiceChannels || []);
      })
      .catch(() => setError('Failed to load Discord channels'))
      .finally(() => setLoading(false));
  }, [isOpen, uniId]);

  // Reset selected values when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedCategoryId(currentCategoryId || '');
      setSelectedStagingId(currentStagingVoiceId || '');
      setCategoryError(null);
      setStagingError(null);
    }
  }, [isOpen, currentCategoryId, currentStagingVoiceId]);

  if (!isOpen) return null;

  const voiceInCategory = selectedCategoryId
    ? voiceChannels.filter(v => v.parentId === selectedCategoryId)
    : voiceChannels;

  const handleSaveCategory = async () => {
    if (!selectedCategoryId) return;
    const isChange = currentCategoryId && selectedCategoryId !== currentCategoryId;
    if (isChange) {
      const ok = window.confirm('This trial already has a category set. Changing it will affect voice channel assignments. Continue?');
      if (!ok) return;
    }
    setSavingCategory(true);
    setCategoryError(null);
    try {
      const res = await fetch(
        `/api/committee/${uniId}/discord/trials/${trialSessionId}/set-category`,
        {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ categoryId: selectedCategoryId }),
        }
      );
      const data = await res.json();
      if (!res.ok) { setCategoryError(data.error || 'Failed to save'); return; }
      onUpdated({ categoryId: selectedCategoryId });
    } catch {
      setCategoryError('Network error');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleCreateStaging = async () => {
    setCreatingStaging(true);
    setStagingError(null);
    try {
      const res = await fetch(
        `/api/committee/${uniId}/discord/trials/${trialSessionId}/create-staging`,
        { method: 'POST', credentials: 'include' }
      );
      const data = await res.json();
      if (!res.ok) { setStagingError(data.error || 'Failed to create'); return; }
      onUpdated({ stagingVoiceId: data.stagingVoiceId });
    } catch {
      setStagingError('Network error');
    } finally {
      setCreatingStaging(false);
    }
  };

  const handleSaveStaging = async () => {
    if (!selectedStagingId) return;
    setSavingStaging(true);
    setStagingError(null);
    try {
      const res = await fetch(
        `/api/committee/${uniId}/discord/trials/${trialSessionId}/set-staging`,
        {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stagingVoiceId: selectedStagingId }),
        }
      );
      const data = await res.json();
      if (!res.ok) { setStagingError(data.error || 'Failed to save'); return; }
      onUpdated({ stagingVoiceId: selectedStagingId });
    } catch {
      setStagingError('Network error');
    } finally {
      setSavingStaging(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-end sm:items-center justify-center z-50 p-0 sm:p-4">
      <div className="bg-slate-800 border border-slate-700 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[80vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
          <h3 className="text-base font-semibold text-white">Discord Channel Setup</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-5">
          {loading && (
            <div className="flex items-center justify-center py-8">
              <svg className="w-6 h-6 animate-spin text-slate-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            </div>
          )}

          {error && (
            <p className="text-sm text-red-400 text-center py-2">{error}</p>
          )}

          {!loading && !error && (
            <>
              {/* Category selector */}
              {showCategory && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Trial Category
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedCategoryId}
                      onChange={e => setSelectedCategoryId(e.target.value)}
                      className="flex-1 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                      style={{ fontSize: '16px' }}
                    >
                      <option value="">Select a category…</option>
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <button
                      onClick={handleSaveCategory}
                      disabled={!selectedCategoryId || selectedCategoryId === currentCategoryId || savingCategory}
                      className="px-3 py-2 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      {savingCategory ? (
                        <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                      ) : 'Set'}
                    </button>
                  </div>
                  {categoryError && <p className="text-xs text-red-400 mt-1">{categoryError}</p>}
                  {currentCategoryId && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Currently linked: {categories.find(c => c.id === currentCategoryId)?.name || currentCategoryId}
                    </p>
                  )}
                </div>
              )}

              {/* Staging channel selector */}
              {showStaging && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Staging Voice Channel
                  </label>
                  {!selectedCategoryId && !voiceChannels.length ? (
                    <p className="text-xs text-slate-500">Select a category first to filter channels.</p>
                  ) : (
                    <>
                      <div className="flex gap-2">
                        <select
                          value={selectedStagingId}
                          onChange={e => setSelectedStagingId(e.target.value)}
                          className="flex-1 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                          style={{ fontSize: '16px' }}
                        >
                          <option value="">Select a voice channel…</option>
                          {voiceInCategory.map(v => (
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </select>
                        <button
                          onClick={handleSaveStaging}
                          disabled={!selectedStagingId || selectedStagingId === currentStagingVoiceId || savingStaging}
                          className="px-3 py-2 rounded-lg text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          {savingStaging ? (
                            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                            </svg>
                          ) : 'Set'}
                        </button>
                      </div>
                      {stagingError && <p className="text-xs text-red-400 mt-1">{stagingError}</p>}
                      {currentStagingVoiceId && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Currently linked: {voiceChannels.find(v => v.id === currentStagingVoiceId)?.name || currentStagingVoiceId}
                        </p>
                      )}
                      {canCreateStaging && !currentStagingVoiceId && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex-1 h-px bg-slate-700" />
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider">or</span>
                          <div className="flex-1 h-px bg-slate-700" />
                        </div>
                      )}
                      {canCreateStaging && !currentStagingVoiceId && (
                        <button
                          onClick={handleCreateStaging}
                          disabled={creatingStaging}
                          className="mt-2 w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-violet-500/40 bg-violet-600/20 text-violet-300 hover:bg-violet-600/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          {creatingStaging ? (
                            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                            </svg>
                          ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                          )}
                          Create New Staging Channel
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-700 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
