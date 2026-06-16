import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchHelpTopics, buildTree } from '../../services/helpService';
import type { HelpTopic, HelpTopicTree } from '../../services/helpService';
import HelpSidebar from './HelpSidebar';
import TopicRenderer from './TopicRenderer';

interface Props {
  embedded?: boolean;
}

function flatMap(tree: HelpTopicTree[]): HelpTopic[] {
  return tree.flatMap(n => [n, ...flatMap(n.children)]);
}

function buildScreenshotNumbers(flat: HelpTopic[]): Map<string, number> {
  const map = new Map<string, number>();
  let n = 0;
  for (const topic of flat) {
    topic.steps.forEach((step, i) => {
      if (step.screenshot_caption && !step.image_url) {
        n++;
        map.set(`${topic.slug}-${i}`, n);
      }
    });
  }
  return map;
}

const HelpCenter = ({ embedded = false }: Props) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [topics, setTopics] = useState<HelpTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const selectedSlug = searchParams.get('topic');

  useEffect(() => {
    fetchHelpTopics()
      .then(setTopics)
      .catch(() => setError('Could not load help content.'))
      .finally(() => setLoading(false));
  }, []);

  const tree = useMemo(() => buildTree(topics), [topics]);
  const flat = useMemo(() => flatMap(tree), [tree]);
  const screenshotNumbers = useMemo(() => buildScreenshotNumbers(flat), [flat]);

  const selectedTopic = selectedSlug ? flat.find(t => t.slug === selectedSlug) ?? null : null;
  const defaultTopic = flat[0] ?? null;
  const activeTopic = selectedTopic ?? defaultTopic;

  const handleSelect = (slug: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('topic', slug);
      return next;
    }, { replace: true });
    setMobileSidebarOpen(false);
  };

  const containerClass = embedded
    ? 'flex h-full overflow-hidden'
    : 'flex h-full overflow-hidden';

  if (loading) {
    return (
      <div className={containerClass}>
        <div className="flex-1 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={containerClass}>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-red-500 dark:text-red-400 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass}>
      {/* Mobile sidebar backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Left sidebar */}
      <aside
        className={`
          w-64 shrink-0 flex flex-col border-r border-gray-200 dark:border-white/5 overflow-y-auto
          ${embedded ? 'hidden md:flex' : 'hidden md:flex'}
          fixed md:static inset-y-0 left-0 z-50 md:z-auto
          bg-gray-50 dark:bg-gray-900 md:bg-transparent dark:md:bg-transparent
          transform transition-transform duration-300
          ${mobileSidebarOpen ? 'flex translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="p-4 border-b border-gray-200 dark:border-white/5 shrink-0">
          <p className="text-xs text-gray-500 dark:text-gray-500 font-semibold uppercase tracking-wider">Contents</p>
        </div>
        <div className="flex-1 p-3 overflow-y-auto">
          <HelpSidebar tree={tree} selectedSlug={activeTopic?.slug ?? null} onSelect={handleSelect} />
        </div>
      </aside>

      {/* Content area */}
      <main className="flex-1 overflow-y-auto">
        {/* Mobile top bar */}
        <div className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-white/5 sticky top-0 bg-white dark:bg-gray-900 z-10">
          <button
            onClick={() => setMobileSidebarOpen(true)}
            className="p-1.5 rounded text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="text-sm text-gray-700 dark:text-gray-300 font-medium truncate">{activeTopic?.title ?? 'Help'}</span>
        </div>

        <div className="p-6 sm:p-8 max-w-4xl">
          {activeTopic ? (
            <TopicRenderer
              topic={activeTopic}
              subTopics={(activeTopic as HelpTopicTree).children ?? []}
              screenshotNumbers={screenshotNumbers}
              onNavigate={handleSelect}
            />
          ) : (
            <p className="text-gray-400 dark:text-gray-500">Select a topic from the sidebar to get started.</p>
          )}
        </div>
      </main>
    </div>
  );
};

export default HelpCenter;
