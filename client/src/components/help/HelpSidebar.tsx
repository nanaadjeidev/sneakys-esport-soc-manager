import { useState } from 'react';
import type { HelpTopicTree } from '../../services/helpService';

interface Props {
  tree: HelpTopicTree[];
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}

interface NodeProps {
  node: HelpTopicTree;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
  depth: number;
}

const Node = ({ node, selectedSlug, onSelect, depth }: NodeProps) => {
  const hasChildren = node.children.length > 0;
  const isSelected = selectedSlug === node.slug;
  const isAncestorOfSelected = hasChildren && node.children.some(c =>
    c.slug === selectedSlug || c.children.some(gc => gc.slug === selectedSlug),
  );
  const [open, setOpen] = useState(isAncestorOfSelected || isSelected || depth === 0);

  return (
    <li>
      <button
        onClick={() => {
          if (hasChildren) {
            if (isSelected) {
              setOpen(o => !o);
            } else {
              setOpen(true);
            }
          }
          onSelect(node.slug);
        }}
        className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors ${
          isSelected
            ? 'bg-indigo-100 text-indigo-700 font-medium dark:bg-indigo-600/30 dark:text-indigo-300'
            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-gray-200 dark:hover:bg-white/5'
        }`}
        style={{ paddingLeft: `${12 + depth * 16}px` }}
      >
        {hasChildren ? (
          <svg
            className={`w-3.5 h-3.5 shrink-0 transition-transform text-gray-400 dark:text-gray-500 ${open ? 'rotate-90' : ''}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        ) : (
          <span className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="flex-1 leading-snug">{node.title}</span>
      </button>

      {hasChildren && open && (
        <ul>
          {node.children.map(child => (
            <Node
              key={child.slug}
              node={child}
              selectedSlug={selectedSlug}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

const HelpSidebar = ({ tree, selectedSlug, onSelect }: Props) => (
  <nav className="space-y-1">
    <ul>
      {tree.map(node => (
        <Node key={node.slug} node={node} selectedSlug={selectedSlug} onSelect={onSelect} depth={0} />
      ))}
    </ul>
  </nav>
);

export default HelpSidebar;
