/**
 * UniversityPreviewPage
 *
 * Renders a live preview of the page builder's unsaved state.
 * Data is read from sessionStorage (written by PageBuilder's handlePreview).
 * All data-fetching endpoints are still hit, but the config + sections come
 * from the in-memory draft, not the database.
 */

import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import type { PageConfig, PageSection, PublicTeam, PublicEvent, PublicAchievement } from '../types/universityProfile';
import * as publicService from '../services/publicService';
import HeroSection from '../components/university/sections/HeroSection';
import TeamsGridSection from '../components/university/sections/TeamsGridSection';
import AchievementListSection from '../components/university/sections/AchievementListSection';
import EventsFeedSection from '../components/university/sections/EventsFeedSection';
import RichTextSection from '../components/university/sections/RichTextSection';
import CustomImageSection from '../components/university/sections/CustomImageSection';
import DiscordWidgetSection from '../components/university/sections/DiscordWidgetSection';
import DiscordAnnouncementsSection from '../components/university/sections/DiscordAnnouncementsSection';
import CommitteeMembersSection from '../components/university/sections/CommitteeMembersSection';

interface PreviewData {
  config: Partial<PageConfig>;
  sections: PageSection[];
}

const UniversityPreviewPage = () => {
  const { uni_id } = useParams<{ uni_id: string }>();
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);
  const [uniName, setUniName] = useState('Preview');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [isPremium, setIsPremium] = useState(false);
  const [teams, setTeams] = useState<PublicTeam[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [achievements, setAchievements] = useState<PublicAchievement[]>([]);

  useEffect(() => {
    if (!uni_id) return;

    // Load draft from localStorage (written by PageBuilder - shared across tabs)
    const raw = localStorage.getItem(`uni_preview_${uni_id}`);
    if (raw) {
      try { setPreviewData(JSON.parse(raw)); } catch { /* ignore */ }
    }

    // Fetch live data for dynamic sections + uni info
    Promise.all([
      publicService.getUniversityProfile(uni_id),
      publicService.getUniversityTeams(uni_id),
      publicService.getUniversityEvents(uni_id),
      publicService.getUniversityAchievements(uni_id),
    ]).then(([profile, t, e, a]) => {
      if (profile) {
        setUniName(profile.uni_name || 'Preview');
        setLogoUrl(profile.logo_url || null);
        setIsPremium(profile.is_premium || false);
      }
      setTeams(t?.teams ?? []);
      setEvents(e?.events ?? []);
      setAchievements(a?.achievements ?? []);
    }).catch(() => {});
  }, [uni_id]);

  if (!previewData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <p className="text-gray-400">No preview data found. Open Preview from the page builder.</p>
      </div>
    );
  }

  const config = previewData.config as PageConfig;
  const sections = previewData.sections;
  const accentColor = config?.accent_color || '#6366f1';
  const bgColor = config?.bg_color || '#0f172a';
  const textColor = config?.text_color || '#e2e8f0';
  const uniSlug = String(uni_id);

  return (
    <div className="min-h-screen" style={{ backgroundColor: bgColor, color: textColor }}>
      {/* Preview banner */}
      <div className="sticky top-0 z-50 flex items-center justify-center gap-3 py-2 text-sm font-medium"
        style={{ backgroundColor: '#f59e0b', color: '#000' }}>
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </svg>
        Preview: unsaved changes. Save in the page builder to publish.
        <button onClick={() => window.close()} className="ml-2 px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: '#00000033' }}>
          Close
        </button>
      </div>

      {/* Nav bar */}
      <nav className="border-b" style={{ backgroundColor: bgColor, borderColor: `${accentColor}22` }}>
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-4 h-16">
          {logoUrl && <img src={logoUrl} alt={uniName} className="w-8 h-8 object-contain rounded" />}
          <span className="font-bold truncate" style={{ color: textColor }}>{uniName}</span>
        </div>
      </nav>

      {/* Sections */}
      <main>
        {sections.length === 0 ? (
          <div className="max-w-7xl mx-auto px-4 py-12 text-center" style={{ color: textColor, opacity: 0.5 }}>
            <p>No visible external sections. Add some in the page builder.</p>
          </div>
        ) : (() => {
          const renderOne = (section: PageSection) => {
            switch (section.section_type) {
              case 'hero':
                return <HeroSection key={section.section_id} section={section} config={config} uniName={uniName} logoUrl={logoUrl} isPremium={isPremium} />;
              case 'teams_grid':
                return <TeamsGridSection key={section.section_id} teams={teams} accentColor={accentColor} cardColor={config?.card_color || '#1e293b'} sectionConfig={section.config} subtitleStyle={config?.subtitle_style} isPremium={isPremium} />;
              case 'achievement_list':
                return <AchievementListSection key={section.section_id} achievements={achievements} accentColor={accentColor} cardColor={config?.card_color || '#1e293b'} textColor={config?.text_color || '#e2e8f0'} subtitleStyle={config?.subtitle_style} isPremium={isPremium} />;
              case 'events_feed':
                return <EventsFeedSection key={section.section_id} events={events} uniSlug={uniSlug} accentColor={accentColor} subtitleStyle={config?.subtitle_style} isPremium={isPremium} />;
              case 'rich_text':
                return <RichTextSection key={section.section_id} section={section} accentColor={accentColor} subtitleStyle={config?.subtitle_style} isPremium={isPremium} />;
              case 'custom_image':
                return <CustomImageSection key={section.section_id} section={section} accentColor={accentColor} />;
              case 'discord_widget':
                return <DiscordWidgetSection key={section.section_id} section={section} accentColor={accentColor} bgColor={bgColor} />;
              case 'discord_announcements':
                return <DiscordAnnouncementsSection key={section.section_id} section={section} accentColor={accentColor} uniSlug={uniSlug || ''} subtitleStyle={config?.subtitle_style} isPremium={isPremium} />;
              case 'committee_grid':
                return <CommitteeMembersSection key={section.section_id} section={section} accentColor={accentColor} cardColor={config?.card_color || '#1e293b'} uniSlug={uniSlug || ''} subtitleStyle={config?.subtitle_style} isPremium={isPremium} />;
              default:
                return null;
            }
          };

          const heroSections = sections.filter(s => s.section_type === 'hero');
          const rest = sections.filter(s => s.section_type !== 'hero');

          const isSidebar = (s: PageSection) => (s.config?.col_span as string) === 'sidebar';
          const mainSections = rest.filter(s => !isSidebar(s));
          const leftSections = rest.filter(s => isSidebar(s) && (s.config?.sidebar_side as string) === 'left');
          const rightSections = rest.filter(s => isSidebar(s) && (s.config?.sidebar_side as string) !== 'left');
          const hasSidebar = leftSections.length > 0 || rightSections.length > 0;

          const leftW = config?.left_sidebar_width ?? 320;
          const rightW = config?.right_sidebar_width ?? 320;

          const sidebarAside = (items: PageSection[], side: 'left' | 'right') => (
            <aside
              className={`uni-prev-sidebar-${side} w-full shrink-0 lg:sticky lg:top-20 self-start py-6 space-y-4 px-4`}
              style={{ [side === 'left' ? 'borderRight' : 'borderLeft']: `1px solid ${accentColor}22` }}
            >
              {items.map(renderOne)}
            </aside>
          );

          const mainGrid = (
            <div className="flex-1 min-w-0">
              <div className="px-4 sm:px-6 md:px-8" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                {mainSections.map(s => (
                  <div key={s.section_id} style={{ gridColumn: (s.config?.col_span as string) === 'half' ? 'span 1' : 'span 2' }}>
                    {renderOne(s)}
                  </div>
                ))}
              </div>
            </div>
          );

          return (
            <>
              {heroSections.map(renderOne)}
              {hasSidebar ? (
                <>
                  <style>{`@media (min-width: 1024px) { .uni-prev-sidebar-left { width: ${leftW}px; } .uni-prev-sidebar-right { width: ${rightW}px; } }`}</style>
                  <div className="flex flex-col lg:flex-row items-start">
                    {leftSections.length > 0 && sidebarAside(leftSections, 'left')}
                    {mainGrid}
                    {rightSections.length > 0 && sidebarAside(rightSections, 'right')}
                  </div>
                </>
              ) : (
                mainGrid
              )}
            </>
          );
        })()}
      </main>

    </div>
  );
};

export default UniversityPreviewPage;
