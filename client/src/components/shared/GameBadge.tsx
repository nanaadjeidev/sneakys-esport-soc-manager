/**
 * GameBadge - inline game icon + name chip.
 * GameSelect - custom dropdown that shows game icons.
 */

import { useState, useRef, useEffect } from 'react';

export interface GameOption {
  game_id: number;
  game_name: string;
  image_url?: string | null;
}

// ---- GameBadge ----------------------------------------------------------------
export const GameBadge = ({
  game,
  size = 'sm',
  className = '',
}: {
  game: GameOption;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) => {
  const iconSize = size === 'xs' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-5 h-5' : 'w-7 h-7';
  const textSize = size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-sm' : 'text-base';
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {game.image_url ? (
        <img
          src={game.image_url}
          alt={game.game_name}
          className={`${iconSize} rounded object-contain shrink-0`}
        />
      ) : (
        <span className={`${iconSize} rounded bg-gray-700 shrink-0`} />
      )}
      <span className={`${textSize} font-medium leading-none`}>{game.game_name}</span>
    </span>
  );
};

// ---- GameSelect ---------------------------------------------------------------
interface GameSelectProps {
  games: GameOption[];
  value: string | number;
  onChange: (gameId: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Tailwind / inline style applied to the trigger button */
  className?: string;
  style?: React.CSSProperties;
}

export const GameSelect = ({
  games,
  value,
  onChange,
  placeholder = 'Select a game…',
  disabled = false,
  className = '',
  style,
}: GameSelectProps) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = games.find(g => String(g.game_id) === String(value));

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`} style={style}>
      {/* Trigger */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-sm text-left"
        style={{
          backgroundColor: 'var(--gs-bg, #0f172a)',
          borderColor: 'var(--gs-border, rgba(99,102,241,0.3))',
          color: 'var(--gs-text, #e2e8f0)',
          opacity: disabled ? 0.5 : 1,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        {selected ? (
          <GameBadge game={selected} size="sm" className="flex-1 min-w-0" />
        ) : (
          <span className="flex-1 opacity-50 truncate">{placeholder}</span>
        )}
        <svg
          className="w-4 h-4 shrink-0 opacity-50"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <div
          className="absolute z-50 w-full mt-1 rounded-lg border shadow-xl overflow-hidden"
          style={{
            backgroundColor: 'var(--gs-bg, #0f172a)',
            borderColor: 'var(--gs-border, rgba(99,102,241,0.3))',
            maxHeight: '240px',
            overflowY: 'auto',
          }}
        >
          {/* Empty option */}
          <button
            type="button"
            onClick={() => { onChange(''); setOpen(false); }}
            className="w-full px-3 py-2 text-sm text-left hover:bg-white/5 transition-colors"
            style={{ color: 'var(--gs-muted, #94a3b8)' }}
          >
            {placeholder}
          </button>
          {games.map(game => (
            <button
              key={game.game_id}
              type="button"
              onClick={() => { onChange(String(game.game_id)); setOpen(false); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-white/5 transition-colors"
              style={{
                backgroundColor: String(game.game_id) === String(value) ? 'rgba(99,102,241,0.15)' : 'transparent',
                color: 'var(--gs-text, #e2e8f0)',
              }}
            >
              <GameBadge game={game} size="sm" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default GameBadge;
