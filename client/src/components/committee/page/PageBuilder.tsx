import React, { useState, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import homeTheme from '../../../config/homeTheme';
import type { PageSection, SectionType, PageConfig, SocialLinks } from '../../../types/universityProfile';
import ImageUpload from './ImageUpload';
import Modal from '../../admin/shared/Modal';
import FocalPointPicker from '../../shared/FocalPointPicker';
import {
  getPageConfig,
  getPageSections,
  updatePageConfig,
  updatePageSections,
  getPageAchievements,
} from '../../../services/committeePageService';
import { getTeamCategories } from '../../../services/committeeService';
import { getUniversityTeams } from '../../../services/publicService';

type Audience = 'external' | 'internal';
type ColSpan = 'full' | 'half' | 'sidebar';

interface Props { uniId: number; onDirtyChange?: (dirty: boolean) => void; }

interface SectionItem extends PageSection {
  tempId: string;
}

// SVG icons for section types
const SectionIcon = ({ type, className = 'w-4 h-4' }: { type: SectionType; className?: string }) => {
  switch (type) {
    case 'hero':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    case 'teams_grid':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      );
    case 'achievement_list':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
        </svg>
      );
    case 'events_feed':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    case 'rich_text':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h7" />
        </svg>
      );
    case 'custom_image':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      );
    case 'discord_widget':
    case 'discord_announcements':
      // Discord logo path
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z" />
        </svg>
      );
    case 'committee_grid':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      );
    case 'countdown':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'faq':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'alumni':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
        </svg>
      );
    case 'games_showcase':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
        </svg>
      );
    case 'gallery':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    case 'video_embed':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'twitch_live':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
        </svg>
      );
    case 'youtube_live':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'social_wall':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
        </svg>
      );
    case 'custom_html':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
        </svg>
      );
    case 'trophy_cabinet':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
        </svg>
      );
    case 'match_results':
      return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      );
  }
};

const SECTION_PALETTE: { type: SectionType; label: string; requiresDiscord?: boolean; requiresPremium?: boolean }[] = [
  { type: 'hero',                   label: 'Hero Banner'          },
  { type: 'teams_grid',             label: 'Teams Grid'           },
  { type: 'committee_grid',         label: 'Committee Members'    },
  { type: 'achievement_list',       label: 'Achievements'         },
  { type: 'trophy_cabinet',         label: 'Trophy Cabinet'       },
  { type: 'match_results',          label: 'Match Results'        },
  { type: 'events_feed',            label: 'Events Feed'          },
  { type: 'games_showcase',         label: 'Games Showcase'       },
  { type: 'rich_text',              label: 'Text Block'           },
  { type: 'faq',                    label: 'FAQ'                  },
  { type: 'alumni',                 label: 'Alumni / Hall of Fame'},
  { type: 'countdown',              label: 'Countdown'            },
  { type: 'gallery',                label: 'Gallery'              },
  { type: 'video_embed',            label: 'Video Embed'          },
  { type: 'twitch_live',            label: 'Twitch Live'          },
  { type: 'youtube_live',           label: 'YouTube Live'         },

  { type: 'custom_image',           label: 'Image'                },
  { type: 'discord_widget',         label: 'Discord Widget'       },
  { type: 'discord_announcements',  label: 'Discord Announcements', requiresDiscord: true },
  { type: 'custom_html',            label: 'Custom HTML',          requiresPremium: true },
];

const SECTION_LABELS: Record<SectionType, string> = {
  hero: 'Hero Banner',
  teams_grid: 'Teams Grid',
  committee_grid: 'Committee Members',
  achievement_list: 'Achievements',
  events_feed: 'Events Feed',
  rich_text: 'Text Block',
  custom_image: 'Image',
  discord_widget: 'Discord Widget',
  discord_announcements: 'Discord Announcements',
  countdown: 'Countdown',
  faq: 'FAQ',
  alumni: 'Alumni / Hall of Fame',
  games_showcase: 'Games Showcase',
  gallery: 'Gallery',
  video_embed: 'Video Embed',
  twitch_live: 'Twitch Live',
  youtube_live: 'YouTube Live',
  social_wall: 'Social Wall',
  custom_html: 'Custom HTML',
  trophy_cabinet: 'Trophy Cabinet',
  match_results: 'Match Results',
};

// ---- Colour picker pair ----
const ColorPicker = ({
  label,
  value,
  defaultValue,
  onChange,
}: {
  label: string;
  value: string;
  defaultValue: string;
  onChange: (v: string) => void;
}) => (
  <div>
    <label className="text-sm mb-1 block" style={{ color: homeTheme.text.secondary }}>{label}</label>
    <div className="flex gap-2">
      <input
        type="color"
        className="w-10 h-10 rounded border cursor-pointer p-0.5 shrink-0"
        style={{ borderColor: `${homeTheme.accents.primary}33` }}
        value={value || defaultValue}
        onChange={e => onChange(e.target.value)}
      />
      <input
        className="flex-1 px-3 py-2 rounded-lg border outline-none text-sm font-mono"
        style={{
          backgroundColor: homeTheme.background.primary,
          borderColor: `${homeTheme.accents.primary}33`,
          color: homeTheme.text.primary,
        }}
        value={value || defaultValue}
        onChange={e => onChange(e.target.value)}
        maxLength={7}
      />
    </div>
  </div>
);

// FocalPointPicker is imported from shared/FocalPointPicker

// ---- Category Selector (for teams_grid category display mode) ----
interface CategoryOption {
  category_id: number;
  name: string;
  game_id: number | null;
  scoped_game_name: string | null;
}

const CategorySelector = ({
  uniId,
  selectedCategoryId,
  onChange,
}: {
  uniId: number;
  selectedCategoryId: number | null;
  onChange: (id: number | null) => void;
}) => {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTeamCategories(uniId)
      .then(d => setCategories((d.categories || []) as unknown as CategoryOption[]))
      .finally(() => setLoading(false));
  }, [uniId]);

  if (loading) return <p className="text-xs py-1" style={{ color: homeTheme.text.muted }}>Loading categories…</p>;
  if (categories.length === 0) return (
    <p className="text-xs py-1" style={{ color: homeTheme.text.muted }}>
      No categories defined yet. Create them in the Categories tab under Team Management.
    </p>
  );

  return (
    <select
      value={selectedCategoryId ?? ''}
      onChange={e => onChange(e.target.value ? parseInt(e.target.value, 10) : null)}
      className="w-full px-3 py-2 rounded border outline-none text-sm"
      style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.primary, fontSize: 14 }}
    >
      <option value="">Select a category…</option>
      {categories.map(c => (
        <option key={c.category_id} value={c.category_id}>
          {c.name}{c.scoped_game_name ? ` (${c.scoped_game_name})` : ' (all games)'}
        </option>
      ))}
    </select>
  );
};

// ---- Achievement Selector (for trophy_cabinet config) ----
interface AchievementOption { achievement_id: number; competition: string; placement: string; game_name: string | null; season: string | null; }

const AchievementSelector = ({
  uniId,
  selectedIds,
  onChange,
}: {
  uniId: number;
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}) => {
  const [achievements, setAchievements] = useState<AchievementOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPageAchievements(uniId)
      .then(d => setAchievements(d.achievements as AchievementOption[]))
      .finally(() => setLoading(false));
  }, [uniId]);

  if (loading) return <p className="text-xs py-1" style={{ color: homeTheme.text.muted }}>Loading achievements…</p>;
  if (achievements.length === 0) return (
    <p className="text-xs py-1" style={{ color: homeTheme.text.muted }}>
      No achievements found. Add them in the Achievements manager.
    </p>
  );

  const toggle = (id: number) => {
    onChange(selectedIds.includes(id) ? selectedIds.filter(x => x !== id) : [...selectedIds, id]);
  };

  return (
    <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
      {achievements.map(a => {
        const checked = selectedIds.includes(a.achievement_id);
        const label = [a.placement, a.competition, a.game_name, a.season].filter(Boolean).join(' · ');
        return (
          <label
            key={a.achievement_id}
            className="flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer text-sm transition-colors"
            style={{ backgroundColor: checked ? `${homeTheme.accents.primary}18` : 'transparent' }}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggle(a.achievement_id)}
              className="shrink-0"
            />
            <span style={{ color: checked ? homeTheme.text.primary : homeTheme.text.muted }}>{label}</span>
          </label>
        );
      })}
    </div>
  );
};

// ---- Team Selector (for teams_grid config) ----
interface TeamOption { team_id: number; team_name: string; game_name: string; }

const TeamsSelector = ({
  uniId,
  selectedIds,
  onChange,
}: {
  uniId: number;
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}) => {
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(true);

  useEffect(() => {
    getUniversityTeams(String(uniId))
      .then(d => setTeams(((d?.teams || []) as unknown[]) as TeamOption[]))
      .finally(() => setLoadingTeams(false));
  }, [uniId]);

  if (loadingTeams) return <p className="text-xs py-2" style={{ color: homeTheme.text.muted }}>Loading teams…</p>;
  if (teams.length === 0) return <p className="text-xs py-2" style={{ color: homeTheme.text.muted }}>No teams found for this university.</p>;

  const grouped = teams.reduce<Record<string, TeamOption[]>>((acc, t) => {
    if (!acc[t.game_name]) acc[t.game_name] = [];
    acc[t.game_name].push(t);
    return acc;
  }, {});

  const toggle = (id: number) => {
    onChange(selectedIds.includes(id)
      ? selectedIds.filter(x => x !== id)
      : [...selectedIds, id]);
  };

  const allSelected = selectedIds.length === 0;

  return (
    <div className="space-y-2">
      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
        {allSelected ? 'Showing all teams. Tick specific teams to show a curated list.' : `${selectedIds.length} team(s) selected.`}
      </p>
      {allSelected ? null : (
        <button
          type="button"
          className="text-xs underline"
          style={{ color: homeTheme.text.muted }}
          onClick={() => onChange([])}
        >
          Clear (show all teams)
        </button>
      )}
      <div className="max-h-48 overflow-y-auto space-y-3 pr-1">
        {Object.entries(grouped).map(([game, gameTeams]) => (
          <div key={game}>
            <p className="text-xs font-semibold mb-1" style={{ color: homeTheme.text.secondary }}>{game}</p>
            {gameTeams.map(t => (
              <label key={t.team_id} className="flex items-center gap-2 py-0.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allSelected || selectedIds.includes(t.team_id)}
                  onChange={() => toggle(t.team_id)}
                  className="rounded"
                  style={{ accentColor: homeTheme.accents.primary }}
                />
                <span className="text-xs" style={{ color: homeTheme.text.primary }}>{t.team_name}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

// ---- Sortable Tile ----
const SortableTile = ({
  section,
  uniId,
  onToggleVisible,
  onDelete,
  onConfigChange,
  onColSpanChange,
  expanded,
  onToggleExpand,
}: {
  section: SectionItem;
  uniId: number;
  onToggleVisible: () => void;
  onDelete: () => void;
  onConfigChange: (key: string, value: unknown) => void;
  onColSpanChange: (span: ColSpan) => void;
  expanded: boolean;
  onToggleExpand: () => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.tempId });

  const colSpan: ColSpan = (section.config?.col_span as ColSpan) || 'full';
  const focalX = (section.config?.focal_x as number) ?? 50;
  const focalY = (section.config?.focal_y as number) ?? 50;
  const bgImage = (section.config?.bg_image as string) || '';

  const isHero = section.section_type === 'hero';
  // Hero banner is always full-width
  const effectiveColSpan: ColSpan = isHero ? 'full' : colSpan;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    gridColumn: effectiveColSpan === 'full' ? 'span 2' : 'span 1',
  };

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}22`,
    color: homeTheme.text.primary,
  };

  const renderConfig = () => {
    switch (section.section_type) {
      case 'hero':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Override title (blank = use page config)" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Override subtitle" value={(section.config?.subtitle as string) || ''}
              onChange={e => onConfigChange('subtitle', e.target.value)} />
            <div>
              <label className="text-xs mb-1 block" style={{ color: homeTheme.text.muted }}>Background Image</label>
              <ImageUpload uniId={uniId} placeholder="Background image URL"
                value={bgImage}
                onChange={v => onConfigChange('bg_image', v)} />
            </div>
            {bgImage && (
              <FocalPointPicker
                imageUrl={bgImage}
                focalX={focalX}
                focalY={focalY}
                desktopAspect={[4, 1]}
                mobileAspect={[1.1, 1]}
                onChange={(x, y) => { onConfigChange('focal_x', x); onConfigChange('focal_y', y); }}
              />
            )}
          </div>
        );
      case 'rich_text':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section heading (optional)" value={(section.config?.heading as string) || ''}
              onChange={e => onConfigChange('heading', e.target.value)} />
            <textarea className="w-full px-3 py-2 rounded border outline-none text-sm resize-none" style={inputStyle}
              rows={5} placeholder="Markdown content..."
              value={(section.config?.content as string) || ''}
              onChange={e => onConfigChange('content', e.target.value)} />
          </div>
        );
      case 'teams_grid': {
        const displayMode = (section.config?.display_mode as string) || 'all';
        const selectedIds = (section.config?.selected_team_ids as number[]) || [];
        const selectedCatId = (section.config?.category_id as number) || null;
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input
              className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder='Section title (e.g. "Our Teams")'
              value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)}
            />
            <div>
              <label className="text-xs mb-1.5 block font-semibold" style={{ color: homeTheme.text.secondary }}>
                Display mode
              </label>
              <div className="flex gap-2 flex-wrap">
                {([['all', 'All teams'], ['category', 'By category'], ['custom', 'Custom selection']] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onConfigChange('display_mode', val)}
                    className="px-3 py-1.5 rounded text-xs font-medium border transition-colors"
                    style={displayMode === val ? {
                      background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                      color: '#fff',
                      borderColor: 'transparent',
                    } : {
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.muted,
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {displayMode === 'category' && (
              <div>
                <label className="text-xs mb-1.5 block font-semibold" style={{ color: homeTheme.text.secondary }}>
                  Category
                </label>
                <CategorySelector
                  uniId={uniId}
                  selectedCategoryId={selectedCatId}
                  onChange={id => onConfigChange('category_id', id)}
                />
              </div>
            )}
            {displayMode === 'custom' && (
              <div>
                <label className="text-xs mb-2 block font-semibold" style={{ color: homeTheme.text.secondary }}>
                  Teams to show (select and order)
                </label>
                <TeamsSelector
                  uniId={uniId}
                  selectedIds={selectedIds}
                  onChange={ids => onConfigChange('selected_team_ids', ids)}
                />
              </div>
            )}
          </div>
        );
      }
      case 'custom_image':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <ImageUpload uniId={uniId} placeholder="Image URL *"
              value={(section.config?.image_url as string) || ''}
              onChange={v => onConfigChange('image_url', v)} />
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Caption (optional)" value={(section.config?.caption as string) || ''}
              onChange={e => onConfigChange('caption', e.target.value)} />
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Link URL (optional)" value={(section.config?.link_url as string) || ''}
              onChange={e => onConfigChange('link_url', e.target.value)} />
          </div>
        );
      case 'discord_widget': {
        const widgetUrl = (section.config?.widget_url as string) || '';

        // Accept either a raw URL or a full <iframe> embed - extract src either way
        const handleWidgetInput = (raw: string) => {
          const trimmed = raw.trim();
          if (trimmed.startsWith('<')) {
            const match = trimmed.match(/src=["']([^"']+)["']/);
            onConfigChange('widget_url', match ? match[1] : trimmed);
          } else {
            onConfigChange('widget_url', trimmed);
          }
        };

        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              In Discord (desktop or browser): <strong>Server Settings → Engagement → Server Widget</strong>,
              enable it, then copy the <strong>HTML embed code</strong> or just the widget URL and paste it below.
            </p>
            <textarea
              className="w-full px-3 py-2 rounded border outline-none text-sm resize-none font-mono" style={inputStyle}
              rows={3}
              placeholder={'Paste the <iframe> embed code or just the URL\ne.g. https://discord.com/widget?id=510117715608993811&theme=dark'}
              value={widgetUrl}
              onChange={e => handleWidgetInput(e.target.value)}
            />
            {widgetUrl && (
              <iframe
                src={widgetUrl}
                width="350"
                height="300"
                allowTransparency={true}
                frameBorder={0}
                sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"
                title="Discord Widget Preview"
                className="block rounded"
                style={{ border: `1px solid ${homeTheme.accents.primary}22`, width: '350px', maxWidth: '100%' }}
              />
            )}
          </div>
        );
      }
      case 'discord_announcements':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Displays recent messages from your configured announcement channels.
              Set up announcement channels in <strong>Discord Settings → Announcement Channels</strong>.
            </p>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>
                Section Title
              </label>
              <input
                className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                placeholder="Discord News"
                value={(section.config?.title as string) || ''}
                onChange={e => onConfigChange('title', e.target.value)}
              />
            </div>
          </div>
        );
      case 'countdown':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title (e.g. &quot;Tryouts Open In&quot;)"
              value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <div>
              <label className="text-xs mb-1 block" style={{ color: homeTheme.text.muted }}>Target date & time</label>
              <input type="datetime-local" className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                value={(section.config?.target_date as string)?.slice(0, 16) || ''}
                onChange={e => onConfigChange('target_date', e.target.value)} />
            </div>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Message shown after countdown expires"
              value={(section.config?.expired_message as string) || ''}
              onChange={e => onConfigChange('expired_message', e.target.value)} />
          </div>
        );
      case 'faq': {
        const items = (section.config?.items as { question: string; answer: string }[]) || [];
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>FAQ items (one Q&amp;A per entry)</p>
            {items.map((item, i) => (
              <div key={i} className="space-y-2 p-3 rounded border" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                  placeholder="Question" value={item.question}
                  onChange={e => { const u = [...items]; u[i] = { ...u[i], question: e.target.value }; onConfigChange('items', u); }} />
                <textarea className="w-full px-3 py-2 rounded border outline-none text-sm resize-none" style={inputStyle}
                  rows={2} placeholder="Answer" value={item.answer}
                  onChange={e => { const u = [...items]; u[i] = { ...u[i], answer: e.target.value }; onConfigChange('items', u); }} />
                <button type="button" className="text-xs px-2 py-1 rounded" style={{ color: '#f87171', border: '1px solid #f8717133' }}
                  onClick={() => onConfigChange('items', items.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="w-full py-2 rounded border text-xs" style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }}
              onClick={() => onConfigChange('items', [...items, { question: '', answer: '' }])}>
              + Add FAQ item
            </button>
          </div>
        );
      }
      case 'alumni': {
        const entries = (section.config?.entries as { name: string; role?: string; years?: string; achievement?: string; link_url?: string }[]) || [];
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            {entries.map((entry, i) => (
              <div key={i} className="space-y-2 p-3 rounded border" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                  placeholder="Name *" value={entry.name}
                  onChange={e => { const u = [...entries]; u[i] = { ...u[i], name: e.target.value }; onConfigChange('entries', u); }} />
                <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                  placeholder="Role (e.g. Former President)" value={entry.role || ''}
                  onChange={e => { const u = [...entries]; u[i] = { ...u[i], role: e.target.value }; onConfigChange('entries', u); }} />
                <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                  placeholder="Years (e.g. 2020–2022)" value={entry.years || ''}
                  onChange={e => { const u = [...entries]; u[i] = { ...u[i], years: e.target.value }; onConfigChange('entries', u); }} />
                <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                  placeholder="Achievement or note" value={entry.achievement || ''}
                  onChange={e => { const u = [...entries]; u[i] = { ...u[i], achievement: e.target.value }; onConfigChange('entries', u); }} />
                <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                  placeholder="Link URL (optional)" value={entry.link_url || ''}
                  onChange={e => { const u = [...entries]; u[i] = { ...u[i], link_url: e.target.value }; onConfigChange('entries', u); }} />
                <button type="button" className="text-xs px-2 py-1 rounded" style={{ color: '#f87171', border: '1px solid #f8717133' }}
                  onClick={() => onConfigChange('entries', entries.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="w-full py-2 rounded border text-xs" style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }}
              onClick={() => onConfigChange('entries', [...entries, { name: '' }])}>
              + Add alumni member
            </button>
          </div>
        );
      }
      case 'games_showcase':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Automatically shows all games your active teams compete in. No manual setup needed.
            </p>
          </div>
        );
      case 'gallery': {
        const galleryImages = (section.config?.images as { url: string; caption?: string }[]) || [];
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title (optional)" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            {galleryImages.map((img, i) => (
              <div key={i} className="space-y-1.5 p-3 rounded border" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <ImageUpload uniId={uniId} placeholder="Image URL *"
                  value={img.url}
                  onChange={v => { const u = [...galleryImages]; u[i] = { ...u[i], url: v }; onConfigChange('images', u); }} />
                <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                  placeholder="Caption (optional)" value={img.caption || ''}
                  onChange={e => { const u = [...galleryImages]; u[i] = { ...u[i], caption: e.target.value }; onConfigChange('images', u); }} />
                <button type="button" className="text-xs px-2 py-1 rounded" style={{ color: '#f87171', border: '1px solid #f8717133' }}
                  onClick={() => onConfigChange('images', galleryImages.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="w-full py-2 rounded border text-xs" style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }}
              onClick={() => onConfigChange('images', [...galleryImages, { url: '' }])}>
              + Add image
            </button>
          </div>
        );
      }
      case 'video_embed':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title (optional)" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <input className="w-full px-3 py-2 rounded border outline-none text-sm font-mono" style={inputStyle}
              placeholder="YouTube or Twitch video URL"
              value={(section.config?.video_url as string) || ''}
              onChange={e => onConfigChange('video_url', e.target.value)} />
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Supports: YouTube (youtube.com/watch?v=..., youtu.be/...) and Twitch VODs / channels.
            </p>
          </div>
        );
      case 'twitch_live':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm font-mono" style={inputStyle}
              placeholder="Twitch channel name or URL"
              value={(section.config?.channel as string) || ''}
              onChange={e => onConfigChange('channel', e.target.value)} />
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Shows a live card when the channel is streaming. Hidden automatically when offline.
            </p>
          </div>
        );
      case 'youtube_live':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm font-mono" style={inputStyle}
              placeholder="YouTube channel URL or @handle"
              value={(section.config?.channel as string) || ''}
              onChange={e => onConfigChange('channel', e.target.value)} />
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Shows a live card when the channel has an active live stream. Hidden automatically when offline.
              Requires YOUTUBE_API_KEY to be configured on the server.
            </p>
          </div>
        );
      case 'social_wall': {
        const socialUrls = (section.config?.urls as string[]) || [];
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title (optional)" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Paste Twitter/X or TikTok post URLs (up to 6). Posts are fetched server-side via oEmbed.
            </p>
            {socialUrls.map((url, i) => (
              <div key={i} className="flex gap-2">
                <input className="flex-1 px-3 py-2 rounded border outline-none text-sm font-mono" style={inputStyle}
                  placeholder="https://twitter.com/..." value={url}
                  onChange={e => { const u = [...socialUrls]; u[i] = e.target.value; onConfigChange('urls', u); }} />
                <button type="button" className="px-2 py-1 rounded text-xs shrink-0" style={{ color: '#f87171', border: '1px solid #f8717133' }}
                  onClick={() => onConfigChange('urls', socialUrls.filter((_, j) => j !== i))}>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
            {socialUrls.length < 6 && (
              <button type="button" className="w-full py-2 rounded border text-xs" style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }}
                onClick={() => onConfigChange('urls', [...socialUrls, ''])}>
                + Add post URL
              </button>
            )}
          </div>
        );
      }
      case 'custom_html':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <div className="flex items-center gap-2 text-xs px-3 py-2 rounded" style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary }}>
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Premium only - hidden for non-premium pages.
            </div>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title (optional)" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <textarea className="w-full px-3 py-2 rounded border outline-none text-sm resize-none font-mono" style={inputStyle}
              rows={8} placeholder="<div>Your custom HTML here...</div>"
              value={(section.config?.html as string) || ''}
              onChange={e => onConfigChange('html', e.target.value)} />
            <div>
              <label className="text-xs mb-1 block" style={{ color: homeTheme.text.muted }}>Frame height (px, 100–1200)</label>
              <input type="number" min={100} max={1200} className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                value={(section.config?.height as number) || 300}
                onChange={e => onConfigChange('height', parseInt(e.target.value, 10) || 300)} />
            </div>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Rendered inside a sandboxed iframe. Cannot access cookies, sessions, or the parent page.
            </p>
          </div>
        );
      case 'trophy_cabinet': {
        const selectedAchievements = (section.config?.selected_achievements as number[]) || [];
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <div>
              <label className="text-xs mb-1 block" style={{ color: homeTheme.text.muted }}>Max achievements to show (1–50)</label>
              <input type="number" min={1} max={50} className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                value={(section.config?.limit as number) || 12}
                onChange={e => onConfigChange('limit', parseInt(e.target.value, 10) || 12)} />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs" style={{ color: homeTheme.text.muted }}>
                  Select achievements to display
                </label>
                {selectedAchievements.length > 0 && (
                  <button
                    type="button"
                    className="text-xs underline"
                    style={{ color: homeTheme.text.muted }}
                    onClick={() => onConfigChange('selected_achievements', [])}
                  >
                    Clear selection
                  </button>
                )}
              </div>
              <AchievementSelector
                uniId={uniId}
                selectedIds={selectedAchievements}
                onChange={ids => onConfigChange('selected_achievements', ids)}
              />
              {selectedAchievements.length === 0 && (
                <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                  No achievements selected - all visible achievements will be shown.
                </p>
              )}
            </div>
          </div>
        );
      }
      case 'match_results':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder="Section title" value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)} />
            <div>
              <label className="text-xs mb-1 block" style={{ color: homeTheme.text.muted }}>Max results to show (1–50)</label>
              <input type="number" min={1} max={50} className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
                value={(section.config?.limit as number) || 10}
                onChange={e => onConfigChange('limit', parseInt(e.target.value, 10) || 10)} />
            </div>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Shows confirmed scrim and exhibition results for all your active teams.
            </p>
          </div>
        );
      case 'committee_grid':
        return (
          <div className="space-y-3 p-4 rounded-lg mt-3" style={{ backgroundColor: homeTheme.background.primary }}>
            <input
              className="w-full px-3 py-2 rounded border outline-none text-sm" style={inputStyle}
              placeholder='Section title (e.g. "Meet the Committee")'
              value={(section.config?.title as string) || ''}
              onChange={e => onConfigChange('title', e.target.value)}
            />
            <div>
              <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>Display layout</p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { value: 'grid',           label: 'Grid',           desc: 'Cards by role' },
                  { value: 'list',           label: 'List',           desc: 'Rows, side by side' },
                  { value: 'cards_with_role', label: 'Role cards',    desc: 'Role in each card' },
                ] as const).map(opt => {
                  const active = ((section.config?.layout as string) || 'grid') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onConfigChange('layout', opt.value)}
                      className="flex flex-col items-center gap-1 p-2 rounded-lg border-2 text-center transition-all"
                      style={{
                        borderColor: active ? homeTheme.accents.primary : `${homeTheme.accents.primary}22`,
                        backgroundColor: active ? `${homeTheme.accents.primary}18` : 'transparent',
                      }}
                    >
                      <span className="text-xs font-semibold" style={{ color: active ? homeTheme.accents.primary : homeTheme.text.secondary }}>{opt.label}</span>
                      <span className="text-xs leading-tight" style={{ color: homeTheme.text.muted }}>{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={section.config?.show_names !== false}
                onChange={e => onConfigChange('show_names', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm" style={{ color: homeTheme.text.secondary }}>
                Show member names and profile links
              </span>
            </label>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              When unchecked, members are shown as anonymous committee figures (useful for privacy).
            </p>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={section.config?.centered !== false}
                onChange={e => onConfigChange('centered', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm" style={{ color: homeTheme.text.secondary }}>
                Centre-align section content
              </span>
            </label>
          </div>
        );
      default:
        return (
          <div className="p-4 rounded-lg mt-3 text-sm" style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.muted }}>
            This section has no additional configuration.
          </div>
        );
    }
  };

  const btnBase = 'flex items-center gap-1 text-xs px-2 py-1 rounded transition-colors';

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        backgroundColor: homeTheme.background.secondary,
        borderColor: effectiveColSpan === 'sidebar' ? `${homeTheme.accents.primary}55` : `${homeTheme.accents.primary}22`,
        borderStyle: effectiveColSpan === 'sidebar' ? 'dashed' : 'solid',
      }}
      className="rounded-xl border"
    >
      <div className="flex items-center gap-2 p-3 flex-wrap">
        {/* Drag handle */}
        <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing shrink-0" style={{ color: homeTheme.text.muted }}>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
          </svg>
        </div>

        {/* Section icon + label */}
        <span className="flex items-center gap-1.5 font-semibold text-xs flex-1 min-w-0 truncate" style={{ color: homeTheme.text.primary }}>
          <SectionIcon type={section.section_type} className="w-3.5 h-3.5 shrink-0" />
          {SECTION_LABELS[section.section_type]}
        </span>

        {/* Width toggle - hidden for hero (always full) */}
        {!isHero && (
          <div className="flex gap-1">
            <button
              onClick={() => onColSpanChange('full')}
              title="Full width"
              className={btnBase}
              style={effectiveColSpan === 'full'
                ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}>
              {/* Full-width icon: two horizontal bars */}
              <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor">
                <rect x="1" y="5" width="14" height="2.5" rx="1" />
                <rect x="1" y="9" width="14" height="2.5" rx="1" />
              </svg>
              Full
            </button>
            <button
              onClick={() => onColSpanChange('half')}
              title="Half width"
              className={btnBase}
              style={effectiveColSpan === 'half'
                ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}>
              {/* Half-width icon: one shorter bar */}
              <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor">
                <rect x="1" y="5" width="7" height="2.5" rx="1" />
                <rect x="9" y="5" width="6" height="2.5" rx="1" opacity="0.35" />
                <rect x="1" y="9" width="14" height="2.5" rx="1" />
              </svg>
              Half
            </button>
            <button
              onClick={() => onColSpanChange('sidebar')}
              title="Place in sidebar column"
              className={btnBase}
              style={effectiveColSpan === 'sidebar'
                ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}>
              {/* Sidebar icon: tall narrow panel on the right */}
              <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor">
                <rect x="1" y="1" width="9" height="14" rx="1" opacity="0.35" />
                <rect x="11" y="1" width="4" height="14" rx="1" />
              </svg>
              Sidebar
            </button>
          </div>
        )}

        {/* Sidebar side toggle - only shown when col_span is sidebar */}
        {effectiveColSpan === 'sidebar' && (
          <div className="flex gap-1">
            <button
              onClick={() => onConfigChange('sidebar_side', 'left')}
              title="Left sidebar"
              className={btnBase}
              style={(section.config?.sidebar_side as string) === 'left'
                ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}>
              <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor">
                <rect x="1" y="1" width="4" height="14" rx="1" />
                <rect x="6" y="1" width="9" height="14" rx="1" opacity="0.35" />
              </svg>
              Left
            </button>
            <button
              onClick={() => onConfigChange('sidebar_side', 'right')}
              title="Right sidebar"
              className={btnBase}
              style={(section.config?.sidebar_side as string) !== 'left'
                ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}>
              <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor">
                <rect x="1" y="1" width="9" height="14" rx="1" opacity="0.35" />
                <rect x="11" y="1" width="4" height="14" rx="1" />
              </svg>
              Right
            </button>
          </div>
        )}

        {/* Visible toggle */}
        <button onClick={onToggleVisible} className={btnBase}
          title={section.is_visible ? 'Visible (click to hide)' : 'Hidden (click to show)'}
          style={section.is_visible
            ? { color: homeTheme.accents.primary, backgroundColor: `${homeTheme.accents.primary}11` }
            : { color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}>
          {section.is_visible ? (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
          ) : (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
            </svg>
          )}
          {section.is_visible ? 'Visible' : 'Hidden'}
        </button>

        {/* Config toggle - hidden for sections with no configurable options */}
        {!(['achievement_list', 'events_feed'] as SectionType[]).includes(section.section_type) && (
          <button onClick={onToggleExpand} className={btnBase}
            style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            {expanded ? 'Close' : 'Config'}
          </button>
        )}

        {/* Delete */}
        <button onClick={onDelete} className={btnBase} title="Remove section"
          style={{ backgroundColor: '#ef444411', color: '#ef4444' }}>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      {expanded && renderConfig()}
    </div>
  );
};

// ---- Main PageBuilder ----
const PageBuilder = ({ uniId, onDirtyChange }: Props) => {
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [config, setConfig] = useState<Partial<PageConfig>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSections, setSavedSections] = useState(false);
  const [savedConfig, setSavedConfig] = useState(false);
  const [savedAll, setSavedAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [audience, setAudience] = useState<Audience>('external');
  const [uniIsPremium, setUniIsPremium] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const initialLoadDone = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    Promise.all([
      getPageSections(uniId),
      getPageConfig(uniId),
    ]).then(([sec, cfg]) => {
      const s = (sec.sections || []).map(s => ({ ...s, tempId: String(s.section_id) }));
      setSections(s as SectionItem[]);
      setConfig((cfg as any).config || {});
      setUniIsPremium((cfg as any).is_premium || false);
    }).finally(() => {
      setLoading(false);
      initialLoadDone.current = true;
    });
  }, [uniId]);

  // Mark dirty whenever sections or config change after initial load
  useEffect(() => {
    if (!initialLoadDone.current) return;
    setIsDirty(true);
    onDirtyChange?.(true);
  }, [sections, config]); // eslint-disable-line react-hooks/exhaustive-deps

  // Browser close / refresh guard
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // React Router navigation guard
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    isDirty && currentLocation.pathname !== nextLocation.pathname
  );

  const handleDragStart = () => {
    setExpandedId(null);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (over && active.id !== over.id) {
      setSections(items => {
        const filtered = items.filter(s => (s.config?.audience || 'external') === audience);
        const oldIdx = filtered.findIndex(i => i.tempId === active.id);
        const newIdx = filtered.findIndex(i => i.tempId === over.id);
        if (oldIdx < 0 || newIdx < 0) return items;
        const reordered = arrayMove(filtered, oldIdx, newIdx);
        // Replace filtered items back into their original slots, preserving interleaved order
        let fi = 0;
        return items.map(s =>
          (s.config?.audience || 'external') === audience ? reordered[fi++] : s
        );
      });
    }
  };

  const addSection = (type: SectionType) => {
    const newSection: SectionItem = {
      section_id: 0,
      uni_id: uniId,
      section_type: type,
      position: sections.length,
      is_visible: true,
      config: { audience, col_span: 'full' },
      tempId: crypto.randomUUID(),
    };
    setSections(prev => [...prev, newSection]);
  };

  const deleteSection = (tempId: string) => {
    setSections(prev => prev.filter(s => s.tempId !== tempId));
    if (expandedId === tempId) setExpandedId(null);
  };

  const toggleVisible = (tempId: string) => {
    setSections(prev => prev.map(s => s.tempId === tempId ? { ...s, is_visible: !s.is_visible } : s));
  };

  const updateSectionConfig = (tempId: string, key: string, value: unknown) => {
    setSections(prev => prev.map(s => s.tempId === tempId ? { ...s, config: { ...s.config, [key]: value } } : s));
  };

  const updateColSpan = (tempId: string, span: ColSpan) => {
    updateSectionConfig(tempId, 'col_span', span);
  };

  const handleSaveSections = async () => {
    setSaving(true);
    // Re-assign positions: sort by audience, maintain relative order
    const positioned = sections.map((s, i) => ({
      section_type: s.section_type,
      position: i,
      is_visible: s.is_visible,
      config: s.config,
    }));
    try {
      const data = await updatePageSections(uniId, positioned);
      // Sync section_ids from server so state stays in sync with DB
      if ((data as any).sections) {
        setSections(prev => {
          const saved: PageSection[] = (data as any).sections;
          return prev.map((s, i) => saved[i] ? { ...s, section_id: saved[i].section_id } : s);
        });
      }
      markClean();
      setSavedSections(true);
      setTimeout(() => setSavedSections(false), 2000);
    } catch (err) {
      setErrorMsg(`Failed to save layout: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    // Normalize social link usernames to full URLs before saving
    const SOCIAL_PREFIXES: Partial<Record<keyof SocialLinks, string>> = {
      twitter:   'https://twitter.com/',
      instagram: 'https://instagram.com/',
      twitch:    'https://twitch.tv/',
      youtube:   'https://youtube.com/',
    };
    const normalizedSocials = { ...((config.social_links || {}) as SocialLinks) };
    for (const [k, prefix] of Object.entries(SOCIAL_PREFIXES)) {
      const val = normalizedSocials[k as keyof SocialLinks];
      if (val && !val.startsWith('http')) {
        normalizedSocials[k as keyof SocialLinks] = `${prefix}${val}`;
      }
    }
    const configToSave = { ...config, social_links: normalizedSocials };
    // Update local state too so input shows the full URL
    setConfig(c => ({ ...c, social_links: normalizedSocials }));
    try {
      await updatePageConfig(uniId, configToSave as any);
      markClean();
      setSavedConfig(true);
      setTimeout(() => setSavedConfig(false), 2000);
    } catch (err) {
      setErrorMsg(`Failed to save settings: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  // Combined save: page config + all sections in parallel.
  // This is the primary save action - users shouldn't need to remember which
  // button saves which part.
  const handleSaveAll = async () => {
    setSaving(true);
    const SOCIAL_PREFIXES: Partial<Record<keyof SocialLinks, string>> = {
      twitter:   'https://twitter.com/',
      instagram: 'https://instagram.com/',
      twitch:    'https://twitch.tv/',
      youtube:   'https://youtube.com/',
    };
    const normalizedSocials = { ...((config.social_links || {}) as SocialLinks) };
    for (const [k, prefix] of Object.entries(SOCIAL_PREFIXES)) {
      const val = normalizedSocials[k as keyof SocialLinks];
      if (val && !val.startsWith('http')) {
        normalizedSocials[k as keyof SocialLinks] = `${prefix}${val}`;
      }
    }
    const configToSave = { ...config, social_links: normalizedSocials };
    setConfig(c => ({ ...c, social_links: normalizedSocials }));

    const positioned = sections.map((s, i) => ({
      section_type: s.section_type,
      position: i,
      is_visible: s.is_visible,
      config: s.config,
    }));

    try {
      const [, secData] = await Promise.all([
        updatePageConfig(uniId, configToSave as any),
        updatePageSections(uniId, positioned),
      ]);
      if ((secData as any).sections) {
        setSections(prev => {
          const saved: PageSection[] = (secData as any).sections;
          return prev.map((s, i) => saved[i] ? { ...s, section_id: saved[i].section_id } : s);
        });
      }
      markClean();
      setSavedAll(true);
      setTimeout(() => setSavedAll(false), 2000);
    } catch (err) {
      setErrorMsg(`Failed to save: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = () => {
    // Write unsaved state to sessionStorage so the preview page can read it
    const previewData = {
      config,
      sections: sections
        .filter(s => s.is_visible && (s.config?.audience || 'external') === 'external')
        .map((s, i) => ({ ...s, position: i })),
    };
    localStorage.setItem(`uni_preview_${uniId}`, JSON.stringify(previewData));
    window.open(`/university-preview/${uniId}`, '_blank');
  };

  const markClean = () => { setIsDirty(false); onDirtyChange?.(false); };

  if (loading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  const socialLinks = (config.social_links || {}) as SocialLinks;
  const filteredSections = sections.filter(s => (s.config?.audience || 'external') === audience);

  return (
    <>
    {/* React Router navigation blocker confirm */}
    {blocker.state === 'blocked' && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="rounded-xl p-6 max-w-sm w-full shadow-2xl" style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}33` }}>
          <div className="flex items-start gap-3 mb-4">
            <svg className="w-6 h-6 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#f59e0b' }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <div>
              <h3 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Unsaved changes</h3>
              <p className="text-sm" style={{ color: homeTheme.text.secondary }}>You have unsaved changes to the page editor. If you leave now they will be lost.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => blocker.reset()}
              className="flex-1 py-2 rounded-lg text-sm font-medium border"
              style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.text.primary }}
            >
              Stay and save
            </button>
            <button
              onClick={() => blocker.proceed()}
              className="flex-1 py-2 rounded-lg text-sm font-medium"
              style={{ backgroundColor: '#dc2626', color: '#fff' }}
            >
              Leave anyway
            </button>
          </div>
        </div>
      </div>
    )}
    <Modal isOpen={!!errorMsg} onClose={() => setErrorMsg(null)} title="Save Error" maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        <svg className="w-6 h-6 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#f87171' }}>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-sm" style={{ color: homeTheme.text.secondary }}>{errorMsg}</p>
      </div>
      <div className="mt-5 flex justify-end">
        <button
          onClick={() => setErrorMsg(null)}
          className="px-4 py-2 rounded-lg text-sm font-semibold"
          style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
        >
          Dismiss
        </button>
      </div>
    </Modal>
    <div className="space-y-8">
      {/* Page Config */}
      <div className="rounded-xl p-5 border" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
        <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>Page Settings</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm mb-1 block" style={{ color: homeTheme.text.secondary }}>Hero Title</label>
            <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
              value={config.hero_title || ''} onChange={e => setConfig(c => ({ ...c, hero_title: e.target.value }))} />
          </div>

          <ColorPicker
            label="Accent Color"
            value={config.accent_color || ''}
            defaultValue="#6366f1"
            onChange={v => setConfig(c => ({ ...c, accent_color: v }))}
          />

          {/* Title style - premium only */}
          {uniIsPremium ? (
            <div className="sm:col-span-2">
              <label className="text-sm mb-2 flex items-center gap-2" style={{ color: homeTheme.text.secondary }}>
                Hero Title Style
                <span className="text-xs px-1.5 py-0.5 rounded font-semibold"
                  style={{ backgroundColor: '#f59e0b22', color: '#fbbf24' }}>
                  Premium
                </span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  { value: 'default',  label: 'Default',  preview: { color: '#ffffff' } },
                  { value: 'gradient', label: 'Gradient', preview: { background: `linear-gradient(135deg, #ffffff 20%, ${config.accent_color || '#6366f1'})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' } },
                  { value: 'glow',     label: 'Glow',     preview: { color: '#ffffff', textShadow: `0 0 12px ${config.accent_color || '#6366f1'}cc` } },
                  { value: 'metallic', label: 'Metallic', preview: { background: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 25%, #f8fafc 50%, #94a3b8 75%, #e2e8f0 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' } },
                ] as const).map(style => {
                  const isActive = (config.title_style || 'default') === style.value;
                  return (
                    <button
                      key={style.value}
                      type="button"
                      onClick={() => setConfig(c => ({ ...c, title_style: style.value }))}
                      className="flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all"
                      style={{
                        borderColor: isActive ? (config.accent_color || '#6366f1') : `${homeTheme.accents.primary}22`,
                        backgroundColor: isActive ? `${config.accent_color || '#6366f1'}15` : homeTheme.background.primary,
                      }}
                    >
                      <span className="text-lg font-extrabold leading-none" style={style.preview as React.CSSProperties}>Aa</span>
                      <span className="text-xs" style={{ color: isActive ? (config.accent_color || '#6366f1') : homeTheme.text.muted }}>{style.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="sm:col-span-2">
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl border"
                style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.primary }}>
                <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20" style={{ color: '#f59e0b' }}>
                  <path fillRule="evenodd" d="M10 1l2.928 5.932 6.543.952-4.735 4.615 1.117 6.512L10 15.934l-5.853 3.077 1.117-6.512L.529 7.884l6.543-.952L10 1z" clipRule="evenodd" />
                </svg>
                <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                  Hero title styles are a <span style={{ color: '#fbbf24' }}>Premium</span> feature - upgrade to unlock gradient, glow, and metallic title effects.
                </span>
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="text-sm mb-1 block" style={{ color: homeTheme.text.secondary }}>Hero Subtitle</label>
            <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
              value={config.hero_subtitle || ''} onChange={e => setConfig(c => ({ ...c, hero_subtitle: e.target.value }))} />
          </div>

          {/* Section heading style - premium only */}
          {uniIsPremium ? (
            <div className="sm:col-span-2">
              <label className="text-sm mb-2 flex items-center gap-2" style={{ color: homeTheme.text.secondary }}>
                Section Heading Style
                <span className="text-xs px-1.5 py-0.5 rounded font-semibold"
                  style={{ backgroundColor: '#f59e0b22', color: '#fbbf24' }}>
                  Premium
                </span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  {
                    value: 'plain',
                    label: 'Plain',
                    description: 'Bold white text',
                    preview: (_accent: string) => (
                      <p className="text-xs font-bold" style={{ color: '#fff' }}>Heading</p>
                    ),
                  },
                  {
                    value: 'underline',
                    label: 'Underline',
                    description: 'Accent bar below',
                    preview: (accent: string) => (
                      <div className="flex flex-col items-start gap-1">
                        <p className="text-xs font-bold" style={{ color: '#fff' }}>Heading</p>
                        <div className="h-0.5 w-8 rounded-full" style={{ backgroundColor: accent }} />
                      </div>
                    ),
                  },
                  {
                    value: 'overline',
                    label: 'Overline',
                    description: 'Accent line above',
                    preview: (accent: string) => (
                      <div className="flex flex-col items-start gap-1">
                        <div className="h-0.5 w-5 rounded-full" style={{ backgroundColor: accent }} />
                        <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'rgba(255,255,255,0.95)' }}>HEADING</p>
                      </div>
                    ),
                  },
                  {
                    value: 'pill',
                    label: 'Pill',
                    description: 'Accent pill shape',
                    preview: (accent: string) => (
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{ backgroundColor: `${accent}18`, color: accent, border: `1px solid ${accent}33` }}>
                        Heading
                      </span>
                    ),
                  },
                  {
                    value: 'ruled',
                    label: 'Ruled',
                    description: 'Line extends right',
                    preview: (accent: string) => (
                      <div className="flex items-center gap-1.5 w-full">
                        <p className="text-xs font-bold shrink-0" style={{ color: '#fff' }}>Heading</p>
                        <div className="flex-1 h-px" style={{ backgroundColor: `${accent}44` }} />
                      </div>
                    ),
                  },
                ] as const).map(style => {
                  const isActive = (config.subtitle_style || 'plain') === style.value;
                  const accent = config.accent_color || '#6366f1';
                  return (
                    <button
                      key={style.value}
                      type="button"
                      onClick={() => setConfig(c => ({ ...c, subtitle_style: style.value }))}
                      className="flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all"
                      style={{
                        borderColor: isActive ? (config.accent_color || '#6366f1') : `${homeTheme.accents.primary}22`,
                        backgroundColor: isActive ? `${config.accent_color || '#6366f1'}15` : homeTheme.background.primary,
                      }}
                    >
                      <div className="h-8 flex items-center justify-center w-full px-1">
                        {style.preview(accent)}
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-semibold" style={{ color: isActive ? (config.accent_color || '#6366f1') : homeTheme.text.primary }}>{style.label}</p>
                        <p className="text-[10px] mt-0.5" style={{ color: homeTheme.text.muted }}>{style.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="sm:col-span-2">
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl border"
                style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.primary }}>
                <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20" style={{ color: '#f59e0b' }}>
                  <path fillRule="evenodd" d="M10 1l2.928 5.932 6.543.952-4.735 4.615 1.117 6.512L10 15.934l-5.853 3.077 1.117-6.512L.529 7.884l6.543-.952L10 1z" clipRule="evenodd" />
                </svg>
                <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                  Section heading styles are a <span style={{ color: '#fbbf24' }}>Premium</span> feature - upgrade to unlock underline, overline, pill, and ruled heading designs.
                </span>
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="text-sm mb-1 block" style={{ color: homeTheme.text.secondary }}>Hero Background Image</label>
            <ImageUpload uniId={uniId} placeholder="Hero background image URL"
              value={config.hero_image_url || ''}
              onChange={v => setConfig(c => ({ ...c, hero_image_url: v }))} />
            {config.hero_image_url && (
              <div className="mt-3">
                <FocalPointPicker
                  imageUrl={config.hero_image_url}
                  focalX={(config.hero_focal_x as number) ?? 50}
                  focalY={(config.hero_focal_y as number) ?? 50}
                  desktopAspect={[4, 1]}
                  mobileAspect={[1.1, 1]}
                  onChange={(x, y) => setConfig(c => ({ ...c, hero_focal_x: x, hero_focal_y: y }))}
                />
              </div>
            )}
          </div>
        </div>

        {/* ── Colour Scheme ─────────────────────────────────────────────── */}
        <h4 className="text-sm font-semibold mt-6 mb-3" style={{ color: homeTheme.text.secondary }}>Colour Scheme</h4>

        {/* Dark / Light mode buttons */}
        {(() => {
          const DARK_TINTS = [
            { label: 'Navy',    bg: '#0f172a', card: '#1e293b', text: '#ffffff' },
            { label: 'Dark',    bg: '#0f0f17', card: '#1a1a28', text: '#ffffff' },
            { label: 'Purple',  bg: '#1a0f2e', card: '#2d1b4e', text: '#ffffff' },
            { label: 'Forest',  bg: '#0f1a17', card: '#1a2e26', text: '#ffffff' },
            { label: 'Crimson', bg: '#1a0f0f', card: '#2e1b1b', text: '#ffffff' },
            { label: 'Slate',   bg: '#111827', card: '#1f2937', text: '#ffffff' },
          ];
          const LIGHT_TINTS = [
            { label: 'White',   bg: '#f8fafc', card: '#ffffff', text: '#0f172a' },
            { label: 'Gray',    bg: '#f1f5f9', card: '#ffffff', text: '#0f172a' },
            { label: 'Lavender',bg: '#faf7ff', card: '#ffffff', text: '#0f172a' },
            { label: 'Mint',    bg: '#f0fdf4', card: '#ffffff', text: '#0f172a' },
            { label: 'Rose',    bg: '#fff7f7', card: '#ffffff', text: '#0f172a' },
            { label: 'Sky',     bg: '#f0f9ff', card: '#ffffff', text: '#0f172a' },
          ];

          // Detect current scheme from bg_color (dark if not set or if bg is dark)
          const currentBg = config.bg_color || '#0f0f17';
          const isDark = !LIGHT_TINTS.find(t => t.bg === currentBg);
          const tints = isDark ? DARK_TINTS : LIGHT_TINTS;

          return (
            <div className="space-y-4">
              {/* Dark / Light buttons */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConfig(c => ({ ...c, bg_color: '#0f0f17', card_color: '#1a1a28', text_color: '#ffffff' }))}
                  className="flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-medium text-sm transition-all"
                  style={{
                    backgroundColor: '#0f0f17',
                    borderColor: isDark ? '#6366f1' : 'transparent',
                    color: '#ffffff',
                  }}
                >
                  🌙 Dark Mode
                </button>
                <button
                  type="button"
                  onClick={() => setConfig(c => ({ ...c, bg_color: '#f8fafc', card_color: '#ffffff', text_color: '#0f172a' }))}
                  className="flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-medium text-sm transition-all"
                  style={{
                    backgroundColor: '#f8fafc',
                    borderColor: !isDark ? '#6366f1' : 'transparent',
                    color: '#0f172a',
                  }}
                >
                  ☀️ Light Mode
                </button>
              </div>

              {/* Background tint swatches */}
              <div>
                <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>Background Tint</p>
                <div className="grid grid-cols-6 gap-2">
                  {tints.map(tint => (
                    <button
                      key={tint.bg}
                      type="button"
                      title={tint.label}
                      onClick={() => setConfig(c => ({ ...c, bg_color: tint.bg, card_color: tint.card, text_color: tint.text }))}
                      className="h-8 rounded-lg border-2 transition-all text-xs font-medium"
                      style={{
                        backgroundColor: tint.bg,
                        borderColor: config.bg_color === tint.bg ? '#6366f1' : 'transparent',
                      }}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-6 gap-2 mt-1">
                  {tints.map(tint => (
                    <p key={tint.bg} className="text-center text-[10px] truncate" style={{ color: homeTheme.text.muted }}>{tint.label}</p>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Theme colours (manual fine-tuning) */}
        <h4 className="text-sm font-semibold mt-6 mb-3" style={{ color: homeTheme.text.secondary }}>Fine-tune Colours</h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <ColorPicker
            label="Page Background"
            value={config.bg_color || ''}
            defaultValue="#0f0f0f"
            onChange={v => setConfig(c => ({ ...c, bg_color: v }))}
          />
          <ColorPicker
            label="Card Background"
            value={config.card_color || ''}
            defaultValue="#1a1a2e"
            onChange={v => setConfig(c => ({ ...c, card_color: v }))}
          />
          <ColorPicker
            label="Text Color"
            value={config.text_color || ''}
            defaultValue="#e2e8f0"
            onChange={v => setConfig(c => ({ ...c, text_color: v }))}
          />
        </div>

        {/* Sidebar widths */}
        <h4 className="text-sm font-semibold mt-6 mb-3" style={{ color: homeTheme.text.secondary }}>Sidebar Widths</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(['left', 'right'] as const).map(side => {
            const key = `${side}_sidebar_width` as 'left_sidebar_width' | 'right_sidebar_width';
            const val = (config[key] as number) ?? 320;
            return (
              <div key={side}>
                <label className="text-sm mb-1 flex items-center justify-between" style={{ color: homeTheme.text.secondary }}>
                  <span>{side === 'left' ? 'Left' : 'Right'} Sidebar Width</span>
                  <span className="font-mono text-xs" style={{ color: homeTheme.text.muted }}>{val}px</span>
                </label>
                <input
                  type="range" min={200} max={600} step={10}
                  value={val}
                  onChange={e => setConfig(c => ({ ...c, [key]: parseInt(e.target.value) }))}
                  className="w-full"
                />
                <div className="flex justify-between text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                  <span>200px</span><span>600px</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Member List Toggle */}
        <h4 className="text-sm font-semibold mt-6 mb-3" style={{ color: homeTheme.text.secondary }}>Privacy &amp; Visibility</h4>
        <div className="flex items-start justify-between gap-4 rounded-lg px-4 py-3"
          style={{ backgroundColor: `${homeTheme.background.primary}88`, border: `1px solid ${homeTheme.accents.primary}22` }}>
          <div>
            <p className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>Show public member list</p>
            <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
              When enabled, verified members of your university will appear on the public Members tab. Individual members can still opt out in their own settings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfig(c => ({ ...c, show_public_member_list: !(c.show_public_member_list ?? true) }))}
            className="w-9 h-5 rounded-full transition-colors relative shrink-0 mt-0.5"
            style={{ backgroundColor: (config.show_public_member_list ?? true) ? homeTheme.accents.primary : 'rgba(255,255,255,0.15)' }}
          >
            <div
              className="absolute top-0.5 transition-all w-4 h-4 rounded-full bg-white shadow"
              style={{ left: (config.show_public_member_list ?? true) ? '18px' : '2px' }}
            />
          </button>
        </div>

        <div className="flex items-start justify-between gap-4 rounded-lg px-4 py-3 mt-2"
          style={{ backgroundColor: `${homeTheme.background.primary}88`, border: `1px solid ${homeTheme.accents.primary}22` }}>
          <div>
            <p className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>Hide members-only section from alumni</p>
            <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
              When enabled, alumni will not see the Members Only tab. They must reverify with their student email to regain access.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfig(c => ({ ...c, hide_members_only_from_alumni: !(c.hide_members_only_from_alumni ?? false) }))}
            className="w-9 h-5 rounded-full transition-colors relative shrink-0 mt-0.5"
            style={{ backgroundColor: (config.hide_members_only_from_alumni ?? false) ? homeTheme.accents.primary : 'rgba(255,255,255,0.15)' }}
          >
            <div
              className="absolute top-0.5 transition-all w-4 h-4 rounded-full bg-white shadow"
              style={{ left: (config.hide_members_only_from_alumni ?? false) ? '18px' : '2px' }}
            />
          </button>
        </div>

        <h4 className="text-sm font-semibold mt-6 mb-3" style={{ color: homeTheme.text.secondary }}>Social Links</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {([
            { key: 'discord',   label: 'Discord',    placeholder: 'https://discord.gg/…',    prefix: null },
            { key: 'twitter',   label: 'Twitter / X', placeholder: 'username',              prefix: 'https://twitter.com/' },
            { key: 'instagram', label: 'Instagram',  placeholder: 'username',               prefix: 'https://instagram.com/' },
            { key: 'twitch',    label: 'Twitch',     placeholder: 'username',               prefix: 'https://twitch.tv/' },
            { key: 'youtube',   label: 'YouTube',    placeholder: 'username or @handle',    prefix: 'https://youtube.com/' },
            { key: 'website',   label: 'Website',    placeholder: 'https://your-site.com',  prefix: null },
          ] as { key: keyof SocialLinks; label: string; placeholder: string; prefix: string | null }[]).map(({ key, label, placeholder, prefix }) => {
            const raw = socialLinks[key] || '';
            const isUsername = prefix && raw && !raw.startsWith('http');
            return (
              <div key={key}>
                <label className="text-xs mb-1 block" style={{ color: homeTheme.text.muted }}>{label}</label>
                <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
                  placeholder={placeholder}
                  value={raw}
                  onChange={e => setConfig(c => ({
                    ...c,
                    social_links: { ...((c.social_links || {}) as SocialLinks), [key]: e.target.value },
                  }))} />
                {isUsername && (
                  <p className="text-xs mt-0.5 truncate" style={{ color: homeTheme.text.muted }}>
                    → {prefix}{raw}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center gap-3 flex-wrap">
          <button onClick={handleSaveAll} disabled={saving}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: homeTheme.accents.primary, opacity: saving ? 0.7 : 1 }}>
            {savedAll ? 'Saved ✓' : saving ? 'Saving...' : 'Save All Changes'}
          </button>
          <button onClick={handleSaveConfig} disabled={saving}
            className="px-3 py-1.5 rounded-lg text-xs"
            style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
            title="Save only the page settings (title, colours, hero image) without touching section layout">
            {savedConfig ? 'Saved ✓' : 'Save Settings only'}
          </button>
        </div>
      </div>

      {/* Page Layout */}
      <div>
        {/* Header bar: audience tabs + preview + save */}
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>Page Layout</h3>

          {/* Audience tabs */}
          <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: `${homeTheme.accents.primary}33` }}>
            {(['external', 'internal'] as Audience[]).map(tab => (
              <button
                key={tab}
                onClick={() => setAudience(tab)}
                className="px-4 py-1.5 text-sm font-medium capitalize transition-colors"
                style={audience === tab
                  ? { backgroundColor: homeTheme.accents.primary, color: '#fff' }
                  : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}
              >
                {tab === 'external' ? 'External' : 'Internal'}
              </button>
            ))}
          </div>

          <div className="flex-1" />

          {/* Preview (unsaved) */}
          <button
            onClick={handlePreview}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border transition-opacity hover:opacity-80"
            style={{
              borderColor: `${homeTheme.accents.primary}44`,
              color: homeTheme.accents.primary,
              backgroundColor: `${homeTheme.accents.primary}11`,
            }}
            title="Preview current unsaved state in new tab"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            Preview
          </button>

          {/* Go to live page */}
          <a
            href={`/university/${uniId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border transition-opacity hover:opacity-80"
            style={{
              borderColor: `${homeTheme.accents.secondary}44`,
              color: homeTheme.accents.secondary,
              backgroundColor: `${homeTheme.accents.secondary}11`,
            }}
            title="Open the live public page in a new tab"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            Go to Website
          </a>

          {/* Save all */}
          <button onClick={handleSaveAll} disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: homeTheme.accents.primary, opacity: saving ? 0.7 : 1 }}>
            {savedAll ? 'Saved ✓' : saving ? 'Saving...' : 'Save All Changes'}
          </button>
        </div>

        {/* Section palette */}
        <div className="flex gap-2 flex-wrap mb-4">
          {SECTION_PALETTE.map(p => (
            <button key={p.type} onClick={() => addSection(p.type)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors border"
              style={{
                backgroundColor: `${homeTheme.accents.primary}11`,
                borderColor: p.requiresPremium ? 'rgba(251,191,36,0.3)' : `${homeTheme.accents.primary}22`,
                color: homeTheme.text.secondary,
              }}>
              <SectionIcon type={p.type} className="w-3.5 h-3.5" />
              <span>+ {p.label}</span>
              {p.requiresPremium && (
                <span className="text-xs px-1.5 py-0 rounded font-semibold" style={{ backgroundColor: 'rgba(251,191,36,0.15)', color: '#fbbf24', border: '1px solid rgba(251,191,36,0.3)' }}>
                  Premium
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Audience description + section count */}
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            {audience === 'external'
              ? 'External sections are visible to everyone on the public page.'
              : 'Internal sections are only visible to logged-in members of this university.'}
          </p>
          {!uniIsPremium && (() => {
            const limit = audience === 'external' ? 5 : 3;
            const count = filteredSections.length;
            const atLimit = count >= limit;
            return (
              <span className="ml-2 shrink-0 text-xs px-2 py-0.5 rounded-full font-medium"
                style={{
                  backgroundColor: atLimit ? 'rgba(245,158,11,0.15)' : 'rgba(99,102,241,0.12)',
                  color: atLimit ? '#f59e0b' : homeTheme.text.muted,
                  border: `1px solid ${atLimit ? 'rgba(245,158,11,0.3)' : 'rgba(99,102,241,0.2)'}`,
                }}>
                {count}/{limit}
                {atLimit && ', upgrade for more'}
              </span>
            );
          })()}
        </div>

        {filteredSections.length === 0 ? (
          <div
            className="text-center py-12 rounded-xl border border-dashed"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.muted }}
          >
            <p className="text-sm">No {audience} sections yet. Add one from the palette above.</p>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <SortableContext items={filteredSections.map(s => s.tempId)} strategy={verticalListSortingStrategy}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                {filteredSections.map(section => (
                  <SortableTile
                    key={section.tempId}
                    section={section}
                    uniId={uniId}
                    onToggleVisible={() => toggleVisible(section.tempId)}
                    onDelete={() => deleteSection(section.tempId)}
                    onConfigChange={(k, v) => updateSectionConfig(section.tempId, k, v)}
                    onColSpanChange={span => updateColSpan(section.tempId, span)}
                    expanded={expandedId === section.tempId}
                    onToggleExpand={() => setExpandedId(expandedId === section.tempId ? null : section.tempId)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

      </div>
    </div>
    </>
  );
};

export default PageBuilder;
