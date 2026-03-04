import { useState, useRef, useCallback, useEffect } from 'react';
import homeTheme from '../../../config/homeTheme';

interface CropRect { x: number; y: number; w: number; h: number; }

const CropModal = ({
  imageUrl,
  uniId,
  onSave,
  onClose,
}: {
  imageUrl: string;
  uniId: number;
  onSave: (url: string) => void;
  onClose: () => void;
}) => {
  const [crop, setCrop] = useState<CropRect>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [dragState, setDragState] = useState<{
    type: 'new' | 'move';
    startMx: number;
    startMy: number;
    startCrop: CropRect;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const toRel = (clientX: number, clientY: number) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      rx: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      ry: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const { rx, ry } = toRel(e.clientX, e.clientY);
    const inside = rx >= crop.x && rx <= crop.x + crop.w && ry >= crop.y && ry <= crop.y + crop.h;
    if (inside) {
      setDragState({ type: 'move', startMx: rx, startMy: ry, startCrop: { ...crop } });
    } else {
      setCrop({ x: rx, y: ry, w: 0, h: 0 });
      setDragState({ type: 'new', startMx: rx, startMy: ry, startCrop: { x: rx, y: ry, w: 0, h: 0 } });
    }
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!dragState || !containerRef.current) return;
    const { rx, ry } = toRel(e.clientX, e.clientY);
    if (dragState.type === 'new') {
      setCrop({
        x: Math.min(rx, dragState.startMx),
        y: Math.min(ry, dragState.startMy),
        w: Math.abs(rx - dragState.startMx),
        h: Math.abs(ry - dragState.startMy),
      });
    } else {
      const dx = rx - dragState.startMx;
      const dy = ry - dragState.startMy;
      setCrop({
        ...dragState.startCrop,
        x: Math.max(0, Math.min(1 - dragState.startCrop.w, dragState.startCrop.x + dx)),
        y: Math.max(0, Math.min(1 - dragState.startCrop.h, dragState.startCrop.y + dy)),
      });
    }
  }, [dragState]);

  const handleMouseUp = useCallback(() => setDragState(null), []);

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  const handleApply = async () => {
    const img = imgRef.current;
    if (!img || !img.complete || crop.w < 0.01 || crop.h < 0.01) return;
    setUploading(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      const sx = Math.round(crop.x * nw);
      const sy = Math.round(crop.y * nh);
      const sw = Math.max(1, Math.round(crop.w * nw));
      const sh = Math.max(1, Math.round(crop.h * nh));
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Canvas export failed');
      const fd = new FormData();
      fd.append('image', blob, 'cropped.jpg');
      const res = await fetch(`/api/committee/${uniId}/page/upload-image`, {
        method: 'POST',
        body: fd,
        credentials: 'include',
      });
      const data = await res.json();
      if (data.url) onSave(data.url);
      else throw new Error(data.error || 'Upload failed');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('tainted') || msg.includes('cross-origin')) {
        setError('This image is hosted externally and cannot be cropped directly. Upload it first, then crop.');
      } else {
        setError(msg);
      }
    } finally {
      setUploading(false);
    }
  };

  const hasCrop = crop.w > 0.01 && crop.h > 0.01;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ backgroundColor: '#000000cc' }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="rounded-xl flex flex-col overflow-hidden"
        style={{ backgroundColor: homeTheme.background.secondary, maxWidth: '90vw', maxHeight: '90vh' }}
      >
        {/* Header */}
        <div
          className="flex items-center gap-3 px-4 py-3 border-b"
          style={{ borderColor: `${homeTheme.accents.primary}22` }}
        >
          <span className="font-bold text-sm flex-1" style={{ color: homeTheme.text.primary }}>Crop Image</span>
          <span className="text-xs" style={{ color: homeTheme.text.muted }}>Drag to select · click inside to move</span>
          <button onClick={onClose} style={{ color: homeTheme.text.muted }}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Image canvas */}
        <div
          ref={containerRef}
          className="relative select-none overflow-hidden"
          style={{ cursor: 'crosshair', maxWidth: '80vw', maxHeight: '65vh' }}
          onMouseDown={handleMouseDown}
        >
          <img
            ref={imgRef}
            src={imageUrl}
            alt="crop"
            crossOrigin="anonymous"
            draggable={false}
            className="block"
            style={{ maxWidth: '80vw', maxHeight: '65vh', display: 'block' }}
          />
          {/* Dimming overlay — 4 strips around crop box */}
          {(['top', 'bottom', 'left', 'right'] as const).map(side => {
            const cl = `${crop.x * 100}%`;
            const ct = `${crop.y * 100}%`;
            const cr = `${(1 - crop.x - crop.w) * 100}%`;
            const cb = `${(1 - crop.y - crop.h) * 100}%`;
            const style: React.CSSProperties = {
              position: 'absolute', backgroundColor: '#00000077', pointerEvents: 'none',
              ...(side === 'top'    ? { top: 0, left: 0, right: 0, height: ct } : {}),
              ...(side === 'bottom' ? { bottom: 0, left: 0, right: 0, height: cb } : {}),
              ...(side === 'left'   ? { top: ct, bottom: cb, left: 0, width: cl } : {}),
              ...(side === 'right'  ? { top: ct, bottom: cb, right: 0, width: cr } : {}),
            };
            return <div key={side} style={style} />;
          })}
          {/* Crop border */}
          {hasCrop && (
            <div
              className="absolute pointer-events-none"
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
                border: '2px dashed white',
                boxSizing: 'border-box',
                cursor: 'move',
              }}
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-4 py-3 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <span className="text-xs flex-1" style={{ color: error ? '#f87171' : homeTheme.text.muted }}>
            {error ?? (hasCrop
              ? `${Math.round(crop.w * 100)}% × ${Math.round(crop.h * 100)}%`
              : 'Draw a selection on the image above')}
          </span>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-sm"
            style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            disabled={uploading || !hasCrop}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: homeTheme.accents.primary, opacity: uploading || !hasCrop ? 0.5 : 1 }}
          >
            {uploading ? 'Saving…' : 'Crop & Save'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CropModal;
