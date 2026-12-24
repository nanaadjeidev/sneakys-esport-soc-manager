import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';
import * as committeePageService from '../../services/committeePageService';
import * as templatesService from '../../services/templatesService';
import CreateTrialModal from './CreateTrialModal';
import CreateDemoModal from './CreateDemoModal';
import EditTrialModal from './EditTrialModal';
import TrialSignupsList from './TrialSignupsList';
import { CreateTemplateModal } from '../templates';
import type { DemoTrialSummary } from '../../services/committeeService';

interface TrialsManagementProps {
  uniId: number;
  selectedRoleId?: number | null;
  initialTemplate?: any;
  onInitialTemplateConsumed?: () => void;
}

interface Trial {
  trial_session_id: number;
  game_id: number;
  game_name: string;
  url_slug: string;
  title: string;
  description: string;
  status: string;
  max_signups: number | null;
  signup_deadline: string | null;
  created_at: string;
  started_at: string | null;
  closed_at: string | null;
  signup_count: number;
  pending_count: number;
  accepted_count: number;
  rejected_count: number;
  can_manage: boolean;
}

const TrialsManagement: React.FC<TrialsManagementProps> = ({ uniId, initialTemplate, onInitialTemplateConsumed }) => {
  const navigate = useNavigate();
  const [trials, setTrials] = useState<Trial[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [showCreateTemplateModal, setShowCreateTemplateModal] = useState(false);
  const [demoTrials, setDemoTrials] = useState<DemoTrialSummary[]>([]);
  const [templateGames, setTemplateGames] = useState<any[]>([]);
  const [editingTrialId, setEditingTrialId] = useState<number | null>(null);
  const [copiedTrialId, setCopiedTrialId] = useState<number | null>(null);
  const [viewingTrialId, setViewingTrialId] = useState<number | null>(null);
  const [deletingTrialId, setDeletingTrialId] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [uniIsPremium, setUniIsPremium] = useState(false);

  useEffect(() => {
    fetchTrials();
    committeePageService.getPageConfig(uniId)
      .then(d => { if ((d as any)?.is_premium) setUniIsPremium(true); })
      .catch(() => {});
    committeeService.getDemoTrials(uniId)
      .then(d => setDemoTrials(d.demos || []))
      .catch(() => {});
  }, [uniId]);

  useEffect(() => {
    if (initialTemplate) {
      setShowCreateModal(true);
    }
  }, [initialTemplate]);

  const fetchDemoTrials = () => {
    committeeService.getDemoTrials(uniId)
      .then(d => setDemoTrials(d.demos || []))
      .catch(() => {});
  };

  // If viewing a specific trial's signups, show that view
  if (viewingTrialId) {
    return (
      <TrialSignupsList
        uniId={uniId}
        trialSessionId={viewingTrialId}
        onBack={() => setViewingTrialId(null)}
        uniIsPremium={uniIsPremium}
      />
    );
  }

  const fetchTrials = async () => {
    try {
      const data = await committeeService.getTrials(uniId);
      setTrials(data.trials as unknown as Trial[]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      open: { bg: '#10b981', text: '#ffffff' },
      in_progress: { bg: '#f59e0b', text: '#ffffff' },
      closed: { bg: '#6b7280', text: '#ffffff' },
    };

    const statusText = {
      open: 'Open',
      in_progress: 'In Progress',
      closed: 'Closed',
    };

    const color = colors[status as keyof typeof colors] || colors.closed;

    return (
      <span
        className="px-3 py-1 rounded-full text-sm font-medium"
        style={{ backgroundColor: color.bg, color: color.text }}
      >
        {statusText[status as keyof typeof statusText] || status}
      </span>
    );
  };

  const handleCopyLink = async (trial: Trial) => {
    const publicUrl = `/university/${trial.url_slug}/${trial.game_name.toLowerCase().replace(/\s+/g, '-')}/trials`;
    const fullUrl = `${window.location.origin}${publicUrl}`;

    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedTrialId(trial.trial_session_id);
      setTimeout(() => setCopiedTrialId(null), 2000);
    } catch {
      // Non-critical clipboard error
    }
  };

  const handleDeleteClick = (trialId: number) => {
    setDeletingTrialId(trialId);
    setShowDeleteConfirm(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingTrialId) return;

    try {
      await committeeService.deleteTrial(uniId, deletingTrialId);
      await fetchTrials();
      fetchDemoTrials();
      setShowDeleteConfirm(false);
      setDeletingTrialId(null);
      setDeleteError(null);
    } catch (err: any) {
      setDeleteError(err.message ?? 'Failed to delete trial. Please try again.');
    }
  };

  const handleDeleteCancel = () => {
    setShowDeleteConfirm(false);
    setDeletingTrialId(null);
    setDeleteError(null);
  };

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
        <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading trials...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p style={{ color: '#ef4444' }}>{error}</p>
      </div>
    );
  }

  const activeTrials = trials.filter(t => t.status !== 'closed');
  const closedTrials = trials.filter(t => t.status === 'closed');

  return (
    <div>
      {/* Mobile warning banner */}
      <div className="mb-4 md:hidden p-3 rounded-lg flex items-start gap-3" style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)' }}>
        <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" stroke="rgb(245,158,11)" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <div>
          <p className="text-sm font-semibold" style={{ color: 'rgb(245,158,11)' }}>Desktop recommended for running trials</p>
          <p className="text-xs mt-0.5" style={{ color: 'rgba(245,158,11,0.8)' }}>
            The trial organiser works on mobile but is significantly easier to use on a larger screen. You may find some controls harder to reach and the layout more cramped. Use desktop if possible.
          </p>
        </div>
      </div>

      {/* Header Actions */}
      <div className="mb-6 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <p style={{ color: homeTheme.text.secondary }}>
          Manage trial sign-ups for your competitive teams
        </p>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => setShowDemoModal(true)}
            className="flex-1 sm:flex-none px-4 py-2 rounded-lg font-medium transition-colors text-sm"
            style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary, border: `1px solid ${homeTheme.accents.secondary}44` }}
          >
            Create Demo Session
          </button>
          <button
            onClick={async () => {
              if (templateGames.length === 0) {
                try { const d = await templatesService.getTemplateGames(); setTemplateGames((d.games || []).map(g => ({ ...g, image_url: g.game_image_url }))); } catch {}
              }
              setShowCreateTemplateModal(true);
            }}
            className="flex-1 sm:flex-none px-4 py-2 rounded-lg font-medium transition-colors text-sm"
            style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary, border: `1px solid ${homeTheme.accents.primary}44` }}
          >
            + Create Template
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex-1 sm:flex-none px-4 py-2 rounded-lg font-medium transition-colors text-sm"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            + Create New Trial
          </button>
        </div>
      </div>

      {/* Demo Sessions */}
      {demoTrials.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>Demo Sessions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {demoTrials.map(demo => (
              <div
                key={demo.trial_session_id}
                className="rounded-xl border p-5"
                style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.secondary}33` }}
              >
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <h3 className="text-base font-bold" style={{ color: homeTheme.text.primary }}>{demo.title}</h3>
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold" style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary }}>DEMO</span>
                    </div>
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>{demo.game_name} &bull; {demo.player_count} players</p>
                  </div>
                  <span className="px-2 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: demo.status === 'in_progress' ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)', color: demo.status === 'in_progress' ? '#f59e0b' : '#10b981' }}>
                    {demo.status === 'in_progress' ? 'In Progress' : 'Open'}
                  </span>
                </div>
                {demo.demo_expires_at && (
                  <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>
                    Expires {new Date(demo.demo_expires_at).toLocaleString()}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => navigate(`/committee/${uniId}/trials/${demo.trial_session_id}/${demo.status === 'in_progress' ? 'organise' : 'pre-trial'}`)}
                    className="flex-1 py-2 rounded-lg text-sm font-medium transition-colors"
                    style={{ backgroundColor: homeTheme.accents.secondary, color: 'white' }}
                  >
                    {demo.status === 'in_progress' ? 'Continue' : 'Set Up'}
                  </button>
                  <button
                    onClick={() => {
                      const url = `${window.location.origin}/committee/${uniId}/trials/${demo.trial_session_id}/pre-trial`;
                      navigator.clipboard.writeText(url).then(() => {
                        setCopiedTrialId(demo.trial_session_id);
                        setTimeout(() => setCopiedTrialId(null), 2000);
                      }).catch(() => {});
                    }}
                    className="px-3 py-2 rounded-lg text-sm transition-colors"
                    style={{ backgroundColor: copiedTrialId === demo.trial_session_id ? 'rgba(16,185,129,0.15)' : `${homeTheme.accents.primary}15`, color: copiedTrialId === demo.trial_session_id ? '#10b981' : homeTheme.text.secondary }}
                    title="Copy link for other committee members"
                  >
                    {copiedTrialId === demo.trial_session_id ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                      </svg>
                    )}
                  </button>
                  <button
                    onClick={() => { setDeletingTrialId(demo.trial_session_id); setShowDeleteConfirm(true); }}
                    className="px-3 py-2 rounded-lg text-sm transition-colors"
                    style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#dc2626' }}
                    title="Delete demo session"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Trials */}
      {activeTrials.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
            Active Trials
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeTrials.map((trial) => (
              <div
                key={trial.trial_session_id}
                className="rounded-xl border p-6"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                      {trial.title}
                    </h3>
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                      {trial.game_name}
                    </p>
                  </div>
                  {getStatusBadge(trial.status)}
                </div>

                {trial.description && (
                  <p className="text-sm mb-4" style={{ color: homeTheme.text.secondary }}>
                    {trial.description}
                  </p>
                )}

                {/* Stats */}
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <p className="text-2xl font-bold" style={{ color: homeTheme.accents.primary }}>
                      {trial.signup_count}
                    </p>
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                      Total Signups
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold" style={{ color: '#f59e0b' }}>
                      {trial.pending_count}
                    </p>
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                      Pending Review
                    </p>
                  </div>
                </div>

                {trial.signup_deadline && (
                  <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
                    Deadline: {new Date(trial.signup_deadline).toLocaleDateString()}
                  </p>
                )}

                {/* Actions */}
                {trial.can_manage && (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button
                        onClick={() => setViewingTrialId(trial.trial_session_id)}
                        className="flex-1 px-4 py-2 rounded-lg font-medium border transition-colors"
                        style={{
                          borderColor: homeTheme.accents.primary,
                          color: homeTheme.accents.primary,
                        }}
                      >
                        View Signups ({trial.signup_count})
                      </button>
                      <button
                        onClick={() => setEditingTrialId(trial.trial_session_id)}
                        className="px-4 py-2 rounded-lg font-medium border transition-colors"
                        style={{
                          borderColor: `${homeTheme.accents.primary}55`,
                          color: homeTheme.text.secondary,
                        }}
                        title="Edit trial settings"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      {trial.status === 'in_progress' && (
                        <button
                          onClick={() => navigate(`/committee/${uniId}/trials/${trial.trial_session_id}/organise`)}
                          className="px-4 py-2 rounded-lg font-medium transition-colors"
                          style={{
                            backgroundColor: homeTheme.accents.primary,
                            color: 'white',
                          }}
                        >
                          Organise
                        </button>
                      )}
                      <button
                        onClick={() => handleCopyLink(trial)}
                        className="px-4 py-2 rounded-lg font-medium transition-colors"
                        style={{
                          backgroundColor: copiedTrialId === trial.trial_session_id ? '#10b981' : `${homeTheme.accents.primary}22`,
                          color: copiedTrialId === trial.trial_session_id ? 'white' : homeTheme.accents.primary,
                        }}
                        title="Copy signup link"
                      >
                        {copiedTrialId === trial.trial_session_id ? (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                        )}
                      </button>
                    </div>
                    <button
                      onClick={() => handleDeleteClick(trial.trial_session_id)}
                      className="w-full px-4 py-2 rounded-lg font-medium transition-colors hover:opacity-80"
                      style={{
                        backgroundColor: '#fee2e2',
                        color: '#dc2626',
                      }}
                    >
                      Delete Trial
                    </button>
                  </div>
                )}

                {!trial.can_manage && (
                  <p className="text-sm text-center p-2 rounded" style={{
                    backgroundColor: `${homeTheme.accents.primary}11`,
                    color: homeTheme.text.muted
                  }}>
                    You don't have permission to manage this trial
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Closed Trials */}
      {closedTrials.length > 0 && (
        <div>
          <h2 className="text-xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
            Closed Trials
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {closedTrials.map((trial) => (
              <div
                key={trial.trial_session_id}
                className="rounded-xl border p-6 opacity-75"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                      {trial.title}
                    </h3>
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                      {trial.game_name}
                    </p>
                  </div>
                  {getStatusBadge(trial.status)}
                </div>

                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="font-bold" style={{ color: homeTheme.text.primary }}>
                      {trial.signup_count}
                    </p>
                    <p style={{ color: homeTheme.text.muted }}>Total</p>
                  </div>
                  <div>
                    <p className="font-bold" style={{ color: '#10b981' }}>
                      {trial.accepted_count}
                    </p>
                    <p style={{ color: homeTheme.text.muted }}>Accepted</p>
                  </div>
                  <div>
                    <p className="font-bold" style={{ color: '#ef4444' }}>
                      {trial.rejected_count}
                    </p>
                    <p style={{ color: homeTheme.text.muted }}>Rejected</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {trials.length === 0 && (
        <div className="text-center py-12">
          <svg
            className="mx-auto h-12 w-12 mb-4"
            style={{ color: homeTheme.text.muted }}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
            />
          </svg>
          <h3 className="text-xl font-semibold mb-2" style={{ color: homeTheme.text.primary }}>
            No Trials Yet
          </h3>
          <p className="mb-6" style={{ color: homeTheme.text.secondary }}>
            Create your first trial to start recruiting new players for your teams
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-6 py-2 rounded-lg font-medium transition-colors"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            Create Your First Trial
          </button>
        </div>
      )}

      {/* Create Template Modal */}
      <CreateTemplateModal
        isOpen={showCreateTemplateModal}
        onClose={() => setShowCreateTemplateModal(false)}
        onSubmit={async (data) => {
          await templatesService.createTemplate(data as any);
          setShowCreateTemplateModal(false);
        }}
        games={templateGames}
      />

      {/* Create Demo Modal */}
      <CreateDemoModal
        isOpen={showDemoModal}
        onClose={() => setShowDemoModal(false)}
        uniId={uniId}
        onDemoCreated={(sessionId) => {
          fetchDemoTrials();
          navigate(`/committee/${uniId}/trials/${sessionId}/pre-trial`);
        }}
      />

      {/* Create Trial Modal */}
      <CreateTrialModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        uniId={uniId}
        onTrialCreated={fetchTrials}
        initialTemplate={initialTemplate}
        onInitialTemplateConsumed={onInitialTemplateConsumed}
      />

      {/* Edit Trial Modal */}
      {editingTrialId !== null && (
        <EditTrialModal
          isOpen={true}
          onClose={() => setEditingTrialId(null)}
          uniId={uniId}
          trialSessionId={editingTrialId}
          onTrialUpdated={fetchTrials}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (() => {
        const isDeletingDemo = demoTrials.some(d => d.trial_session_id === deletingTrialId);
        return (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div
              className="rounded-xl max-w-md w-full p-6"
              style={{ backgroundColor: homeTheme.background.secondary }}
            >
              <h2 className="text-2xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                {isDeletingDemo ? 'Delete Demo Session?' : 'Delete Trial?'}
              </h2>
              <p className="mb-6" style={{ color: homeTheme.text.secondary }}>
                {isDeletingDemo
                  ? 'Are you sure you want to delete this demo session? This action cannot be undone.'
                  : 'Are you sure you want to delete this trial? This will permanently delete the trial and all associated signups. This action cannot be undone.'}
              </p>
              {deleteError && (
                <div className="mb-4 px-4 py-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444' }}>
                  {deleteError}
                </div>
              )}
              <div className="flex gap-3 justify-end">
                <button
                  onClick={handleDeleteCancel}
                  className="px-6 py-2 rounded-lg font-medium transition-colors"
                  style={{
                    backgroundColor: homeTheme.background.tertiary,
                    color: homeTheme.text.primary,
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteConfirm}
                  className="px-6 py-2 rounded-lg font-medium transition-colors"
                  style={{
                    backgroundColor: '#dc2626',
                    color: 'white',
                  }}
                >
                  {isDeletingDemo ? 'Delete Demo Session' : 'Delete Trial'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default TrialsManagement;
