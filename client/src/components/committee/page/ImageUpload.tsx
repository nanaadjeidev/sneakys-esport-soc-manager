import { useRef, useState } from 'react';
import homeTheme from '../../../config/homeTheme';
import CropModal from './CropModal';

interface Props {
  value: string;
  onChange: (url: string) => void;
  uniId: number;
  placeholder?: string;
}

const ImageUpload = ({ value, onChange, uniId, placeholder = 'Image URL' }: Props) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [showCrop, setShowCrop] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`/api/committee/${uniId}/page/upload-image`, {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      onChange(data.url);
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      {/* Primary: Upload button */}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 border-dashed text-sm font-medium transition-opacity"
        style={{
          borderColor: `${homeTheme.accents.primary}44`,
          backgroundColor: `${homeTheme.accents.primary}08`,
          color: homeTheme.accents.primary,
          opacity: uploading ? 0.6 : 1,
        }}
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
        {uploading ? 'Uploading...' : 'Upload Image'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Secondary: paste URL toggle */}
      <button
        type="button"
        onClick={() => setShowUrlInput(v => !v)}
        className="text-xs transition-opacity hover:opacity-80"
        style={{ color: homeTheme.text.muted }}
      >
        {showUrlInput ? '↑ hide URL input' : 'or paste a URL instead'}
      </button>

      {showUrlInput && (
        <input
          className="w-full px-3 py-2 rounded border outline-none text-sm"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: `${homeTheme.accents.primary}22`,
            color: homeTheme.text.primary,
          }}
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
        />
      )}

      {error && <p className="text-xs" style={{ color: '#ef4444' }}>{error}</p>}

      {value && (
        <div className="relative group inline-block">
          <img
            src={value}
            alt="preview"
            className="h-20 w-auto max-w-[160px] object-cover rounded"
            style={{ border: `1px solid ${homeTheme.accents.primary}22` }}
            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          {/* Crop button overlay */}
          <button
            type="button"
            onClick={() => setShowCrop(true)}
            className="absolute bottom-1 right-1 flex items-center gap-1 px-2 py-1 rounded text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity"
            style={{ backgroundColor: '#000000bb', color: '#fff' }}
            title="Crop image"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 2v14a2 2 0 002 2h14M2 6h14a2 2 0 012 2v14" />
            </svg>
            Crop
          </button>
        </div>
      )}

      {showCrop && value && (
        <CropModal
          imageUrl={value}
          uniId={uniId}
          onSave={url => { onChange(url); setShowCrop(false); }}
          onClose={() => setShowCrop(false)}
        />
      )}
    </div>
  );
};

export default ImageUpload;
