import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Player } from '../types';

export interface ContextMenuAction {
  label: string;
  onClick?: (player: Player) => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  children?: ContextMenuAction[];
}

interface ContextMenuProps {
  isOpen: boolean;
  x: number;
  y: number;
  player: Player | null;
  onClose: () => void;
  actions: ContextMenuAction[];
}

interface MenuItemProps {
  action: ContextMenuAction;
  player: Player;
  onClose: () => void;
  level?: number;
}

const MenuItem: React.FC<MenuItemProps> = ({ action, player, onClose, level = 0 }) => {
  const [showSubmenu, setShowSubmenu] = useState(false);
  const itemRef = useRef<HTMLButtonElement>(null);
  const [submenuPosition, setSubmenuPosition] = useState({ x: 0, y: 0 });

  const hasChildren = action.children && action.children.length > 0;

  useEffect(() => {
    if (showSubmenu && itemRef.current) {
      const rect = itemRef.current.getBoundingClientRect();
      setSubmenuPosition({
        x: rect.right,
        y: rect.top
      });
    }
  }, [showSubmenu]);

  const handleClick = () => {
    if (hasChildren) {
      setShowSubmenu(!showSubmenu);
    } else if (action.onClick && !action.disabled) {
      action.onClick(player);
      onClose();
    }
  };

  return (
    <div className="relative">
      <button
        ref={itemRef}
        onClick={handleClick}
        onMouseEnter={() => hasChildren && setShowSubmenu(true)}
        onMouseLeave={() => hasChildren && setShowSubmenu(false)}
        disabled={action.disabled}
        className={`w-full px-4 py-2 text-left text-sm transition-colors flex items-center justify-between gap-2 ${
          action.disabled
            ? 'text-slate-500 cursor-not-allowed'
            : 'text-slate-200 hover:bg-slate-700 cursor-pointer'
        }`}
        role="menuitem"
        tabIndex={action.disabled ? -1 : 0}
      >
        <div className="flex items-center gap-2">
          {action.icon && <span className="flex-shrink-0">{action.icon}</span>}
          <span>{action.label}</span>
        </div>
        {hasChildren && (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        )}
      </button>

      {hasChildren && showSubmenu && (
        <div
          className="fixed bg-slate-800 border border-slate-600 rounded-lg shadow-2xl py-1 min-w-[200px] z-[101]"
          style={{ left: `${submenuPosition.x}px`, top: `${submenuPosition.y}px` }}
          onMouseEnter={() => setShowSubmenu(true)}
          onMouseLeave={() => setShowSubmenu(false)}
        >
          {action.children!.map((child, index) => (
            <MenuItem
              key={index}
              action={child}
              player={player}
              onClose={onClose}
              level={level + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const ContextMenu: React.FC<ContextMenuProps> = ({
  isOpen,
  x,
  y,
  player,
  onClose,
  actions
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen, onClose]);

  // Close on ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Adjust position if menu would go off screen
  useEffect(() => {
    if (isOpen && menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      let adjustedX = x;
      let adjustedY = y;

      // Adjust horizontal position if off screen
      if (rect.right > viewportWidth) {
        adjustedX = viewportWidth - rect.width - 10;
      }

      // Adjust vertical position if off screen
      if (rect.bottom > viewportHeight) {
        adjustedY = viewportHeight - rect.height - 10;
      }

      menuRef.current.style.left = `${adjustedX}px`;
      menuRef.current.style.top = `${adjustedY}px`;
    }
  }, [isOpen, x, y]);

  if (!isOpen || !player) return null;

  const menuContent = (
    <div
      ref={menuRef}
      className="fixed bg-slate-800 border border-slate-600 rounded-lg shadow-2xl py-1 min-w-[160px] z-[100]"
      style={{ left: `${x}px`, top: `${y}px` }}
      role="menu"
      aria-orientation="vertical"
    >
      {actions.map((action, index) => (
        <MenuItem
          key={index}
          action={action}
          player={player}
          onClose={onClose}
        />
      ))}
    </div>
  );

  return createPortal(menuContent, document.body);
};
