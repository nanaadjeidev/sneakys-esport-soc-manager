import { useState } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import PageBuilder from './page/PageBuilder';
import TeamVisibilityManager from './page/TeamVisibilityManager';
import ArticlesManager from './page/ArticlesManager';
import AchievementsManager from './page/AchievementsManager';
import CommitteeDisplaySettings from './page/CommitteeDisplaySettings';

interface Props {
  uniId: number;
}

type SubTab = 'builder' | 'teams' | 'articles' | 'achievements' | 'committee';

const SUB_TABS: { id: SubTab; label: string; icon: JSX.Element }[] = [
  {
    id: 'builder',
    label: 'Page Builder',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
      </svg>
    ),
  },
  {
    id: 'achievements',
    label: 'Achievements',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
      </svg>
    ),
  },
  {
    id: 'articles',
    label: 'Articles',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
      </svg>
    ),
  },
  {
    id: 'committee',
    label: 'Committee',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    id: 'teams',
    label: 'Team Visibility',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
      </svg>
    ),
  },
];

const UniversityPageManager = ({ uniId }: Props) => {
  const dialog = useDialog();
  const [activeTab, setActiveTab] = useState<SubTab>('builder');
  const [isBuilderDirty, setIsBuilderDirty] = useState(false);

  const handleTabChange = async (tab: SubTab) => {
    if (tab === activeTab) return;
    if (activeTab === 'builder' && isBuilderDirty) {
      const confirmed = await dialog.confirm({
        message: 'You have unsaved changes in the page editor. Leave without saving?',
        variant: 'warning',
      });
      if (!confirmed) return;
    }
    setActiveTab(tab);
  };

  return (
    <div>
      {/* Sub-tab navigation */}
      <div className="flex gap-1 flex-wrap mb-6 p-1 rounded-xl" style={{ backgroundColor: homeTheme.background.primary }}>
        {SUB_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => handleTabChange(tab.id)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200"
            style={activeTab === tab.id
              ? { backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }
              : { color: homeTheme.text.secondary }
            }
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Sub-tab content - kept mounted to preserve unsaved state */}
      <div style={{ display: activeTab === 'builder' ? undefined : 'none' }}>
        <PageBuilder uniId={uniId} onDirtyChange={setIsBuilderDirty} />
      </div>
      <div style={{ display: activeTab === 'achievements' ? undefined : 'none' }}>
        <AchievementsManager uniId={uniId} />
      </div>
      <div style={{ display: activeTab === 'articles' ? undefined : 'none' }}>
        <ArticlesManager uniId={uniId} />
      </div>
      <div style={{ display: activeTab === 'committee' ? undefined : 'none' }}>
        <CommitteeDisplaySettings uniId={uniId} />
      </div>
      <div style={{ display: activeTab === 'teams' ? undefined : 'none' }}>
        <TeamVisibilityManager uniId={uniId} />
      </div>
    </div>
  );
};

export default UniversityPageManager;
