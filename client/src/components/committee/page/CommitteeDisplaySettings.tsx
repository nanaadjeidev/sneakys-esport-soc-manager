import { useState, useEffect } from 'react';
import homeTheme from '../../../config/homeTheme';
import { getPageConfig, updatePageConfig } from '../../../services/committeePageService';
import { PageConfig } from '../../../types/universityProfile';

const LAYOUTS = [
  {
    value: 'grid',
    label: 'Grid',
    desc: 'Avatar cards grouped by role, with role names as section headers.',
    preview: (accent: string) => (
      <div className="flex flex-wrap gap-1 justify-center">
        {[0, 1, 2].map(i => (
          <div key={i} className="w-8 h-10 rounded flex flex-col items-center gap-1 pt-1" style={{ backgroundColor: `${accent}18`, border: `1px solid ${accent}33` }}>
            <div className="w-4 h-4 rounded-full" style={{ backgroundColor: `${accent}44` }} />
            <div className="w-5 h-1.5 rounded" style={{ backgroundColor: `${accent}33` }} />
          </div>
        ))}
      </div>
    ),
  },
  {
    value: 'list',
    label: 'List',
    desc: 'Horizontal rows — avatar on the left, name and description on the right.',
    preview: (accent: string) => (
      <div className="space-y-1 w-full">
        {[0, 1, 2].map(i => (
          <div key={i} className="flex items-center gap-1.5 px-1.5 py-1 rounded" style={{ backgroundColor: `${accent}18`, border: `1px solid ${accent}33` }}>
            <div className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: `${accent}44` }} />
            <div className="flex-1 h-1.5 rounded" style={{ backgroundColor: `${accent}33` }} />
          </div>
        ))}
      </div>
    ),
  },
  {
    value: 'cards_with_role',
    label: 'Role cards',
    desc: 'Flat grid — role shown as a badge inside each card, no separate role headers.',
    preview: (accent: string) => (
      <div className="flex flex-wrap gap-1 justify-center">
        {[0, 1, 2].map(i => (
          <div key={i} className="w-8 h-12 rounded flex flex-col items-center gap-1 pt-1" style={{ backgroundColor: `${accent}18`, border: `1px solid ${accent}33` }}>
            <div className="w-4 h-4 rounded-full" style={{ backgroundColor: `${accent}44` }} />
            <div className="w-6 h-1.5 rounded-full" style={{ backgroundColor: `${accent}55` }} />
            <div className="w-5 h-1 rounded" style={{ backgroundColor: `${accent}33` }} />
          </div>
        ))}
      </div>
    ),
  },
] as const;

const CommitteeDisplaySettings = ({ uniId }: { uniId: number }) => {
  const [config, setConfig] = useState<PageConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accent = homeTheme.accents.primary;

  useEffect(() => {
    getPageConfig(uniId)
      .then(d => setConfig(d.config))
      .catch(() => setError('Failed to load committee display settings.'))
      .finally(() => setIsLoading(false));
  }, [uniId]);

  const handleLayoutChange = async (layout: string) => {
    if (!config || isSaving) return;
    const updated = { ...config, committee_tab_layout: layout };
    setConfig(updated);
    setIsSaving(true);
    setSaved(false);
    setError(null);
    try {
      await updatePageConfig(uniId, updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error && !config) {
    return (
      <div className="border border-red-500 bg-red-500/10 rounded-xl p-4 flex gap-3 text-red-400 text-sm">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <span>{error}</span>
      </div>
    );
  }

  const activeLayout = config?.committee_tab_layout || 'grid';

  return (
    <div className="max-w-2xl space-y-8">
      {/* Layout section */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>
            Committee tab layout
          </h3>
          <span
            className="text-xs px-2 py-0.5 rounded-full transition-opacity"
            style={{
              backgroundColor: saved ? 'rgba(34,197,94,0.15)' : isSaving ? `${accent}18` : 'transparent',
              color: saved ? '#4ade80' : isSaving ? accent : 'transparent',
            }}
          >
            {saved ? 'Saved' : isSaving ? 'Saving...' : ''}
          </span>
        </div>
        <p className="text-xs mb-4" style={{ color: homeTheme.text.muted }}>
          Controls how committee members are displayed on the public Committee tab of your university page.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {LAYOUTS.map(opt => {
            const active = activeLayout === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleLayoutChange(opt.value)}
                disabled={isSaving}
                className="flex flex-col gap-3 p-4 rounded-xl border-2 text-left transition-all disabled:opacity-60"
                style={{
                  borderColor: active ? accent : `${accent}22`,
                  backgroundColor: active ? `${accent}12` : homeTheme.background.primary,
                }}
              >
                {/* Mini preview */}
                <div className="w-full flex items-center justify-center h-14">
                  {opt.preview(accent)}
                </div>
                <div>
                  <p className="text-sm font-semibold mb-0.5" style={{ color: active ? accent : homeTheme.text.primary }}>
                    {opt.label}
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: homeTheme.text.muted }}>
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-3 border border-red-500 bg-red-500/10 rounded-lg p-3 flex gap-2 text-red-400 text-xs">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Also applies to committee_grid page section note */}
      <div
        className="rounded-xl p-4 flex gap-3 text-sm"
        style={{ backgroundColor: `${accent}0d`, border: `1px solid ${accent}22` }}
      >
        <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: accent }}>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p style={{ color: homeTheme.text.secondary }}>
          This setting controls the <strong style={{ color: homeTheme.text.primary }}>Committee tab</strong> on your public page.
          To set a different layout for an embedded <strong style={{ color: homeTheme.text.primary }}>Committee Members section</strong> in the Page Builder, configure it there separately.
        </p>
      </div>
    </div>
  );
};

export default CommitteeDisplaySettings;
