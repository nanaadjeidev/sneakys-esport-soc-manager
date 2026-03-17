import { useState } from 'react';
import MDEditor from '@uiw/react-md-editor';
import homeTheme from '../../../config/homeTheme';
import { ArticlePayload } from '../../../types/universityProfile';
import ImageUpload from './ImageUpload';

interface ArticleFormData {
  title: string;
  content: string;
  cover_image_url: string;
  is_published: boolean;
}

interface Props {
  uniId: number;
  initial?: ArticleFormData;
  onSave: (data: ArticlePayload) => void;
  onClose: () => void;
}

const ArticleEditor = ({ uniId, initial, onSave, onClose }: Props) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [content, setContent] = useState(initial?.content || '');
  const [coverImageUrl, setCoverImageUrl] = useState(initial?.cover_image_url || '');
  const [isPublished, setIsPublished] = useState(initial?.is_published || false);

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ backgroundColor: homeTheme.background.primary }}>
      {/* Header */}
      <div
        className="flex items-center gap-4 px-6 py-4 border-b shrink-0"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
      >
        <button onClick={onClose} className="text-sm hover:underline" style={{ color: homeTheme.text.muted }}>
          ← Back
        </button>
        <h2 className="text-lg font-bold flex-1" style={{ color: homeTheme.text.primary }}>
          {initial ? 'Edit Article' : 'New Article'}
        </h2>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={isPublished} onChange={e => setIsPublished(e.target.checked)} />
          <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Published</span>
        </label>
        <button
          onClick={() => onSave({ title, content, cover_image_url: coverImageUrl || undefined, is_published: isPublished })}
          className="px-5 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: homeTheme.accents.primary }}
        >
          {initial ? 'Save' : 'Create'}
        </button>
      </div>

      {/* Title & cover */}
      <div
        className="px-6 py-4 border-b shrink-0 space-y-3"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}11` }}
      >
        <input
          className="w-full px-3 py-2 rounded-lg border outline-none text-xl font-bold"
          style={inputStyle}
          placeholder="Article title..."
          value={title}
          onChange={e => setTitle(e.target.value)}
        />
        <ImageUpload uniId={uniId} placeholder="Cover image URL (optional)"
          value={coverImageUrl} onChange={setCoverImageUrl} />
      </div>

      {/* Editor */}
      <div className="flex-1 overflow-hidden" data-color-mode="dark">
        <MDEditor
          value={content}
          onChange={v => setContent(v || '')}
          height="100%"
          style={{ height: '100%', borderRadius: 0, flex: 1 }}
          preview="live"
        />
      </div>
    </div>
  );
};

export default ArticleEditor;
