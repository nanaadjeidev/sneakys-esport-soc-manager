import { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  UniversityProfile,
  PageSection,
  PublicTeam,
  PublicEvent,
  PublicAchievement,
  ArticleSummary,
  ArticleFull,
  PublicCommitteeMember,
  ContactInfo,
} from '../types/universityProfile';
import type { CommitteeYearPublic } from '../services/publicService';
import { useAuth } from '../contexts/AuthContext';
import { GoneError } from '../services/api';
import * as publicService from '../services/publicService';
import ShareButton from '../components/shared/ShareButton';
import HeroSection from '../components/university/sections/HeroSection';
import TeamsGridSection from '../components/university/sections/TeamsGridSection';
import AchievementListSection from '../components/university/sections/AchievementListSection';
import EventsFeedSection from '../components/university/sections/EventsFeedSection';
import RichTextSection from '../components/university/sections/RichTextSection';
import CustomImageSection from '../components/university/sections/CustomImageSection';
import DiscordWidgetSection from '../components/university/sections/DiscordWidgetSection';
import DiscordAnnouncementsSection from '../components/university/sections/DiscordAnnouncementsSection';
import CommitteeMembersSection from '../components/university/sections/CommitteeMembersSection';
import CountdownSection from '../components/university/sections/CountdownSection';
import FaqSection from '../components/university/sections/FaqSection';
import AlumniSection from '../components/university/sections/AlumniSection';
import GamesShowcaseSection from '../components/university/sections/GamesShowcaseSection';
import GallerySection from '../components/university/sections/GallerySection';
import VideoEmbedSection from '../components/university/sections/VideoEmbedSection';
import TwitchLiveSection from '../components/university/sections/TwitchLiveSection';
import YouTubeLiveSection from '../components/university/sections/YouTubeLiveSection';
import SocialWallSection from '../components/university/sections/SocialWallSection';
import CustomHtmlSection from '../components/university/sections/CustomHtmlSection';
import TrophyCabinetSection from '../components/university/sections/TrophyCabinetSection';
import MatchResultsSection from '../components/university/sections/MatchResultsSection';
import PremiumBadge from '../components/shared/PremiumBadge';
import { TeamHoverCard } from '../components/shared/TeamHoverCard';
import { UserHoverCard } from '../components/shared/UserHoverCard';

// ---- Tab detection ----
function detectTab(path: string): string {
  if (path.includes('/articles/')) return 'article';
  if (path.endsWith('/teams')) return 'teams';
  if (path.endsWith('/events')) return 'events';
  if (path.endsWith('/articles')) return 'articles';
  if (path.endsWith('/members-only')) return 'members-only';
  if (path.endsWith('/members')) return 'members';
  if (path.endsWith('/committee')) return 'committee';
  return 'home';
}

// ---- Social icon helpers ----
const SocialIcon = ({ platform, href }: { platform: string; href: string }) => {
  const icons: Record<string, string> = {
    discord: 'M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z',
    twitter: 'M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z',
    instagram: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z',
    twitch: 'M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z',
    youtube: 'M23.495 6.205a3.007 3.007 0 0 0-2.088-2.088c-1.87-.501-9.396-.501-9.396-.501s-7.507-.01-9.396.501A3.007 3.007 0 0 0 .527 6.205a31.247 31.247 0 0 0-.522 5.805 31.247 31.247 0 0 0 .522 5.783 3.007 3.007 0 0 0 2.088 2.088c1.868.502 9.396.502 9.396.502s7.506 0 9.396-.502a3.007 3.007 0 0 0 2.088-2.088 31.247 31.247 0 0 0 .5-5.783 31.247 31.247 0 0 0-.5-5.805zM9.609 15.601V8.408l6.264 3.602z',
    website: 'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
  };
  const path = icons[platform] || icons.website;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="w-9 h-9 rounded-lg flex items-center justify-center transition-opacity hover:opacity-70"
      style={{ backgroundColor: '#1e293b' }}
      title={platform}
    >
      <svg className="w-4 h-4 fill-current text-gray-300" viewBox="0 0 24 24">
        <path d={path} />
      </svg>
    </a>
  );
};

// ---- Format helpers ----
const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const eventTypeBadge = (type: string) => {
  switch (type) {
    case 'tournament': return { label: 'Tournament', color: '#f59e0b', bg: '#f59e0b22' };
    case 'social': return { label: 'Social', color: '#10b981', bg: '#10b98122' };
    case 'tryout':
    case 'trial': return { label: 'Tryout', color: '#8b5cf6', bg: '#8b5cf622' };
    default: return { label: 'Event', color: '#6366f1', bg: '#6366f122' };
  }
};

// ============================================================================
// Welfare Report Modal (member-facing "Report a Concern")
// ============================================================================
const WELFARE_CATEGORIES = [
  { value: 'mental_health', label: 'Mental Health' },
  { value: 'conflict',      label: 'Conflict / Dispute' },
  { value: 'attendance',    label: 'Attendance Concern' },
  { value: 'academic',      label: 'Academic Pressures' },
  { value: 'other',         label: 'Other' },
];

const WelfareReportModal = ({
  uniSlug,
  onClose,
  accentColor,
}: {
  uniSlug: string;
  onClose: () => void;
  accentColor: string;
}) => {
  const [form, setForm] = useState({
    subject: '',
    description: '',
    category: 'other',
    urgency: 'medium',
    subject_username: '',
    is_anonymous: false,
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const submit = async () => {
    if (!form.subject.trim() || !form.description.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const data = await publicService.submitWelfareConcern(uniSlug, form);
      setFeedback({ ok: true, msg: `Welfare concern submitted (ref: ${data.ticket_ref}). Thank you for letting us know.` });
    } catch (e) {
      setFeedback({ ok: false, msg: e instanceof Error ? e.message : 'An error occurred' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}>
      <div className="w-full max-w-md rounded-2xl p-6 space-y-4 overflow-y-auto max-h-[90vh]"
        style={{ backgroundColor: '#1e293b', border: '1px solid rgba(255,255,255,0.1)' }}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Report a Welfare Concern</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <p className="text-xs text-white/50">
          Your welfare officer will review this privately. Anonymous reports are not shown to the committee or platform administrators &#8212; your identity is protected.
        </p>

        {feedback?.ok ? (
          <p className="text-sm py-4" style={{ color: '#4ade80' }}>{feedback.msg}</p>
        ) : (
          <>
            <div>
              <label className="text-xs font-medium block mb-1.5 text-white/50">Subject *</label>
              <input
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none text-white"
                style={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.15)' }}
                value={form.subject}
                onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                maxLength={200}
                placeholder="Brief description of the concern"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5 text-white/50">Member username (optional)</label>
              <input
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none text-white"
                style={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.15)' }}
                value={form.subject_username}
                onChange={e => setForm(f => ({ ...f, subject_username: e.target.value }))}
                placeholder="The member this concerns (if applicable)"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1.5 text-white/50">Category</label>
                <select
                  className="w-full px-3 py-2 rounded-lg border text-sm outline-none text-white"
                  style={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.15)' }}
                  value={form.category}
                  onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                >
                  {WELFARE_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1.5 text-white/50">Urgency</label>
                <select
                  className="w-full px-3 py-2 rounded-lg border text-sm outline-none text-white"
                  style={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.15)' }}
                  value={form.urgency}
                  onChange={e => setForm(f => ({ ...f, urgency: e.target.value }))}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5 text-white/50">Details *</label>
              <textarea
                rows={4}
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none resize-none text-white"
                style={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.15)' }}
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                maxLength={3000}
                placeholder="Please provide as much context as you're comfortable sharing..."
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_anonymous}
                onChange={e => setForm(f => ({ ...f, is_anonymous: e.target.checked }))}
                className="rounded"
              />
              <span className="text-sm text-white/70">Submit anonymously</span>
            </label>
            {form.is_anonymous && (
              <div className="flex gap-3 px-3 py-3 rounded-lg"
                style={{ backgroundColor: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }}>
                <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                  style={{ color: '#4ade80' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <div>
                  <p className="text-xs font-semibold mb-0.5" style={{ color: '#4ade80' }}>Anonymous means anonymous</p>
                  <p className="text-xs" style={{ color: 'rgba(255,255,255,0.55)' }}>
                    Your identity will not be visible to the welfare committee or any platform administrator.
                    While technically stored for safeguarding purposes, we will only ever look this up in genuinely exceptional circumstances.
                    We take this commitment seriously.
                  </p>
                </div>
              </div>
            )}
            {feedback && !feedback.ok && (
              <p className="text-sm" style={{ color: '#f87171' }}>{feedback.msg}</p>
            )}
            <div className="flex gap-2 justify-end">
              <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm border text-white/60"
                style={{ borderColor: 'rgba(255,255,255,0.15)' }}>
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={!form.subject.trim() || !form.description.trim() || saving}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                {saving ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Uni Report Modal
// ============================================================================
const UNI_REPORT_REASONS = [
  { value: 'harassment',            label: 'Harassment or bullying' },
  { value: 'spam',                  label: 'Spam or fake content' },
  { value: 'inappropriate_content', label: 'Inappropriate content' },
  { value: 'impersonation',         label: 'Impersonation' },
  { value: 'other',                 label: 'Other' },
];

const UniReportModal = ({
  uniSlug,
  onClose,
  accentColor,
}: {
  uniSlug: string;
  onClose: () => void;
  accentColor: string;
}) => {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const submit = async () => {
    if (!reason) return;
    setSaving(true);
    setFeedback(null);
    try {
      await publicService.reportUniversity(uniSlug, reason);
      setFeedback({ ok: true, msg: 'Report submitted. Thank you.' });
    } catch (e) {
      setFeedback({ ok: false, msg: e instanceof Error ? e.message : 'An error occurred' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}>
      <div className="w-full max-w-md rounded-2xl p-6 space-y-4"
        style={{ backgroundColor: '#1e293b', border: '1px solid rgba(255,255,255,0.1)' }}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Report Page</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {feedback?.ok ? (
          <p className="text-sm py-4 text-center" style={{ color: '#4ade80' }}>{feedback.msg}</p>
        ) : (
          <>
            <div>
              <label className="text-xs font-medium block mb-1.5 text-white/50">Reason</label>
              <select
                value={reason}
                onChange={e => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none text-white"
                style={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.15)' }}
              >
                <option value="">Select a reason...</option>
                {UNI_REPORT_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5 text-white/50">
                Additional details (optional)
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={e => setDescription(e.target.value)}
                maxLength={1000}
                placeholder="Provide any additional context..."
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none resize-none text-white"
                style={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.15)' }}
              />
            </div>
            {feedback && !feedback.ok && (
              <p className="text-sm" style={{ color: '#f87171' }}>{feedback.msg}</p>
            )}
            <div className="flex gap-2 justify-end">
              <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm border text-white/60"
                style={{ borderColor: 'rgba(255,255,255,0.15)' }}>
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={!reason || saving}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                {saving ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Contact Modal
// ============================================================================
const ContactModal = ({
  contactInfo,
  uniName,
  accentColor,
  onClose,
}: {
  contactInfo: ContactInfo;
  uniName: string;
  accentColor: string;
  onClose: () => void;
}) => {
  const methods: { label: string; value: string; icon: string; href?: string }[] = [];

  if (contactInfo.email) {
    methods.push({
      label: 'Email',
      value: contactInfo.email,
      icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
      href: `mailto:${contactInfo.email}`,
    });
  }
  if (contactInfo.discord_invite) {
    methods.push({
      label: 'Discord Server',
      value: 'Join the Discord',
      icon: 'M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028 14.09 14.09 0 001.226-1.994.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z',
      href: contactInfo.discord_invite,
    });
  }
  if (contactInfo.discord_username) {
    methods.push({
      label: 'Discord Contact',
      value: contactInfo.discord_username,
      icon: 'M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028 14.09 14.09 0 001.226-1.994.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z',
    });
  }
  if (contactInfo.website) {
    methods.push({
      label: 'Website',
      value: contactInfo.website.replace(/^https?:\/\//, ''),
      icon: 'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
      href: contactInfo.website,
    });
  }
  if (contactInfo.other) {
    methods.push({
      label: 'Other',
      value: contactInfo.other,
      icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}>
      <div className="w-full max-w-md rounded-2xl overflow-hidden shadow-2xl"
        style={{ backgroundColor: '#1e293b', border: '1px solid rgba(255,255,255,0.1)' }}>
        {/* Header */}
        <div className="px-6 py-5 border-b flex items-center justify-between"
          style={{ borderColor: `${accentColor}33` }}>
          <div>
            <h2 className="text-base font-bold text-white">Contact {uniName}</h2>
            <p className="text-xs mt-0.5 text-white/50">Reach out to this society</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-white/40 hover:text-white transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Contact methods */}
        <div className="p-6 space-y-3">
          {methods.length === 0 ? (
            <p className="text-sm text-center text-white/40 py-4">
              This society hasn't added any contact information yet.
            </p>
          ) : (
            methods.map((m, i) => (
              <div key={i} className="flex items-center gap-4 p-4 rounded-xl"
                style={{ backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${accentColor}22` }}>
                  <svg className="w-5 h-5" fill="none" stroke={accentColor} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={m.icon} />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-white/40 font-medium">{m.label}</p>
                  {m.href ? (
                    <a
                      href={m.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium truncate block hover:underline"
                      style={{ color: accentColor }}
                    >
                      {m.value}
                    </a>
                  ) : (
                    <p className="text-sm font-medium text-white truncate">{m.value}</p>
                  )}
                </div>
                {m.href && (
                  <a
                    href={m.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg transition-colors shrink-0"
                    style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Main Page Component
// ============================================================================
const UniversityProfilePage = () => {
  const { slug } = useParams<{ slug: string; article_slug?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const tab = detectTab(location.pathname);
  const { user, isAuthenticated } = useAuth();

  const [profile, setProfile] = useState<UniversityProfile | null>(null);
  const [teams, setTeams] = useState<PublicTeam[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [achievements, setAchievements] = useState<PublicAchievement[]>([]);
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [article, setArticle] = useState<ArticleFull | null>(null);
  const [internalSections, setInternalSections] = useState<PageSection[]>([]);
  const [uniMembers, setUniMembers] = useState<{ username: string; display_name: string; avatar_url: string | null }[]>([]);
  const [publicMembers, setPublicMembers] = useState<{ username: string; display_name: string; avatar_url: string | null }[]>([]);
  const [memberListDisabled, setMemberListDisabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDisabled, setIsDisabled] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [welfareReportOpen, setWelfareReportOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  const accentColor = profile?.config?.accent_color || '#6366f1';
  const bgColor = profile?.config?.bg_color || '#0f172a';
  const cardColor = profile?.config?.card_color || '#1e293b';
  const textColor = profile?.config?.text_color || '#e2e8f0';
  const uniSlug = profile?.url_slug || slug || '';

  // Is the logged-in user a verified member of this university?
  // Unverified users are restricted from members-only content.
  const isMember = !!(user?.uni_id && user?.verified && profile && user.uni_id === profile.uni_id);

  // Alumni are blocked from the members-only section when the committee has enabled that setting.
  const canSeeMembersOnly = isMember && !(user?.is_alumni && profile?.config?.hide_members_only_from_alumni);

  // Fetch profile on mount
  useEffect(() => {
    if (!slug) return;
    setIsLoading(true);
    publicService.getUniversityProfile(slug)
      .then((data) => {
        if (!data) {
          setError('This university page does not exist.');
          return;
        }
        setProfile(data);
      })
      .catch((e) => {
        if (e instanceof GoneError) {
          setIsDisabled(true);
        } else {
          setError(e instanceof Error ? e.message : 'Failed to load university profile.');
        }
      })
      .finally(() => setIsLoading(false));
  }, [slug]);

  // Fetch tab-specific data
  useEffect(() => {
    if (!slug || !profile) return;

    if (tab === 'teams') {
      publicService.getUniversityTeams(slug)
        .then((d) => setTeams(d?.teams ?? []))
        .catch(() => {});
    } else if (tab === 'events') {
      publicService.getUniversityEvents(slug)
        .then((d) => setEvents(d?.events ?? []))
        .catch(() => {});
    } else if (tab === 'articles') {
      publicService.getUniversityArticles(slug)
        .then((d) => setArticles(d?.articles ?? []))
        .catch(() => {});
    } else if (tab === 'article') {
      const parts = location.pathname.split('/articles/');
      const articleSlug = parts[1];
      if (articleSlug) {
        publicService.getUniversityArticle(slug, articleSlug)
          .then((d) => setArticle(d?.article ?? null))
          .catch(() => {});
      }
    } else if (tab === 'members') {
      // Public members list - no auth required
      publicService.getUniversityMembers(slug)
        .then((d) => {
          setPublicMembers((d as { members?: { username: string; display_name: string; avatar_url: string | null }[]; disabled?: boolean } | null)?.members ?? []);
          setMemberListDisabled((d as { disabled?: boolean } | null)?.disabled === true);
        })
        .catch(() => {});
    } else if (tab === 'members-only' && canSeeMembersOnly) {
      Promise.all([
        publicService.getUniversityInternalSections(slug),
        publicService.getUniversityMembersAuth(slug),
      ]).then(([sectionsData, membersData]) => {
        setInternalSections((sectionsData?.sections ?? []) as PageSection[]);
        setUniMembers((membersData as { members?: { username: string; display_name: string; avatar_url: string | null }[] } | null)?.members ?? []);
      }).catch(() => {});
    } else if (tab === 'home') {
      // Fetch all data for home sections
      Promise.all([
        publicService.getUniversityTeams(slug),
        publicService.getUniversityEvents(slug),
        publicService.getUniversityAchievements(slug),
      ]).then(([t, e, a]) => {
        setTeams(t?.teams ?? []);
        setEvents(e?.events ?? []);
        setAchievements(a?.achievements ?? []);
      }).catch(() => {});
    }
  }, [slug, tab, profile, location.pathname, isMember, canSeeMembersOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: '#6366f1' }} />
      </div>
    );
  }

  if (isDisabled) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="text-center max-w-md px-6">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5" style={{ backgroundColor: 'rgba(239,68,68,0.15)' }}>
            <svg className="w-8 h-8" fill="none" stroke="#ef4444" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          </div>
          <p className="text-2xl font-bold text-white mb-2">Page Unavailable</p>
          <p className="text-gray-400 mb-6">This university page has been taken offline and is no longer accessible.</p>
          <button
            onClick={() => navigate('/universities')}
            className="px-6 py-3 rounded-lg font-semibold text-white"
            style={{ backgroundColor: '#6366f1' }}
          >
            Browse Universities
          </button>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="text-center">
          <p className="text-2xl font-bold text-white mb-2">University Not Found</p>
          <p className="text-gray-400 mb-6">{error || 'This university page does not exist.'}</p>
          <button
            onClick={() => navigate('/universities')}
            className="px-6 py-3 rounded-lg font-semibold text-white"
            style={{ backgroundColor: '#6366f1' }}
          >
            Browse Universities
          </button>
        </div>
      </div>
    );
  }

  const socialLinks = profile.config?.social_links || {};
  const hasSocials = Object.values(socialLinks).some(Boolean);

  const LockIcon = () => (
    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
    </svg>
  );
  const tabItems = [
    { id: 'home', label: 'Home', icon: null, path: `/university/${uniSlug}` },
    { id: 'teams', label: 'Teams', icon: null, path: `/university/${uniSlug}/teams` },
    { id: 'events', label: 'Events', icon: null, path: `/university/${uniSlug}/events` },
    { id: 'articles', label: 'Articles', icon: null, path: `/university/${uniSlug}/articles` },
    { id: 'members', label: 'Members', icon: null, path: `/university/${uniSlug}/members` },
    { id: 'committee', label: 'Committee', icon: null, path: `/university/${uniSlug}/committee` },
    ...(canSeeMembersOnly ? [{ id: 'members-only', label: 'Members Only', icon: <LockIcon />, path: `/university/${uniSlug}/members-only` }] : []),
  ];

  return (
    <div className="min-h-screen overflow-x-hidden" style={{ backgroundColor: bgColor, color: textColor }}>
      {/* Top Nav */}
      <nav
        className="sticky top-0 z-50"
        style={{ backgroundColor: bgColor, borderBottom: `1px solid ${accentColor}22` }}
      >
        {/* ── Main header row ── */}
        <div className="w-full px-6 flex items-center gap-2 h-14">
          {/* Back to Home */}
          <Link
            to="/"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium shrink-0 transition-colors"
            style={{ backgroundColor: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.55)' }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#fff'; (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(255,255,255,0.12)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.55)'; (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(255,255,255,0.07)'; }}
          >
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span className="hidden sm:inline">Home</span>
          </Link>

          {profile.logo_url && (
            <img src={profile.logo_url} alt={profile.uni_name} className="w-7 h-7 object-contain rounded shrink-0" />
          )}
          <div className="flex-1 min-w-0 flex items-center gap-1.5">
            <span className="font-bold truncate" style={{ color: textColor }}>
              {profile.uni_name}
            </span>
            {profile.is_premium && <PremiumBadge variant="uni" size={12} />}
          </div>

          {/* Social icons - lg+ only */}
          {hasSocials && (
            <div className="hidden lg:flex items-center gap-2 ml-1">
              {Object.entries(socialLinks)
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <SocialIcon key={k} platform={k} href={v as string} />
                ))}
            </div>
          )}

          {/* Contact this university - always visible, prominent */}
          <button
            onClick={() => setContactOpen(true)}
            title="Contact this university"
            aria-label="Contact this university"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors shrink-0"
            style={{ backgroundColor: `${accentColor}22`, color: accentColor, border: `1px solid ${accentColor}44` }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = `${accentColor}33`; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = `${accentColor}22`; }}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span className="hidden sm:inline">Contact this university</span>
          </button>

          <ShareButton
            url={`/university/${uniSlug}`}
            title={profile.uni_name}
            style={{ color: 'var(--text-muted)' }}
          />

          {/* Welfare - desktop only; pinned in tab strip on mobile */}
          {isMember && (
            <button
              onClick={() => setWelfareReportOpen(true)}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors shrink-0"
              style={{ backgroundColor: 'rgba(251,191,36,0.15)', color: '#fbbf24' }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(251,191,36,0.25)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(251,191,36,0.15)'; }}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              Welfare
            </button>
          )}

          {/* Report - desktop only; pinned in tab strip on mobile */}
          {user && (
            <button
              onClick={() => setReportOpen(true)}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors shrink-0"
              style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(239,68,68,0.22)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(239,68,68,0.12)'; }}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M3 21V4m0 0l9-1 9 1v12l-9-1-9 1" />
              </svg>
              Report
            </button>
          )}
        </div>

        {/* ── Tab strip - all screen sizes ── */}
        <div
          className="flex items-center"
          style={{ borderTop: `1px solid ${accentColor}22` }}
        >
          {/* Scrollable tabs - takes all available width */}
          <div
            className="flex-1 overflow-x-auto"
            style={{ scrollbarWidth: 'none' } as React.CSSProperties}
          >
            <div className="flex items-center justify-center px-3 py-2 gap-0.5" style={{ minWidth: 'max-content' }}>
              {tabItems.map((t) => (
                <Link
                  key={t.id}
                  to={t.path}
                  className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    tab === t.id || (tab === 'article' && t.id === 'articles') ? '' : 'text-gray-400 hover:text-white'
                  }`}
                  style={
                    tab === t.id || (tab === 'article' && t.id === 'articles')
                      ? { backgroundColor: `${accentColor}22`, color: accentColor }
                      : {}
                  }
                >
                  {t.icon
                    ? <span className="inline-flex items-center gap-1">{t.icon}{t.label}</span>
                    : t.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Pinned welfare + report icons - mobile only (desktop has them in row above) */}
          {(isMember || user) && (
            <div
              className="md:hidden flex items-center gap-1 px-2 shrink-0"
              style={{ borderLeft: `1px solid ${accentColor}22` }}
            >
              {isMember && (
                <button
                  onClick={() => setWelfareReportOpen(true)}
                  className="p-1.5 rounded-lg transition-colors"
                  style={{ backgroundColor: 'rgba(251,191,36,0.15)', color: '#fbbf24' }}
                  title="Welfare concern"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </button>
              )}
              {user && (
                <button
                  onClick={() => setReportOpen(true)}
                  className="p-1.5 rounded-lg transition-colors"
                  style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}
                  title="Report page"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M3 21V4m0 0l9-1 9 1v12l-9-1-9 1" />
                  </svg>
                </button>
              )}
            </div>
          )}
        </div>
      </nav>

      {/* Contact Modal */}
      {contactOpen && profile && (
        <ContactModal
          contactInfo={profile.config?.contact_info || {}}
          uniName={profile.uni_name}
          accentColor={accentColor}
          onClose={() => setContactOpen(false)}
        />
      )}

      {/* Report Modal */}
      {reportOpen && profile && (
        <UniReportModal uniSlug={uniSlug} onClose={() => setReportOpen(false)} accentColor={accentColor} />
      )}

      {/* Welfare Report Modal */}
      {welfareReportOpen && profile && (
        <WelfareReportModal uniSlug={uniSlug} onClose={() => setWelfareReportOpen(false)} accentColor={accentColor} />
      )}

      {/* Content */}
      <main>
        {tab === 'home' && <HomeTab profile={profile} teams={teams} events={events} achievements={achievements} accentColor={accentColor} cardColor={cardColor} textColor={textColor} bgColor={bgColor} uniSlug={uniSlug} isAuthenticated={isAuthenticated} userId={user?.user_id} isMember={isMember} />}
        {tab === 'teams' && <TeamsTab teams={teams} accentColor={accentColor} cardColor={cardColor} textColor={textColor} />}
        {tab === 'events' && <EventsTab events={events} uniSlug={uniSlug} accentColor={accentColor} cardColor={cardColor} textColor={textColor} isAuthenticated={isAuthenticated} userId={user?.user_id} isMember={isMember} />}
        {tab === 'articles' && <ArticlesTab articles={articles} uniSlug={uniSlug} accentColor={accentColor} cardColor={cardColor} textColor={textColor} />}
        {tab === 'article' && <ArticleDetailTab article={article} uniSlug={uniSlug} accentColor={accentColor} cardColor={cardColor} textColor={textColor} />}
        {tab === 'members' && <MembersGridTab members={publicMembers} disabled={memberListDisabled} accentColor={accentColor} cardColor={cardColor} textColor={textColor} />}
        {tab === 'committee' && <CommitteeTab uniSlug={uniSlug} accentColor={accentColor} cardColor={cardColor} textColor={textColor} layout={profile.config?.committee_tab_layout || 'grid'} />}
        {tab === 'members-only' && canSeeMembersOnly && <MembersTab profile={profile} sections={internalSections} members={uniMembers} teams={teams} events={events} achievements={achievements} accentColor={accentColor} cardColor={cardColor} textColor={textColor} bgColor={bgColor} uniSlug={uniSlug} />}
        {tab === 'members-only' && !canSeeMembersOnly && (
          <div className="max-w-7xl mx-auto px-4 py-12 text-center" style={{ color: textColor }}>
            <p className="text-lg">{isMember ? 'This section is not available to alumni.' : 'You must be a member of this university to view this page.'}</p>
          </div>
        )}
      </main>
    </div>
  );
};

// ============================================================================
// Home Tab - renders page sections
// ============================================================================
const HomeTab = ({
  profile,
  teams,
  events,
  achievements,
  accentColor,
  cardColor,
  textColor,
  bgColor,
  uniSlug,
  isAuthenticated,
  userId,
  isMember,
}: {
  profile: UniversityProfile;
  teams: PublicTeam[];
  events: PublicEvent[];
  achievements: PublicAchievement[];
  accentColor: string;
  cardColor: string;
  textColor: string;
  bgColor: string;
  uniSlug: string;
  isAuthenticated?: boolean;
  userId?: number;
  isMember?: boolean;
}) => {
  const sections = profile.sections;

  if (sections.length === 0) {
    // Default layout if no sections configured
    return (
      <div>
        <HeroSection
          section={{ section_id: 0, uni_id: profile.uni_id, section_type: 'hero', position: 0, is_visible: true, config: {} }}
          config={profile.config}
          uniName={profile.uni_name}
          logoUrl={profile.logo_url}
          isPremium={profile.is_premium}
        />
        <div className="max-w-7xl mx-auto px-4 py-12 text-center" style={{ color: textColor, opacity: 0.6 }}>
          <p className="text-lg">This page hasn't been set up yet.</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {renderSectionList(sections, profile, teams, events, achievements, accentColor, cardColor, textColor, bgColor, uniSlug, isAuthenticated, userId, isMember)}
    </div>
  );
};

// ---- Helper: render a list of sections with optional sidebar layout ----
function renderSectionList(
  sections: PageSection[],
  profile: UniversityProfile,
  teams: PublicTeam[],
  events: PublicEvent[],
  achievements: PublicAchievement[],
  accentColor: string,
  cardColor: string,
  textColor: string,
  bgColor: string,
  uniSlug: string,
  isAuthenticated?: boolean,
  userId?: number,
  isMember?: boolean,
) {
  // Hero sections are always full-width and rendered first
  const heroSections = sections.filter(s => s.section_type === 'hero');
  const rest = sections.filter(s => s.section_type !== 'hero');

  const isSidebar = (s: PageSection) => (s.config?.col_span as string) === 'sidebar';
  const isLeftSidebar = (s: PageSection) => isSidebar(s) && (s.config?.sidebar_side as string) === 'left';
  const isRightSidebar = (s: PageSection) => isSidebar(s) && (s.config?.sidebar_side as string) !== 'left';

  const mainSections = rest.filter(s => !isSidebar(s));
  const leftSections = rest.filter(isLeftSidebar);
  const rightSections = rest.filter(isRightSidebar);

  const one = (s: PageSection) => renderSection(s, profile, teams, events, achievements, accentColor, cardColor, textColor, bgColor, uniSlug, isAuthenticated, userId, isMember);

  const hasSidebar = leftSections.length > 0 || rightSections.length > 0;

  const leftW = profile.config?.left_sidebar_width ?? 320;
  const rightW = profile.config?.right_sidebar_width ?? 320;

  const sidebarAside = (items: PageSection[], side: 'left' | 'right') => (
    <aside
      className={`uni-sidebar-${side} w-full shrink-0 lg:sticky lg:top-24 self-start py-6 space-y-4 px-4`}
      style={{ [side === 'left' ? 'borderRight' : 'borderLeft']: `1px solid ${accentColor}22` }}
    >
      {items.map(one)}
    </aside>
  );

  // Main content grid: applies col_span to each section
  const mainGrid = (
    <div className="flex-1 min-w-0 overflow-hidden">
      <div className="px-4 sm:px-6 md:px-8" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
        {mainSections.map(s => (
          <div
            key={s.section_id}
            style={{ gridColumn: (s.config?.col_span as string) === 'half' ? 'span 1' : 'span 2' }}
          >
            {one(s)}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <>
      {heroSections.map(one)}
      {hasSidebar ? (
        <>
          <style>{`@media (min-width: 1024px) { .uni-sidebar-left { width: ${leftW}px; } .uni-sidebar-right { width: ${rightW}px; } }`}</style>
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
}

// ---- Helper: render a single section ----
function renderSection(
  section: PageSection,
  profile: UniversityProfile,
  teams: PublicTeam[],
  events: PublicEvent[],
  achievements: PublicAchievement[],
  accentColor: string,
  cardColor: string,
  textColor: string,
  bgColor: string,
  uniSlug: string,
  isAuthenticated?: boolean,
  userId?: number,
  isMember?: boolean,
) {
  switch (section.section_type) {
    case 'hero':
      return (
        <HeroSection
          key={section.section_id}
          section={section}
          config={profile.config}
          uniName={profile.uni_name}
          logoUrl={profile.logo_url}
          isPremium={profile.is_premium}
        />
      );
    case 'teams_grid':
      return <TeamsGridSection key={section.section_id} teams={teams} accentColor={accentColor} cardColor={cardColor} sectionConfig={section.config} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'achievement_list':
      return <AchievementListSection key={section.section_id} achievements={achievements} accentColor={accentColor} cardColor={cardColor} textColor={textColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'events_feed':
      return <EventsFeedSection key={section.section_id} events={events} uniSlug={uniSlug} accentColor={accentColor} isAuthenticated={isAuthenticated} userId={userId} isMember={isMember} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'rich_text':
      return <RichTextSection key={section.section_id} section={section} accentColor={accentColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'custom_image':
      return <CustomImageSection key={section.section_id} section={section} accentColor={accentColor} />;
    case 'discord_widget':
      return <DiscordWidgetSection key={section.section_id} section={section} accentColor={accentColor} bgColor={bgColor} />;
    case 'discord_announcements':
      return <DiscordAnnouncementsSection key={section.section_id} section={section} accentColor={accentColor} uniSlug={uniSlug} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'committee_grid':
      return <CommitteeMembersSection key={section.section_id} section={section} accentColor={accentColor} cardColor={cardColor} uniSlug={uniSlug} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'countdown':
      return <CountdownSection key={section.section_id} section={section} accentColor={accentColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'faq':
      return <FaqSection key={section.section_id} section={section} accentColor={accentColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'alumni':
      return <AlumniSection key={section.section_id} section={section} accentColor={accentColor} cardColor={cardColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'games_showcase':
      return <GamesShowcaseSection key={section.section_id} section={section} accentColor={accentColor} cardColor={cardColor} uniSlug={uniSlug} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'gallery':
      return <GallerySection key={section.section_id} section={section} accentColor={accentColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'video_embed':
      return <VideoEmbedSection key={section.section_id} section={section} accentColor={accentColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'twitch_live':
      return <TwitchLiveSection key={section.section_id} section={section} accentColor={accentColor} cardColor={cardColor} />;
    case 'youtube_live':
      return <YouTubeLiveSection key={section.section_id} section={section} accentColor={accentColor} cardColor={cardColor} />;
    case 'social_wall':
      return null;
    case 'custom_html':
      return <CustomHtmlSection key={section.section_id} section={section} accentColor={accentColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'trophy_cabinet':
      return <TrophyCabinetSection key={section.section_id} section={section} achievements={achievements} accentColor={accentColor} cardColor={cardColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    case 'match_results':
      return <MatchResultsSection key={section.section_id} section={section} uniSlug={uniSlug} accentColor={accentColor} cardColor={cardColor} subtitleStyle={profile.config?.subtitle_style} isPremium={profile.is_premium} />;
    default:
      return null;
  }
}

// ============================================================================
// Committee Tab
// ============================================================================
const CommitteeTabAvatar = ({ src, name, accentColor }: { src: string | null; name: string; accentColor: string }) => {
  const initials = name.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase();
  if (src) return <img src={src} alt={name} className="w-14 h-14 rounded-full object-cover shrink-0" style={{ outline: `2px solid ${accentColor}33` }} />;
  return (
    <div className="w-14 h-14 rounded-full shrink-0 flex items-center justify-center text-sm font-bold"
      style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
      {initials || '?'}
    </div>
  );
};

type CommitteeRoleGroup = { roleId: number; roleName: string; members: PublicCommitteeMember[] };
function groupCommitteeByRole(members: PublicCommitteeMember[]): CommitteeRoleGroup[] {
  const grouped: CommitteeRoleGroup[] = [];
  for (const m of members) {
    const existing = grouped.find(g => g.roleId === m.role_id);
    if (existing) existing.members.push(m);
    else grouped.push({ roleId: m.role_id, roleName: m.role_name, members: [m] });
  }
  return grouped;
}

const CommitteeTab = ({
  uniSlug,
  accentColor,
  cardColor,
  textColor,
  layout = 'grid',
}: {
  uniSlug: string;
  accentColor: string;
  cardColor: string;
  textColor: string;
  layout?: string;
}) => {
  const [currentMembers, setCurrentMembers] = useState<PublicCommitteeMember[]>([]);
  const [currentYear, setCurrentYear] = useState<CommitteeYearPublic | null>(null);
  const [pastYears, setPastYears] = useState<CommitteeYearPublic[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedPastYears, setExpandedPastYears] = useState<Set<number>>(new Set());

  useEffect(() => {
    publicService.getUniversityCommittee(uniSlug)
      .then(d => {
        if (d) {
          setCurrentMembers(d.committee ?? []);
          setCurrentYear(d.current_year ?? null);
          setPastYears(d.past_years ?? []);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [uniSlug]);

  const togglePastYear = (yearId: number) => {
    setExpandedPastYears(prev => {
      const next = new Set(prev);
      if (next.has(yearId)) next.delete(yearId); else next.add(yearId);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-8 w-48 rounded mb-8 animate-pulse" style={{ backgroundColor: `${accentColor}22` }} />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="rounded-xl p-5 animate-pulse" style={{ backgroundColor: cardColor }}>
              <div className="w-14 h-14 rounded-full mx-auto mb-3" style={{ backgroundColor: `${accentColor}22` }} />
              <div className="h-3 w-20 rounded mx-auto" style={{ backgroundColor: `${accentColor}22` }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const grouped = groupCommitteeByRole(currentMembers);

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <div className="flex flex-wrap items-center gap-3 mb-8">
        <h1 className="text-3xl font-bold" style={{ color: textColor }}>Committee</h1>
        {currentYear && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full"
            style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
            {currentYear.year_label}
          </span>
        )}
      </div>

      {currentMembers.length === 0 && pastYears.length === 0 && (
        <p className="text-center py-12" style={{ color: textColor, opacity: 0.5 }}>No committee members listed yet.</p>
      )}

      {/* Current committee */}
      {layout === 'list' ? (
        grouped.map(group => (
          <div key={group.roleId} className="mb-8">
            <h3 className="text-sm font-semibold uppercase tracking-widest mb-3" style={{ color: accentColor }}>
              {group.roleName}
            </h3>
            <div className="space-y-2">
              {group.members.map(member => {
                const row = (
                  <div
                    className="flex items-center gap-3 p-3 rounded-xl border transition-all duration-150 hover:opacity-80"
                    style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
                  >
                    <CommitteeTabAvatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: textColor }}>{member.display_name}</p>
                      {member.custom_description && (
                        <p className="text-xs italic mt-0.5 line-clamp-2" style={{ color: `${accentColor}99` }}>"{member.custom_description}"</p>
                      )}
                    </div>
                  </div>
                );
                return member.username ? (
                  <Link key={`${member.user_id}-${member.role_id}`} to={`/user/${member.username}`} className="block">{row}</Link>
                ) : (
                  <div key={`${member.user_id}-${member.role_id}`}>{row}</div>
                );
              })}
            </div>
          </div>
        ))
      ) : layout === 'cards_with_role' ? (
        <div className="flex flex-wrap gap-4 mb-10">
          {grouped.flatMap(g => g.members.map(m => ({ ...m, roleName: g.roleName }))).map(member => {
            const card = (
              <div
                className="rounded-xl p-4 flex flex-col items-center text-center border transition-all duration-200 hover:scale-105"
                style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
              >
                <CommitteeTabAvatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} />
                <span className="mt-2 text-xs font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
                  {member.roleName}
                </span>
                <p className="mt-1.5 text-sm font-semibold truncate w-full" style={{ color: textColor }}>{member.display_name}</p>
                {member.custom_description && (
                  <p className="mt-1 text-xs leading-relaxed italic" style={{ color: `${accentColor}99` }}>"{member.custom_description}"</p>
                )}
              </div>
            );
            return member.username ? (
              <Link key={`${member.user_id}-${member.role_id}`} to={`/user/${member.username}`} className="block w-[calc(50%-0.5rem)] sm:w-36 md:w-40">{card}</Link>
            ) : (
              <div key={`${member.user_id}-${member.role_id}`} className="w-[calc(50%-0.5rem)] sm:w-36 md:w-40">{card}</div>
            );
          })}
        </div>
      ) : (
        grouped.map(group => (
          <div key={group.roleId} className="mb-10">
            <h3 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: accentColor }}>
              {group.roleName}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {group.members.map(member => {
                const card = (
                  <div className="rounded-xl p-5 flex flex-col items-center text-center border transition-all duration-200 hover:scale-105"
                    style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}>
                    <CommitteeTabAvatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} />
                    <p className="mt-3 text-sm font-semibold truncate w-full" style={{ color: textColor }}>{member.display_name}</p>
                    {member.custom_description && (
                      <p className="mt-1 text-xs leading-relaxed italic" style={{ color: `${accentColor}99` }}>
                        "{member.custom_description}"
                      </p>
                    )}
                  </div>
                );
                return member.username ? (
                  <Link key={`${member.user_id}-${member.role_id}`} to={`/user/${member.username}`} className="block">{card}</Link>
                ) : (
                  <div key={`${member.user_id}-${member.role_id}`}>{card}</div>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* Past committees */}
      {pastYears.length > 0 && (
        <div className="mt-10 space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: textColor, opacity: 0.5 }}>
            Past Committees
          </h3>
          {pastYears.map(year => {
            const isOpen = expandedPastYears.has(year.year_id);
            const pastGrouped = groupCommitteeByRole(year.members ?? []);
            return (
              <div key={year.year_id} className="rounded-xl border overflow-hidden" style={{ borderColor: `${accentColor}22` }}>
                <button
                  onClick={() => togglePastYear(year.year_id)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left transition-colors"
                  style={{ backgroundColor: `${accentColor}0d` }}
                  onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${accentColor}1a`; }}
                  onMouseLeave={e => { e.currentTarget.style.backgroundColor = `${accentColor}0d`; }}
                >
                  <span className="font-semibold" style={{ color: textColor }}>{year.year_label} Committee</span>
                  <div className="flex items-center gap-3">
                    {year.members && year.members.length > 0 && (
                      <span className="text-xs" style={{ color: accentColor }}>{year.members.length} {year.members.length === 1 ? 'member' : 'members'}</span>
                    )}
                    <svg className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: accentColor }}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </button>
                {isOpen && (
                  <div className="px-5 py-5" style={{ backgroundColor: `${accentColor}08` }}>
                    {pastGrouped.length > 0 ? (
                      layout === 'list' ? (
                        pastGrouped.map(group => (
                          <div key={group.roleId} className="mb-6">
                            <h4 className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: accentColor }}>{group.roleName}</h4>
                            <div className="space-y-2">
                              {group.members.map(member => (
                                <div key={`${member.user_id}-${member.role_id}`}
                                  className="flex items-center gap-3 p-3 rounded-xl border"
                                  style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}>
                                  <CommitteeTabAvatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} />
                                  <p className="text-sm font-semibold truncate flex-1" style={{ color: textColor }}>{member.display_name}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))
                      ) : layout === 'cards_with_role' ? (
                        <div className="flex flex-wrap gap-3">
                          {pastGrouped.flatMap(g => g.members.map(m => ({ ...m, roleName: g.roleName }))).map(member => (
                            <div key={`${member.user_id}-${member.role_id}`}
                              className="w-[calc(50%-0.375rem)] sm:w-32 rounded-xl p-3 flex flex-col items-center text-center border"
                              style={{ backgroundColor: cardColor, borderColor: `${accentColor}18` }}>
                              <CommitteeTabAvatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} />
                              <span className="mt-1.5 text-xs font-semibold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>{member.roleName}</span>
                              <p className="mt-1 text-xs font-semibold truncate w-full" style={{ color: textColor }}>{member.display_name}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        pastGrouped.map(group => (
                          <div key={group.roleId} className="mb-8">
                            <h4 className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: accentColor }}>{group.roleName}</h4>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                              {group.members.map(member => (
                                <div key={`${member.user_id}-${member.role_id}`}
                                  className="rounded-xl p-4 flex flex-col items-center text-center border"
                                  style={{ backgroundColor: cardColor, borderColor: `${accentColor}18` }}>
                                  <CommitteeTabAvatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} />
                                  <p className="mt-2 text-xs font-semibold truncate w-full" style={{ color: textColor }}>{member.display_name}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))
                      )
                    ) : (
                      <p className="text-sm" style={{ color: textColor, opacity: 0.4 }}>No member data for this year.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Public Members Grid Tab - visible to all users
// ============================================================================
const MembersGridTab = ({
  members,
  disabled,
  accentColor,
  cardColor,
  textColor,
}: {
  members: { username: string; display_name: string; avatar_url: string | null }[];
  disabled: boolean;
  accentColor: string;
  cardColor: string;
  textColor: string;
}) => (
  <div className="max-w-7xl mx-auto px-4 py-8">
    <h2 className="text-xl font-bold mb-1" style={{ color: textColor }}>Society Members</h2>
    {disabled ? (
      <p className="text-sm opacity-60 mt-4" style={{ color: textColor }}>
        The member list is not publicly available for this university.
      </p>
    ) : members.length === 0 ? (
      <p className="text-sm opacity-60 mt-4" style={{ color: textColor }}>No members to display.</p>
    ) : (
      <>
        <p className="text-sm mb-6 opacity-60" style={{ color: textColor }}>{members.length} member{members.length !== 1 ? 's' : ''}</p>
        <div className="max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {members.map((m) => (
              <Link
                key={m.username}
                to={`/user/${m.username}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-2 p-3 rounded-xl transition-opacity hover:opacity-80 text-center"
                style={{ backgroundColor: cardColor, border: `1px solid ${accentColor}22` }}
              >
                {m.avatar_url ? (
                  <img src={m.avatar_url} alt={m.display_name} className="w-12 h-12 rounded-full object-cover" />
                ) : (
                  <div className="w-12 h-12 rounded-full flex items-center justify-center text-base font-bold"
                    style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
                    {m.display_name[0]?.toUpperCase()}
                  </div>
                )}
                <p className="text-xs font-medium truncate w-full" style={{ color: textColor }}>{m.display_name}</p>
              </Link>
            ))}
          </div>
        </div>
      </>
    )}
  </div>
);

// ============================================================================
// Members Tab - internal sections + members directory (visible only to uni members)
// ============================================================================
const MembersTab = ({
  profile,
  sections,
  members,
  teams,
  events,
  achievements,
  accentColor,
  cardColor,
  textColor,
  bgColor,
  uniSlug,
}: {
  profile: UniversityProfile;
  sections: PageSection[];
  members: { username: string; display_name: string; avatar_url: string | null }[];
  teams: PublicTeam[];
  events: PublicEvent[];
  achievements: PublicAchievement[];
  accentColor: string;
  cardColor: string;
  textColor: string;
  bgColor: string;
  uniSlug: string;
}) => (
  <div>
    <div className="max-w-7xl mx-auto px-4 pt-8 pb-2 flex items-center gap-2">
      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: accentColor }}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
      <span className="text-sm font-semibold" style={{ color: accentColor }}>Members Only</span>
      <span className="text-xs px-2 py-0.5 rounded-full ml-1" style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
        Only you can see this
      </span>
    </div>

    {sections.length === 0 ? (
      <div className="max-w-7xl mx-auto px-4 py-12 text-center" style={{ color: textColor, opacity: 0.5 }}>
        <p>No members-only content has been added yet.</p>
      </div>
    ) : (
      <div>
        {renderSectionList(sections, profile, teams, events, achievements, accentColor, cardColor, textColor, bgColor, uniSlug, undefined, undefined, true)}
      </div>
    )}
  </div>
);

// ============================================================================
// Teams Tab
// ============================================================================
const TeamsTab = ({ teams, accentColor, cardColor, textColor }: { teams: PublicTeam[]; accentColor: string; cardColor: string; textColor: string }) => {
  const [filter, setFilter] = useState<'all' | 'student' | 'alumni'>('all');
  const [showInactive, setShowInactive] = useState(false);
  const filtered = teams.filter((t) =>
    filter === 'all' ? true : t.team_type === filter
  );
  const activeFiltered = filtered.filter(t => t.is_active !== false);
  const inactiveFiltered = filtered.filter(t => t.is_active === false);
  const displayTeams = showInactive ? filtered : activeFiltered;
  const grouped = displayTeams.reduce<Record<string, PublicTeam[]>>((acc, t) => {
    if (!acc[t.game_name]) acc[t.game_name] = [];
    acc[t.game_name].push(t);
    return acc;
  }, {});

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="flex items-center justify-between mb-8 flex-wrap gap-3">
        <h1 className="text-3xl font-bold" style={{ color: textColor }}>Teams</h1>
        <div className="flex gap-2">
          {(['all', 'student', 'alumni'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors capitalize"
              style={filter === f ? { backgroundColor: `${accentColor}22`, color: accentColor } : { color: textColor, opacity: 0.6 }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      {activeFiltered.length === 0 && inactiveFiltered.length === 0 && (
        <p className="text-center py-12" style={{ color: textColor, opacity: 0.6 }}>No teams found.</p>
      )}
      {activeFiltered.length === 0 && inactiveFiltered.length > 0 && !showInactive && (
        <p className="py-4" style={{ color: textColor, opacity: 0.5 }}>No active teams at the moment.</p>
      )}
      {Object.entries(grouped).length > 0 && (
        Object.entries(grouped).map(([gameName, gameTeams]) => (
          <div key={gameName} className="mb-10">
            <h3 className="text-xl font-semibold mb-4 flex items-center gap-2" style={{ color: accentColor }}>
              {gameTeams[0]?.game_image_url && (
                <img src={gameTeams[0].game_image_url} alt={gameName} className="w-6 h-6 object-contain" />
              )}
              {gameName}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gameTeams.map((team) => (
                <div
                  key={team.team_id}
                  className="rounded-xl border overflow-hidden flex flex-col"
                  style={{ backgroundColor: cardColor, borderColor: `${accentColor}33` }}
                >
                  {/* Card header */}
                  <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b"
                    style={{ borderColor: `${accentColor}1a` }}>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-base leading-tight" style={{ color: textColor }}>
                        <TeamHoverCard teamId={team.team_id}>{team.team_name}</TeamHoverCard>
                      </h4>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {team.team_rating && (
                          <span className="text-xs px-1.5 py-0.5 rounded-full font-medium"
                            style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
                            {team.team_rating}
                          </span>
                        )}
                        {team.team_type === 'alumni' && (
                          <span className="text-xs px-1.5 py-0.5 rounded-full"
                            style={{ backgroundColor: '#64748b22', color: textColor, opacity: 0.7 }}>
                            Alumni
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Roster */}
                  <div className="px-5 py-2 flex-1">
                    {team.members && team.members.length > 0 ? (
                      <div>
                        {team.members.map((m, i) => (
                          <div key={m.user_id}
                            className="flex items-center gap-2.5 py-1.5"
                            style={i > 0 ? { borderTop: '1px solid rgba(255,255,255,0.05)' } : undefined}>
                            {m.avatar_url ? (
                              <img src={m.avatar_url} alt={m.display_name}
                                className="w-7 h-7 rounded-full object-cover shrink-0"
                                style={{ border: m.is_captain ? `1.5px solid ${accentColor}` : '1.5px solid rgba(255,255,255,0.1)' }} />
                            ) : (
                              <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                                style={{
                                  backgroundColor: `${accentColor}22`, color: accentColor,
                                  border: m.is_captain ? `1.5px solid ${accentColor}` : '1.5px solid rgba(255,255,255,0.1)',
                                }}>
                                {m.display_name[0]?.toUpperCase()}
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              {m.username ? (
                                <UserHoverCard username={m.username}>
                                  <span className="text-sm font-medium truncate block" style={{ color: textColor }}>
                                    {m.display_name}
                                  </span>
                                </UserHoverCard>
                              ) : (
                                <span className="text-sm font-medium truncate block" style={{ color: textColor }}>
                                  {m.display_name}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {m.is_captain && (
                                <span className="text-xs px-1.5 py-0.5 rounded font-semibold"
                                  style={{ backgroundColor: `${accentColor}25`, color: accentColor }}>
                                  Captain
                                </span>
                              )}
                              {m.player_role && !m.is_captain && (
                                <span className="text-xs px-1.5 py-0.5 rounded"
                                  style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: textColor, opacity: 0.6 }}>
                                  {m.player_role}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs py-3" style={{ color: textColor, opacity: 0.4 }}>No roster listed</p>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="px-5 py-2.5 border-t flex items-center justify-between"
                    style={{ borderColor: `${accentColor}1a` }}>
                    <span className="text-xs" style={{ color: textColor, opacity: 0.45 }}>
                      {Number(team.member_count)} {Number(team.member_count) === 1 ? 'member' : 'members'}
                    </span>
                    <Link to={`/team/${team.team_id}`}
                      className="text-xs font-medium hover:underline underline-offset-2"
                      style={{ color: accentColor }}>
                      View Team →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
      {inactiveFiltered.length > 0 && (
        <div className="mt-6">
          <button
            onClick={() => setShowInactive(prev => !prev)}
            className="text-sm font-medium transition-colors px-3 py-1 rounded-full border"
            style={{
              color: '#64748b',
              borderColor: '#64748b33',
              backgroundColor: showInactive ? '#64748b18' : 'transparent',
            }}
          >
            {showInactive ? 'Hide inactive teams' : `Show inactive teams (${inactiveFiltered.length})`}
          </button>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Events Tab
// ============================================================================
const EventsTab = ({ events, uniSlug, accentColor, isAuthenticated, userId, isMember }: { events: PublicEvent[]; uniSlug: string; accentColor: string; cardColor: string; textColor: string; isAuthenticated?: boolean; userId?: number; isMember?: boolean }) => (
  <EventsFeedSection events={events} uniSlug={uniSlug} accentColor={accentColor} isAuthenticated={isAuthenticated} userId={userId} isMember={isMember} />
);

// ============================================================================
// Articles Tab
// ============================================================================
const ArticlesTab = ({ articles, uniSlug, accentColor, cardColor, textColor }: { articles: ArticleSummary[]; uniSlug: string; accentColor: string; cardColor: string; textColor: string }) => (
  <div className="max-w-7xl mx-auto px-4 py-12">
    <h1 className="text-3xl font-bold mb-8" style={{ color: textColor }}>Articles</h1>
    {articles.length === 0 ? (
      <p className="text-center py-12" style={{ color: textColor, opacity: 0.6 }}>No articles published yet.</p>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {articles.map((a) => (
          <Link
            key={a.article_id}
            to={`/university/${uniSlug}/articles/${a.slug}`}
            className="group rounded-xl overflow-hidden border transition-all hover:scale-[1.02]"
            style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
          >
            {a.cover_image_url && (
              <img src={a.cover_image_url} alt={a.title} className="w-full h-40 object-cover" />
            )}
            <div className="p-5">
              <h3 className="font-bold text-lg mb-2 line-clamp-2" style={{ color: textColor }}>{a.title}</h3>
              <div className="flex items-center justify-between text-xs" style={{ color: textColor, opacity: 0.6 }}>
                {a.author_name && <span>By {a.author_name}</span>}
                {a.published_at && <span>{formatDate(a.published_at)}</span>}
              </div>
            </div>
          </Link>
        ))}
      </div>
    )}
  </div>
);

// ============================================================================
// Article Detail Tab
// ============================================================================
const ArticleDetailTab = ({ article, uniSlug, accentColor, textColor }: { article: ArticleFull | null; uniSlug: string; accentColor: string; cardColor?: string; textColor: string }) => {
  const navigate = useNavigate();
  if (!article) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center" style={{ color: textColor, opacity: 0.6 }}>
        <p>Article not found.</p>
        <button onClick={() => navigate(`/university/${uniSlug}/articles`)} className="mt-4 text-sm hover:underline" style={{ color: accentColor }}>
          ← Back to Articles
        </button>
      </div>
    );
  }
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <button
        onClick={() => navigate(`/university/${uniSlug}/articles`)}
        className="text-sm mb-6 flex items-center gap-1 hover:underline"
        style={{ color: accentColor }}
      >
        ← Back to Articles
      </button>
      {article.cover_image_url && (
        <img src={article.cover_image_url} alt={article.title} className="w-full rounded-xl mb-8 object-cover max-h-96" />
      )}
      <h1 className="text-4xl font-extrabold mb-4" style={{ color: textColor }}>{article.title}</h1>
      <div className="flex items-center gap-4 text-sm mb-8 pb-6 border-b" style={{ color: textColor, opacity: 0.6, borderColor: `${textColor}22` }}>
        {article.author_name && <span>By {article.author_name}</span>}
        {article.published_at && <span>{formatDate(article.published_at)}</span>}
      </div>
      {article.content && (
        <div
          className="prose prose-lg max-w-none
            prose-headings:font-bold
            prose-a:underline
            prose-code:rounded prose-code:px-1 prose-code:py-0.5
            prose-pre:rounded-xl prose-pre:overflow-x-auto"
          style={{
            '--tw-prose-body': textColor,
            '--tw-prose-headings': textColor,
            '--tw-prose-lead': textColor,
            '--tw-prose-links': accentColor,
            '--tw-prose-bold': textColor,
            '--tw-prose-counters': textColor,
            '--tw-prose-bullets': textColor,
            '--tw-prose-hr': `${textColor}33`,
            '--tw-prose-quotes': textColor,
            '--tw-prose-quote-borders': accentColor,
            '--tw-prose-captions': `${textColor}99`,
            '--tw-prose-code': textColor,
            '--tw-prose-pre-code': textColor,
            '--tw-prose-pre-bg': 'rgba(0,0,0,0.4)',
            '--tw-prose-th-borders': `${textColor}44`,
            '--tw-prose-td-borders': `${textColor}22`,
          } as React.CSSProperties}
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{article.content}</ReactMarkdown>
        </div>
      )}
    </div>
  );
};

export default UniversityProfilePage;
