import { useRef, useState, useCallback } from 'react';

interface Props {
  imageUrl: string;
  focalX: number;
  focalY: number;
  onChange: (x: number, y: number) => void;
  /** Desktop banner aspect ratio [width, height]. E.g. [4,1] for hero, [6,1] for profile banner */
  desktopAspect?: [number, number];
  /** Mobile banner aspect ratio [width, height]. E.g. [1.1,1] for hero, [2,1] for profile banner */
  mobileAspect?: [number, number];
}

const SIZES: Record<string, string> = { sm: '40%', md: '70%', lg: '100%' };

const FocalPointPicker = ({
  imageUrl,
  focalX,
  focalY,
  onChange,
  desktopAspect = [4, 1],
  mobileAspect = [1.1, 1],
}: Props) => {
  const [tab, setTab] = useState<'desktop' | 'mobile'>('desktop');
  const [size, setSize] = useState<'sm' | 'md' | 'lg'>('lg');
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const aspect = tab === 'desktop' ? desktopAspect : mobileAspect;

  const setFocal = useCallback((clientX: number, clientY: number) => {
    // Only called from the viewfinder's own pointer handlers, so the ref is always attached
    const rect = containerRef.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(0, Math.min(100, Math.round(((clientY - rect.top) / rect.height) * 100)));
    onChange(x, y);
  }, [onChange]);

  return (
    <div className="space-y-2">
      {/* Header: label + size controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
          Click or drag to set focus · {focalX}%, {focalY}%
        </span>
        <div className="flex gap-1 shrink-0">
          {(['sm', 'md', 'lg'] as const).map(s => (
            <button
              key={s}
              type="button"
              onClick={() => setSize(s)}
              className="px-2 py-0.5 rounded text-[10px] font-mono"
              style={{
                backgroundColor: size === s ? 'rgba(99,102,241,0.3)' : 'rgba(255,255,255,0.06)',
                color: size === s ? '#a5b4fc' : 'rgba(255,255,255,0.35)',
              }}
            >
              {s.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop / Mobile tabs */}
      <div className="flex gap-1.5">
        {(['desktop', 'mobile'] as const).map(t => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors"
            style={{
              backgroundColor: tab === t ? 'rgba(99,102,241,0.25)' : 'rgba(255,255,255,0.05)',
              color: tab === t ? '#a5b4fc' : 'rgba(255,255,255,0.35)',
            }}
          >
            {t === 'desktop' ? (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <rect x="2" y="3" width="20" height="14" rx="2" strokeWidth={2} />
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 21h8M12 17v4" strokeWidth={2} />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <rect x="5" y="2" width="14" height="20" rx="2" strokeWidth={2} />
                <line x1="12" y1="18" x2="12" y2="18.5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
              </svg>
            )}
            {t === 'desktop' ? 'Desktop' : 'Mobile'}
          </button>
        ))}
      </div>

      {/* Viewfinder - click/drag to set focal point */}
      <div style={{ width: SIZES[size], transition: 'width 0.15s ease' }}>
        <div
          ref={containerRef}
          className="relative rounded overflow-hidden"
          style={{
            aspectRatio: `${aspect[0]}/${aspect[1]}`,
            cursor: 'crosshair',
            userSelect: 'none',
            backgroundImage: `url(${imageUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: `${focalX}% ${focalY}%`,
          }}
          onMouseDown={e => { dragging.current = true; setFocal(e.clientX, e.clientY); }}
          onMouseMove={e => { if (dragging.current) setFocal(e.clientX, e.clientY); }}
          onMouseUp={() => { dragging.current = false; }}
          onMouseLeave={() => { dragging.current = false; }}
          onTouchStart={e => setFocal(e.touches[0].clientX, e.touches[0].clientY)}
          onTouchMove={e => { e.preventDefault(); setFocal(e.touches[0].clientX, e.touches[0].clientY); }}
        >
          {/* Crosshair lines */}
          <div
            className="absolute inset-y-0 pointer-events-none"
            style={{
              left: `${focalX}%`,
              width: 1,
              backgroundColor: 'rgba(255,255,255,0.35)',
              transform: 'translateX(-0.5px)',
            }}
          />
          <div
            className="absolute inset-x-0 pointer-events-none"
            style={{
              top: `${focalY}%`,
              height: 1,
              backgroundColor: 'rgba(255,255,255,0.35)',
              transform: 'translateY(-0.5px)',
            }}
          />
          {/* Focus dot */}
          <div
            className="absolute w-4 h-4 rounded-full border-2 border-white pointer-events-none -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${focalX}%`,
              top: `${focalY}%`,
              backgroundColor: 'rgba(99,102,241,0.9)',
              boxShadow: '0 0 0 3px rgba(99,102,241,0.35), 0 2px 8px rgba(0,0,0,0.7)',
              zIndex: 10,
            }}
          />
          {/* Ratio label */}
          <div className="absolute bottom-1 right-1.5 text-[10px] text-white/50 pointer-events-none font-mono bg-black/30 px-1 rounded">
            {aspect[0]}:{aspect[1]}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FocalPointPicker;
