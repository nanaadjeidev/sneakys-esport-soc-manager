import React, { useEffect, useState } from 'react';
import homeTheme from '../../config/homeTheme';
import {
  type HelpTopic, type HelpStep, type MathBlock, type HelpTopicTree,
  fetchAdminHelpTopics, createHelpTopic, updateHelpTopic, deleteHelpTopic,
  buildTree, uploadHelpScreenshot,
} from '../../services/helpService';

const cardStyle = {
  backgroundColor: homeTheme.background.secondary,
  borderColor: `${homeTheme.accents.primary}22`,
};

const inputStyle = {
  backgroundColor: homeTheme.background.primary,
  borderColor: `${homeTheme.accents.primary}33`,
  color: homeTheme.text.primary,
};

const EMPTY_TOPIC: Omit<HelpTopic, 'id' | 'created_at' | 'updated_at'> = {
  slug: '',
  parent_slug: null,
  title: '',
  intro: '',
  steps: [],
  tips: [],
  math_blocks: [],
  sort_order: 0,
  is_published: true,
};

// ── Shared helpers ─────────────────────────────────────────────────────────────

function TreeItem({
  node, depth, selected, onSelect,
}: {
  node: HelpTopicTree;
  depth: number;
  selected: HelpTopic | null;
  onSelect: (t: HelpTopic) => void;
}) {
  const [open, setOpen] = useState(depth === 0);
  const isSelected = selected?.id === node.id;

  return (
    <li>
      <button
        onClick={() => { onSelect(node); if (node.children.length) setOpen(o => !o); }}
        className="w-full flex items-center gap-2 px-3 py-2 rounded text-left text-sm transition-colors"
        style={{
          paddingLeft: `${12 + depth * 16}px`,
          backgroundColor: isSelected ? `${homeTheme.accents.primary}22` : 'transparent',
          color: isSelected ? homeTheme.accents.primary : homeTheme.text.secondary,
        }}
      >
        {node.children.length > 0 ? (
          <svg className={`w-3 h-3 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        ) : <span className="w-3 h-3 shrink-0" />}
        <span className="flex-1 truncate">{node.title}</span>
        {!node.is_published && (
          <span className="text-xs px-1.5 py-0.5 rounded bg-gray-700 text-gray-400 ml-1">Draft</span>
        )}
      </button>
      {open && node.children.length > 0 && (
        <ul>
          {node.children.map(c => (
            <TreeItem key={c.slug} node={c} depth={depth + 1} selected={selected} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </li>
  );
}

// ── Step editor ────────────────────────────────────────────────────────────────

function StepImageUpload({ step, onUpdate }: {
  step: HelpStep;
  onUpdate: (field: keyof HelpStep, val: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = React.useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const { url } = await uploadHelpScreenshot(file);
      onUpdate('image_url', url);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <input
        className="w-full rounded px-3 py-2 text-sm border outline-none focus:ring-1"
        style={{ ...inputStyle, '--tw-ring-color': homeTheme.accents.primary } as React.CSSProperties}
        placeholder="Screenshot caption (optional)"
        value={step.screenshot_caption ?? ''}
        onChange={e => onUpdate('screenshot_caption', e.target.value)}
      />

      {/* Image upload row */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border transition-opacity disabled:opacity-60"
          style={{
            borderColor: `${homeTheme.accents.primary}44`,
            color: homeTheme.accents.primary,
            backgroundColor: `${homeTheme.accents.primary}08`,
          }}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
          {uploading ? 'Uploading...' : 'Upload screenshot'}
        </button>
        {step.image_url && (
          <button
            type="button"
            onClick={() => onUpdate('image_url', '')}
            className="flex items-center gap-1 px-2 py-1.5 rounded text-xs transition-colors"
            style={{ color: '#f87171', backgroundColor: 'rgba(248,113,113,0.1)' }}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
            Remove
          </button>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>

      {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}

      {step.image_url && (
        <img
          src={step.image_url}
          alt="screenshot preview"
          className="rounded-lg border max-h-40 w-auto object-cover mt-1"
          style={{ borderColor: `${homeTheme.accents.primary}22` }}
          onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      )}
    </div>
  );
}

function StepsEditor({ steps, onChange }: {
  steps: HelpStep[];
  onChange: (steps: HelpStep[]) => void;
}) {
  const add = () => onChange([...steps, { title: '', description: '', screenshot_caption: '', image_url: '' }]);
  const remove = (i: number) => onChange(steps.filter((_, idx) => idx !== i));
  const update = (i: number, field: keyof HelpStep, val: string) => {
    const next = steps.map((s, idx) => idx === i ? { ...s, [field]: val } : s);
    onChange(next);
  };
  const move = (i: number, dir: -1 | 1) => {
    const next = [...steps];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {steps.map((step, i) => (
        <div key={i} className="rounded-lg border p-4 space-y-2" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.primary }}>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold" style={{ color: homeTheme.text.muted }}>Step {i + 1}</span>
            <div className="ml-auto flex gap-1">
              <button onClick={() => move(i, -1)} disabled={i === 0}
                className="p-1 rounded hover:bg-white/10 disabled:opacity-30 transition-colors"
                style={{ color: homeTheme.text.muted }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                </svg>
              </button>
              <button onClick={() => move(i, 1)} disabled={i === steps.length - 1}
                className="p-1 rounded hover:bg-white/10 disabled:opacity-30 transition-colors"
                style={{ color: homeTheme.text.muted }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <button onClick={() => remove(i)} className="p-1 rounded hover:bg-red-500/20 transition-colors" style={{ color: '#f87171' }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
          <input
            className="w-full rounded px-3 py-2 text-sm border outline-none focus:ring-1"
            style={{ ...inputStyle, '--tw-ring-color': homeTheme.accents.primary } as React.CSSProperties}
            placeholder="Step title"
            value={step.title}
            onChange={e => update(i, 'title', e.target.value)}
          />
          <textarea
            className="w-full rounded px-3 py-2 text-sm border outline-none focus:ring-1 resize-y min-h-[72px]"
            style={{ ...inputStyle, '--tw-ring-color': homeTheme.accents.primary } as React.CSSProperties}
            placeholder="Step description"
            value={step.description}
            onChange={e => update(i, 'description', e.target.value)}
          />
          <StepImageUpload step={step} onUpdate={(field, val) => update(i, field, val)} />
        </div>
      ))}
      <button
        onClick={add}
        className="w-full py-2 rounded border border-dashed text-sm transition-colors flex items-center justify-center gap-2"
        style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
        Add step
      </button>
    </div>
  );
}

// ── Tips editor ────────────────────────────────────────────────────────────────

function TipsEditor({ tips, onChange }: { tips: string[]; onChange: (tips: string[]) => void }) {
  return (
    <div className="space-y-2">
      {tips.map((tip, i) => (
        <div key={i} className="flex gap-2">
          <input
            className="flex-1 rounded px-3 py-2 text-sm border outline-none"
            style={inputStyle}
            placeholder={`Tip ${i + 1}`}
            value={tip}
            onChange={e => onChange(tips.map((t, j) => j === i ? e.target.value : t))}
          />
          <button
            onClick={() => onChange(tips.filter((_, j) => j !== i))}
            className="p-2 rounded hover:bg-red-500/20 transition-colors shrink-0"
            style={{ color: '#f87171' }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
      <button
        onClick={() => onChange([...tips, ''])}
        className="w-full py-2 rounded border border-dashed text-sm transition-colors flex items-center justify-center gap-2"
        style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
        Add tip
      </button>
    </div>
  );
}

// ── Math blocks editor ─────────────────────────────────────────────────────────

function MathBlocksEditor({ blocks, onChange }: { blocks: MathBlock[]; onChange: (b: MathBlock[]) => void }) {
  const add = () => onChange([...blocks, { heading: '', latex: '', description: '' }]);
  const remove = (i: number) => onChange(blocks.filter((_, idx) => idx !== i));
  const update = (i: number, field: keyof MathBlock, val: string) => {
    onChange(blocks.map((b, idx) => idx === i ? { ...b, [field]: val } : b));
  };
  const move = (i: number, dir: -1 | 1) => {
    const next = [...blocks];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {blocks.map((block, i) => (
        <div key={i} className="rounded-lg border p-4 space-y-2" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.primary }}>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold" style={{ color: homeTheme.text.muted }}>Equation {i + 1}</span>
            <div className="ml-auto flex gap-1">
              <button onClick={() => move(i, -1)} disabled={i === 0}
                className="p-1 rounded hover:bg-white/10 disabled:opacity-30 transition-colors"
                style={{ color: homeTheme.text.muted }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                </svg>
              </button>
              <button onClick={() => move(i, 1)} disabled={i === blocks.length - 1}
                className="p-1 rounded hover:bg-white/10 disabled:opacity-30 transition-colors"
                style={{ color: homeTheme.text.muted }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <button onClick={() => remove(i)} className="p-1 rounded hover:bg-red-500/20 transition-colors" style={{ color: '#f87171' }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
          <input
            className="w-full rounded px-3 py-2 text-sm border outline-none focus:ring-1"
            style={{ ...inputStyle, '--tw-ring-color': homeTheme.accents.primary } as React.CSSProperties}
            placeholder="Heading (e.g. Player skill representation)"
            value={block.heading}
            onChange={e => update(i, 'heading', e.target.value)}
          />
          <textarea
            className="w-full rounded px-3 py-2 text-sm border outline-none focus:ring-1 resize-y min-h-[64px] font-mono"
            style={{ ...inputStyle, '--tw-ring-color': homeTheme.accents.primary, fontSize: '12px' } as React.CSSProperties}
            placeholder="LaTeX (e.g. \mu_i \sim \mathcal{N}(\mu_0, \sigma_0^2))"
            value={block.latex}
            onChange={e => update(i, 'latex', e.target.value)}
          />
          <textarea
            className="w-full rounded px-3 py-2 text-sm border outline-none focus:ring-1 resize-y min-h-[56px]"
            style={{ ...inputStyle, '--tw-ring-color': homeTheme.accents.primary } as React.CSSProperties}
            placeholder="Plain-text explanation shown below the equation"
            value={block.description}
            onChange={e => update(i, 'description', e.target.value)}
          />
        </div>
      ))}
      <button
        onClick={add}
        className="w-full py-2 rounded border border-dashed text-sm transition-colors flex items-center justify-center gap-2"
        style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
        Add equation
      </button>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

const HelpContentManager = () => {
  const [topics, setTopics] = useState<HelpTopic[]>([]);
  const [tree, setTree] = useState<HelpTopicTree[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<HelpTopic | null>(null);
  const [form, setForm] = useState<Omit<HelpTopic, 'id' | 'created_at' | 'updated_at'>>(EMPTY_TOPIC);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HelpTopic | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    try {
      setError(null);
      const data = await fetchAdminHelpTopics();
      setTopics(data);
      setTree(buildTree(data));
    } catch {
      setError('Failed to load help topics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openTopic = (t: HelpTopic) => {
    setSelected(t);
    setCreating(false);
    setForm({ slug: t.slug, parent_slug: t.parent_slug, title: t.title, intro: t.intro, steps: t.steps, tips: t.tips, math_blocks: t.math_blocks ?? [], sort_order: t.sort_order, is_published: t.is_published ?? true });
    setSaveError(null);
  };

  const openNew = () => {
    setSelected(null);
    setCreating(true);
    setForm({ ...EMPTY_TOPIC });
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { setSaveError('Title is required.'); return; }
    if (!form.slug.trim()) { setSaveError('Slug is required.'); return; }
    setSaving(true);
    setSaveError(null);
    try {
      if (creating) {
        await createHelpTopic(form);
      } else if (selected) {
        await updateHelpTopic(selected.id, form);
      }
      setCreating(false);
      setSelected(null);
      await load();
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save topic.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHelpTopic(deleteTarget.id);
      setDeleteTarget(null);
      if (selected?.id === deleteTarget.id) setSelected(null);
      await load();
    } catch {
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const field = (label: string, node: React.ReactNode) => (
    <div>
      <label className="block text-xs font-semibold mb-1.5" style={{ color: homeTheme.text.muted }}>{label}</label>
      {node}
    </div>
  );

  const inp = (placeholder: string, key: keyof typeof form, className?: string) => (
    <input
      className={`w-full rounded px-3 py-2 text-sm border outline-none focus:ring-1 ${className ?? ''}`}
      style={{ ...inputStyle, '--tw-ring-color': homeTheme.accents.primary } as React.CSSProperties}
      placeholder={placeholder}
      value={(form[key] as string) ?? ''}
      onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
    />
  );

  return (
    <div style={{ color: homeTheme.text.primary }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.text.primary }}>Help Content</h1>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>Manage help centre topics and step-by-step guides</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New topic
        </button>
      </div>

      {loading ? (
        <p style={{ color: homeTheme.text.muted }}>Loading...</p>
      ) : error ? (
        <p className="text-red-400">{error}</p>
      ) : (
        <div className="flex gap-6 items-start">
          {/* Topic tree */}
          <div className="w-72 shrink-0 rounded-xl border p-4" style={cardStyle}>
            <p className="text-xs font-semibold mb-3" style={{ color: homeTheme.text.muted }}>Topics ({topics.length})</p>
            <ul className="space-y-0.5">
              {tree.map(node => (
                <TreeItem key={node.slug} node={node} depth={0} selected={selected} onSelect={openTopic} />
              ))}
            </ul>
            {topics.length === 0 && (
              <p className="text-sm italic" style={{ color: homeTheme.text.muted }}>No topics yet.</p>
            )}
          </div>

          {/* Editor panel */}
          {(creating || selected) && (
            <div className="flex-1 min-w-0 rounded-xl border p-6 space-y-5" style={cardStyle}>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="text-lg font-semibold" style={{ color: homeTheme.text.primary }}>
                  {creating ? 'New topic' : `Editing: ${selected!.title}`}
                </h2>
                {selected && !creating && (
                  <button
                    onClick={() => setDeleteTarget(selected)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm transition-colors"
                    style={{ color: '#f87171', backgroundColor: 'rgba(248,113,113,0.1)' }}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Delete
                  </button>
                )}
              </div>

              {field('Title', inp('e.g. Creating a Trial', 'title'))}
              {field('Slug', inp('e.g. trials.creating', 'slug'))}
              {field('Parent slug (leave blank for root)', inp('e.g. trials', 'parent_slug'))}
              {field('Sort order', (
                <input
                  type="number"
                  className="w-24 rounded px-3 py-2 text-sm border outline-none"
                  style={inputStyle}
                  value={form.sort_order}
                  onChange={e => setForm(f => ({ ...f, sort_order: Number(e.target.value) }))}
                />
              ))}
              {field('Intro paragraph', (
                <textarea
                  className="w-full rounded px-3 py-2 text-sm border outline-none resize-y min-h-[80px]"
                  style={inputStyle}
                  placeholder="A short intro explaining what this section covers."
                  value={form.intro}
                  onChange={e => setForm(f => ({ ...f, intro: e.target.value }))}
                />
              ))}
              {field('Steps', (
                <StepsEditor steps={form.steps} onChange={steps => setForm(f => ({ ...f, steps }))} />
              ))}
              {field('Tips', (
                <TipsEditor tips={form.tips} onChange={tips => setForm(f => ({ ...f, tips }))} />
              ))}
              {field('Equation blocks (LaTeX, shown in the "For the nerds" section)', (
                <MathBlocksEditor blocks={form.math_blocks ?? []} onChange={math_blocks => setForm(f => ({ ...f, math_blocks }))} />
              ))}
              {field('Visibility', (
                <label className="flex items-center gap-3 cursor-pointer">
                  <div
                    onClick={() => setForm(f => ({ ...f, is_published: !f.is_published }))}
                    className={`relative w-10 h-5 rounded-full transition-colors ${form.is_published ? 'bg-indigo-600' : 'bg-gray-600'}`}
                  >
                    <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_published ? 'translate-x-5' : ''}`} />
                  </div>
                  <span className="text-sm" style={{ color: homeTheme.text.secondary }}>
                    {form.is_published ? 'Published' : 'Draft (hidden from users)'}
                  </span>
                </label>
              ))}

              {saveError && <p className="text-sm text-red-400">{saveError}</p>}

              <div className="flex gap-3">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="px-5 py-2 rounded-lg text-sm font-medium transition-opacity disabled:opacity-60"
                  style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
                >
                  {saving ? 'Saving...' : 'Save topic'}
                </button>
                <button
                  onClick={() => { setSelected(null); setCreating(false); }}
                  className="px-4 py-2 rounded-lg text-sm transition-colors"
                  style={{ color: homeTheme.text.muted, backgroundColor: 'transparent' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {!creating && !selected && (
            <div className="flex-1 flex items-center justify-center py-16">
              <p className="text-sm italic" style={{ color: homeTheme.text.muted }}>Select a topic from the list to edit it.</p>
            </div>
          )}
        </div>
      )}

      {/* Delete confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="rounded-xl border p-6 max-w-sm w-full space-y-4" style={cardStyle}>
            <h3 className="font-semibold text-lg" style={{ color: homeTheme.text.primary }}>Delete topic?</h3>
            <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
              This will permanently delete <strong>{deleteTarget.title}</strong> and any child topics that reference it as a parent. This cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded text-sm" style={{ color: homeTheme.text.muted }}>Cancel</button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 rounded text-sm font-medium transition-opacity disabled:opacity-60"
                style={{ backgroundColor: '#ef4444', color: '#fff' }}
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HelpContentManager;
