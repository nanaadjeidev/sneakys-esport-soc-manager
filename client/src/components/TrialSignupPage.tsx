import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { homeTheme } from '../config/homeTheme';
import { MultiSelectCharacters } from './shared/MultiSelectCharacters';
import { useAuth } from '../contexts/AuthContext';
import {
  getPublicTrialInfo,
  submitTrialSignup,
  getGameCharacters,
  getGameRanks,
  TrialLoginRequiredError,
  TrialEmailRequiredError,
} from '../services/trialsService';
import type { CustomField } from '../services/templatesService';

interface Character {
  character_id: number;
  character_name: string;
  character_type: string;
  icon_url?: string;
}

interface TrialInfo {
  trial_session_id: number;
  uni_id: number;
  uni_name: string;
  society_name: string;
  url_slug: string;
  game_id: number;
  game_name: string;
  title: string;
  description: string;
  status: string;
  max_signups: number | null;
  current_signups: number;
  signup_deadline: string | null;
  spots_remaining: number | null;
  custom_fields: CustomField[];
  custom_role_config?: Record<string, { count: number; displayName?: string; description?: string }>;
  character_role_mappings?: Record<string, number[]> | null;
}

interface GameRank {
  rank_id: number;
  rank_name: string;
  rank_tier: string | null;
  rank_order: number;
  icon_url: string | null;
  display_name: string;
}

const TrialSignupPage: React.FC = () => {
  const { url_slug, gamename } = useParams<{ url_slug: string; gamename: string }>();
  const navigate = useNavigate();
  const { login } = useAuth();

  const [trial, setTrial] = useState<TrialInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [onWaitlist, setOnWaitlist] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [needsEmailSetup, setNeedsEmailSetup] = useState(false);

  const [roleInfoOpen, setRoleInfoOpen] = useState<string | null>(null); // role name being previewed
  const [roleModalOpen, setRoleModalOpen] = useState<string | null>(null); // role name shown in full modal
  const [characters, setCharacters] = useState<Character[]>([]);
  const [rolePreviewChars, setRolePreviewChars] = useState<Character[]>([]); // shuffled 5-preview for open role
  const roleInfoRef = useRef<HTMLDivElement>(null);
  const storageKey = `trial_form_${url_slug}_${gamename}`;
  const [customResponses, setCustomResponses] = useState<Record<string, any>>(() => {
    try {
      const saved = sessionStorage.getItem(`trial_form_${url_slug}_${gamename}`);
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [ranks, setRanks] = useState<GameRank[]>([]);
  const [evidenceMode, setEvidenceMode] = useState<Record<string, 'screenshot' | 'link'>>({});
  const [evidenceUploading, setEvidenceUploading] = useState<Record<string, boolean>>({});
  const [evidenceUploadError, setEvidenceUploadError] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchTrialInfo();
  }, [url_slug, gamename]);

  // Fetch ranks when trial info is loaded and there's a rank_selector field
  useEffect(() => {
    if (trial?.game_id && trial?.custom_fields) {
      const hasRankSelector = trial.custom_fields.some(f => f.type === 'rank_selector');
      if (hasRankSelector) {
        fetchRanks(trial.game_id);
      }
      // Pre-fetch characters if there are role mappings (for info popover)
      if (trial.character_role_mappings && Object.keys(trial.character_role_mappings).length > 0) {
        fetchCharacters(trial.game_id);
      }
    }
  }, [trial?.game_id, trial?.custom_fields]);

  // Shuffle 5 random preview characters whenever a role popover opens
  useEffect(() => {
    if (!roleInfoOpen || !trial?.character_role_mappings) {
      setRolePreviewChars([]);
      return;
    }
    const ids = trial.character_role_mappings[roleInfoOpen] || [];
    const pool = characters.filter(c => ids.includes(c.character_id));
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 5);
    setRolePreviewChars(shuffled);
  }, [roleInfoOpen]);

  // Close role info popover on outside click / Escape
  useEffect(() => {
    if (!roleInfoOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (roleInfoRef.current && !roleInfoRef.current.contains(e.target as Node)) {
        setRoleInfoOpen(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setRoleInfoOpen(null); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('mousedown', handleClick); document.removeEventListener('keydown', handleKey); };
  }, [roleInfoOpen]);

  const fetchCharacters = async (gameId: number) => {
    try {
      const data = await getGameCharacters(gameId);
      setCharacters((data?.characters as unknown as Character[]) || []);
    } catch { /* ignore */ }
  };

  const fetchRanks = async (gameId: number) => {
    try {
      const data = await getGameRanks(gameId);
      setRanks((data?.ranks as unknown as GameRank[]) || []);
    } catch { /* ignore */ }
  };

  const fetchTrialInfo = async () => {
    try {
      const data = await getPublicTrialInfo(url_slug!, gamename!);
      setTrial((data as unknown as { trial: TrialInfo })?.trial ?? null);
      setLoading(false);
    } catch (err: any) {
      if (err instanceof TrialLoginRequiredError) {
        setNeedsLogin(true);
        setLoading(false);
        return;
      }
      setError(err.message);
      setLoading(false);
    }
  };

  const validateForm = (): string | null => {
    const errors: Record<string, string> = {};
    let firstErrorFieldId: string | null = null;

    // Validate required custom fields
    if (trial?.custom_fields) {
      trial.custom_fields.forEach((field) => {
        if (field.type === 'multiselect_characters' && field.required) {
          const selection = customResponses[field.field_id];
          if (!selection || !selection.character_ids || selection.character_ids.length === 0) {
            errors[`custom_${field.field_id}`] = `Please select at least one character`;
            if (!firstErrorFieldId) firstErrorFieldId = field.field_id;
          }
        } else if (field.type === 'rank_selector' && field.required) {
          const value = customResponses[field.field_id];
          if (!value) {
            errors[`custom_${field.field_id}`] = `Please select your rank`;
            if (!firstErrorFieldId) firstErrorFieldId = field.field_id;
          }
          if (field.requireEvidence && field.evidenceRequired) {
            const evKey = `${field.field_id}_evidence`;
            const ev = customResponses[evKey];
            const hasValue = ev && typeof ev === 'object' && ev.url && String(ev.url).trim();
            const linkValid = !hasValue || ev.type !== 'link' || /^https?:\/\/.+/.test(String(ev.url));
            if (!hasValue) {
              errors[`custom_${evKey}`] = 'Rank evidence is required: upload a screenshot or paste a link';
              if (!firstErrorFieldId) firstErrorFieldId = evKey;
            } else if (!linkValid) {
              errors[`custom_${evKey}`] = 'Link must start with http:// or https://';
              if (!firstErrorFieldId) firstErrorFieldId = evKey;
            }
          } else if (field.requireEvidence && !field.evidenceRequired) {
            const evKey = `${field.field_id}_evidence`;
            const ev = customResponses[evKey];
            if (ev && typeof ev === 'object' && ev.type === 'link' && ev.url && !/^https?:\/\/.+/.test(String(ev.url))) {
              errors[`custom_${evKey}`] = 'Link must start with http:// or https://';
              if (!firstErrorFieldId) firstErrorFieldId = evKey;
            }
          }
        } else if (field.type === 'role_selector' && field.required) {
          const value = customResponses[field.field_id];
          const hasSelection = Array.isArray(value) ? value.length > 0 : !!value;
          if (!hasSelection) {
            errors[`custom_${field.field_id}`] = `Please select at least one role`;
            if (!firstErrorFieldId) firstErrorFieldId = field.field_id;
          }
        } else if (field.type === 'evidence' && field.required) {
          const ev = customResponses[field.field_id];
          const hasValue = ev && typeof ev === 'object' && ev.url && String(ev.url).trim();
          const linkValid = !hasValue || ev.type !== 'link' || /^https?:\/\/.+/.test(String(ev.url));
          if (!hasValue) {
            errors[`custom_${field.field_id}`] = `${field.label || 'Evidence'} is required: upload a screenshot or paste a link`;
            if (!firstErrorFieldId) firstErrorFieldId = field.field_id;
          } else if (!linkValid) {
            errors[`custom_${field.field_id}`] = 'Link must start with http:// or https://';
            if (!firstErrorFieldId) firstErrorFieldId = field.field_id;
          }
        } else if (field.type === 'evidence' && !field.required) {
          const ev = customResponses[field.field_id];
          if (ev && typeof ev === 'object' && ev.type === 'link' && ev.url && !/^https?:\/\/.+/.test(String(ev.url))) {
            errors[`custom_${field.field_id}`] = 'Link must start with http:// or https://';
            if (!firstErrorFieldId) firstErrorFieldId = field.field_id;
          }
        } else if (field.required) {
          const value = customResponses[field.field_id];
          if (!value || (typeof value === 'string' && !value.trim())) {
            errors[`custom_${field.field_id}`] = `${field.label} is required`;
            if (!firstErrorFieldId) firstErrorFieldId = field.field_id;
          }
        }
      });
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0 ? null : firstErrorFieldId;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const firstErrorFieldId = validateForm();
    if (firstErrorFieldId) {
      // Scroll to the first field with an error
      const errorElement = document.getElementById(`field-${firstErrorFieldId}`);
      if (errorElement) {
        errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      // Extract rank_id from the primary rank_selector field (isPrimaryRank=true)
      // If no field has isPrimaryRank, use the first rank_selector field
      let rankId: number | undefined = undefined;
      if (trial?.custom_fields) {
        const primaryRankField = trial.custom_fields.find(f => f.type === 'rank_selector' && f.isPrimaryRank);
        const fallbackRankField = trial.custom_fields.find(f => f.type === 'rank_selector');
        const rankField = primaryRankField || fallbackRankField;
        if (rankField && customResponses[rankField.field_id]) {
          rankId = customResponses[rankField.field_id];
        }
      }

      const data = await submitTrialSignup(url_slug!, gamename!, {
        custom_responses: customResponses,
        rank_id: rankId ?? null,
      });

      setOnWaitlist(data?.on_waitlist || false);
      setSuccess(true);
      try { sessionStorage.removeItem(storageKey); } catch { /* ignore */ }
      window.scrollTo(0, 0);
    } catch (err: any) {
      if (err instanceof TrialLoginRequiredError) {
        setNeedsLogin(true);
        setSubmitting(false);
        return;
      }
      if (err instanceof TrialEmailRequiredError) {
        setNeedsEmailSetup(true);
        setSubmitting(false);
        return;
      }
      setError(err.message);
      setSubmitting(false);
    }
  };

  const handleEvidenceUpload = async (fieldId: string, file: File) => {
    setEvidenceUploading(prev => ({ ...prev, [fieldId]: true }));
    setEvidenceUploadError(prev => ({ ...prev, [fieldId]: '' }));
    const formData = new FormData();
    formData.append('evidence', file);
    try {
      const res = await fetch('/api/trials/upload-evidence', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      handleFieldChange(fieldId, { type: 'screenshot', url: data.url });
    } catch (err: any) {
      setEvidenceUploadError(prev => ({ ...prev, [fieldId]: err.message || 'Upload failed' }));
    } finally {
      setEvidenceUploading(prev => ({ ...prev, [fieldId]: false }));
    }
  };

  const handleFieldChange = (fieldId: string, value: any) => {
    setCustomResponses(prev => {
      const next = { ...prev, [fieldId]: value };
      try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* ignore quota errors */ }
      return next;
    });
    // Clear validation error for this field
    const errorKey = `custom_${fieldId}`;
    if (validationErrors[errorKey]) {
      setValidationErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[errorKey];
        return newErrors;
      });
    }
  };

  if (needsLogin) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="max-w-md mx-auto p-8 rounded-xl border text-center" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: `${homeTheme.accents.primary}22` }}>
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3" style={{ color: homeTheme.text.primary }}>Login Required</h2>
          <p className="mb-6" style={{ color: homeTheme.text.secondary }}>
            You need to be logged in to view and sign up for trials. Please log in with Discord to continue.
          </p>
          <button
            onClick={login}
            className="w-full px-6 py-3 rounded-lg font-medium transition-colors mb-3"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            Login with Discord
          </button>
          <button
            onClick={() => navigate('/')}
            className="w-full px-6 py-2 rounded-lg font-medium transition-colors text-sm"
            style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary, border: `1px solid ${homeTheme.accents.primary}33` }}
          >
            Return Home
          </button>
        </div>
      </div>
    );

  if (needsEmailSetup)
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="max-w-md mx-auto p-8 rounded-xl border text-center" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: `${homeTheme.accents.primary}22` }}>
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3" style={{ color: homeTheme.text.primary }}>Email Required</h2>
          <p className="mb-6" style={{ color: homeTheme.text.secondary }}>
            You need to add an email address to your account before signing up for trials. Go to Settings to complete your profile, then come back and try again.
          </p>
          <button
            onClick={() => navigate('/settings')}
            className="w-full px-6 py-3 rounded-lg font-medium transition-colors mb-3"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            Go to Settings
          </button>
          <button
            onClick={() => navigate('/')}
            className="w-full px-6 py-2 rounded-lg font-medium transition-colors text-sm"
            style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary, border: `1px solid ${homeTheme.accents.primary}33` }}
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
          <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading trial information...</p>
        </div>
      </div>
    );
  }

  if (error && !trial) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="max-w-md mx-auto p-8 rounded-xl border" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <h2 className="text-2xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>Trial Not Available</h2>
          <p className="mb-6" style={{ color: homeTheme.text.secondary }}>{error}</p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-2 rounded-lg font-medium transition-colors"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="max-w-md mx-auto p-8 rounded-xl border text-center" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: `${homeTheme.accents.primary}22` }}>
            <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ backgroundColor: homeTheme.accents.primary }}>
              <svg className="w-8 h-8" style={{ color: 'white' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>
          <h2 className="text-3xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
            {onWaitlist ? 'Added to Waitlist!' : 'Successfully Signed Up!'}
          </h2>
          <p className="text-lg mb-2" style={{ color: homeTheme.text.secondary }}>
            Thank you for signing up for {trial?.title}
          </p>
          <p className="mb-8" style={{ color: homeTheme.text.muted }}>
            {onWaitlist
              ? 'The trial is currently full. You have been added to the waitlist and will be notified if a spot becomes available.'
              : `The ${trial?.society_name || trial?.uni_name} committee will review your application and contact you soon.`}
          </p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-2 rounded-lg font-medium transition-colors"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  if (!trial) return null;

  return (
    <div className="min-h-screen py-12 px-4" style={{ backgroundColor: homeTheme.background.primary }}>
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8 text-center">
          <h1 className="text-2xl sm:text-4xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            {trial.title}
          </h1>
          <p className="text-xl mb-1" style={{ color: homeTheme.text.secondary }}>
            {trial.society_name || trial.uni_name} - {trial.game_name}
          </p>
          {trial.description && (
            <p className="mt-3 text-base" style={{ color: homeTheme.text.secondary }}>
              {trial.description}
            </p>
          )}
          {trial.signup_deadline && (
            <p className="text-sm mt-2" style={{ color: homeTheme.text.muted }}>
              Signup deadline: {new Date(trial.signup_deadline).toLocaleDateString()}
            </p>
          )}
          {trial.spots_remaining !== null && (
            <p className="text-sm mt-1" style={{ color: homeTheme.accents.primary }}>
              {trial.spots_remaining} spots remaining
            </p>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 rounded-lg border" style={{ backgroundColor: '#fee2e2', borderColor: '#ef4444', color: '#7f1d1d' }}>
            {error}
          </div>
        )}

        {/* Signup Form */}
        <form onSubmit={handleSubmit} className="rounded-xl border p-4 sm:p-8" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <h2 className="text-2xl font-bold mb-6" style={{ color: homeTheme.text.primary }}>Trial Application</h2>

          {trial.custom_fields && trial.custom_fields.length > 0 ? (
            <div className="space-y-4">
              {trial.custom_fields.map((field) => (
                <div key={field.field_id} id={`field-${field.field_id}`}>
                  <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                    {field.label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
                  </label>

                  {field.type === 'text' && (
                    <input
                      type="text"
                      value={customResponses[field.field_id] || ''}
                      onChange={(e) => handleFieldChange(field.field_id, e.target.value)}
                      className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: validationErrors[`custom_${field.field_id}`] ? '#ef4444' : `${homeTheme.accents.primary}33`,
                        color: homeTheme.text.primary,
                      }}
                    />
                  )}

                  {field.type === 'textarea' && (
                    <textarea
                      value={customResponses[field.field_id] || ''}
                      onChange={(e) => handleFieldChange(field.field_id, e.target.value)}
                      rows={3}
                      className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: validationErrors[`custom_${field.field_id}`] ? '#ef4444' : `${homeTheme.accents.primary}33`,
                        color: homeTheme.text.primary,
                      }}
                    />
                  )}

                  {field.type === 'select' && (
                    <select
                      value={customResponses[field.field_id] || ''}
                      onChange={(e) => handleFieldChange(field.field_id, e.target.value)}
                      className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: validationErrors[`custom_${field.field_id}`] ? '#ef4444' : `${homeTheme.accents.primary}33`,
                        color: homeTheme.text.primary,
                      }}
                    >
                      <option value="">Select an option...</option>
                      {field.options?.map((option, idx) => (
                        <option key={idx} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  )}

                  {field.type === 'multiselect_characters' && (
                    <MultiSelectCharacters
                      gameId={trial.game_id}
                      value={customResponses[field.field_id] || { character_ids: [], main_character_id: undefined }}
                      onChange={(selection) => handleFieldChange(field.field_id, selection)}
                      required={field.required}
                      minSelections={1}
                      maxSelections={5}
                      error={validationErrors[`custom_${field.field_id}`]}
                      characterRoleMappings={trial.character_role_mappings}
                    />
                  )}

                  {field.type === 'rank_selector' && (
                    <div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 gap-2">
                        {ranks.map((rank) => {
                          const isSelected = customResponses[field.field_id] === rank.rank_id;
                          return (
                            <button
                              key={rank.rank_id}
                              type="button"
                              onClick={() => handleFieldChange(field.field_id, isSelected ? null : rank.rank_id)}
                              className={`flex flex-col items-center p-2 rounded-lg border transition-all ${
                                isSelected
                                  ? 'border-2 ring-2'
                                  : 'border-transparent hover:border-gray-600'
                              }`}
                              style={{
                                backgroundColor: isSelected
                                  ? `${homeTheme.accents.primary}22`
                                  : homeTheme.background.primary,
                                borderColor: isSelected
                                  ? homeTheme.accents.primary
                                  : validationErrors[`custom_${field.field_id}`] ? '#ef4444' : 'transparent',
                              }}
                              title={rank.display_name}
                            >
                              {rank.icon_url ? (
                                <img
                                  src={rank.icon_url}
                                  alt={rank.display_name}
                                  className="w-10 h-10 object-contain"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                <div
                                  className="w-10 h-10 rounded flex items-center justify-center text-xs font-bold"
                                  style={{ backgroundColor: homeTheme.background.tertiary, color: homeTheme.text.primary }}
                                >
                                  {rank.rank_name.charAt(0)}
                                </div>
                              )}
                              <span
                                className="text-xs mt-1 text-center truncate w-full"
                                style={{ color: homeTheme.text.secondary }}
                              >
                                {rank.display_name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {customResponses[field.field_id] && (
                        <p className="mt-2 text-sm" style={{ color: homeTheme.text.muted }}>
                          Selected: {ranks.find(r => r.rank_id === customResponses[field.field_id])?.display_name}
                        </p>
                      )}
                      {validationErrors[`custom_${field.field_id}`] && (
                        <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>
                          {validationErrors[`custom_${field.field_id}`]}
                        </p>
                      )}
                      {field.requireEvidence && (() => {
                        const evKey = `${field.field_id}_evidence`;
                        const mode = evidenceMode[evKey] || 'screenshot';
                        const current = customResponses[evKey] as { type: string; url: string } | undefined;
                        const isUploading = evidenceUploading[evKey];
                        const uploadErr = evidenceUploadError[evKey];
                        return (
                          <div className="mt-4 pt-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                            <p className="text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                              Rank Evidence{field.evidenceRequired ? '' : ' (optional)'}
                            </p>
                            <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>
                              Upload a screenshot of your rank or paste a link to your profile on a rank tracker (e.g. tracker.gg).
                            </p>
                            <div className="flex gap-2 mb-3">
                              {(['screenshot', 'link'] as const).map(m => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => {
                                    setEvidenceMode(prev => ({ ...prev, [evKey]: m }));
                                    handleFieldChange(evKey, undefined);
                                  }}
                                  className="px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors"
                                  style={{
                                    backgroundColor: mode === m ? `${homeTheme.accents.primary}22` : homeTheme.background.primary,
                                    borderColor: mode === m ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                                    color: mode === m ? homeTheme.accents.primary : homeTheme.text.secondary,
                                  }}
                                >
                                  {m === 'screenshot' ? 'Upload Screenshot' : 'Paste a Link'}
                                </button>
                              ))}
                            </div>
                            {mode === 'screenshot' ? (
                              <div>
                                <label
                                  className="flex flex-col items-center justify-center w-full h-32 rounded-lg border-2 border-dashed cursor-pointer transition-colors hover:opacity-80"
                                  style={{
                                    borderColor: validationErrors[`custom_${evKey}`] ? '#ef4444' : `${homeTheme.accents.primary}44`,
                                    backgroundColor: homeTheme.background.primary,
                                  }}
                                >
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleEvidenceUpload(evKey, file);
                                    }}
                                  />
                                  {isUploading ? (
                                    <span className="text-sm" style={{ color: homeTheme.text.muted }}>Uploading...</span>
                                  ) : current?.type === 'screenshot' && current.url ? (
                                    <img src={current.url} alt="Evidence" className="max-h-28 max-w-full rounded object-contain" />
                                  ) : (
                                    <div className="flex flex-col items-center gap-1">
                                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                      </svg>
                                      <span className="text-sm" style={{ color: homeTheme.text.muted }}>Click to upload (JPEG, PNG, or WebP, max 5MB)</span>
                                    </div>
                                  )}
                                </label>
                                {current?.type === 'screenshot' && current.url && (
                                  <button
                                    type="button"
                                    onClick={() => handleFieldChange(evKey, undefined)}
                                    className="mt-1 text-xs"
                                    style={{ color: '#ef4444' }}
                                  >
                                    Remove screenshot
                                  </button>
                                )}
                                {uploadErr && <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>{uploadErr}</p>}
                              </div>
                            ) : (
                              <input
                                type="url"
                                placeholder="https://tracker.gg/..."
                                value={current?.type === 'link' ? (current.url || '') : ''}
                                onChange={(e) => handleFieldChange(evKey, e.target.value ? { type: 'link', url: e.target.value } : undefined)}
                                className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                                style={{
                                  backgroundColor: homeTheme.background.primary,
                                  borderColor: validationErrors[`custom_${evKey}`] ? '#ef4444' : `${homeTheme.accents.primary}33`,
                                  color: homeTheme.text.primary,
                                  fontSize: '16px',
                                }}
                              />
                            )}
                            {validationErrors[`custom_${evKey}`] && (
                              <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>
                                {validationErrors[`custom_${evKey}`]}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {field.type === 'role_selector' && trial.custom_role_config && (
                    <div>
                      <div className="flex flex-wrap gap-2" ref={roleInfoRef}>
                        {Object.entries(trial.custom_role_config)
                          .filter(([roleName]) => roleName.toLowerCase() !== 'flex')
                          .map(([roleName, config]) => {
                          const selectedRoles: string[] = Array.isArray(customResponses[field.field_id])
                            ? (customResponses[field.field_id] as string[])
                            : customResponses[field.field_id]
                              ? [customResponses[field.field_id] as string]
                              : [];
                          const isSelected = selectedRoles.includes(roleName);
                          const roleCharIds = trial.character_role_mappings?.[roleName] || [];
                          const roleChars = characters.filter(c => roleCharIds.includes(c.character_id));
                          const hasInfo = config.description || roleChars.length > 0;
                          const isInfoOpen = roleInfoOpen === roleName;
                          const borderColor = isSelected
                            ? homeTheme.accents.primary
                            : validationErrors[`custom_${field.field_id}`] ? '#ef4444' : `${homeTheme.accents.primary}33`;
                          // Derive character type label for this role (e.g. "agent", "weapon")
                          const charTypeSingular = roleChars[0]?.character_type
                            ? roleChars[0].character_type.toLowerCase().replace(/s$/, '')
                            : 'character';
                          const charTypeLabel = roleChars.length === 1 ? charTypeSingular : `${charTypeSingular}s`;
                          const previewChars = isInfoOpen ? rolePreviewChars : roleChars.slice(0, 5);
                          const extraCount = Math.max(0, roleChars.length - previewChars.length);
                          return (
                            <div key={roleName} className="relative">
                              <div className="flex items-stretch">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const current: string[] = Array.isArray(customResponses[field.field_id])
                                      ? (customResponses[field.field_id] as string[])
                                      : customResponses[field.field_id]
                                        ? [customResponses[field.field_id] as string]
                                        : [];
                                    const next = current.includes(roleName)
                                      ? current.filter(r => r !== roleName)
                                      : [...current, roleName];
                                    handleFieldChange(field.field_id, next.length > 0 ? next : null);
                                  }}
                                  className={`px-4 py-2.5 border-2 transition-all font-medium ${
                                    hasInfo ? 'rounded-l-lg border-r-0' : 'rounded-lg'
                                  } ${isSelected ? 'ring-2' : ''}`}
                                  style={{
                                    backgroundColor: isSelected
                                      ? `${homeTheme.accents.primary}22`
                                      : homeTheme.background.primary,
                                    borderColor,
                                    color: isSelected ? homeTheme.accents.primary : homeTheme.text.primary,
                                  }}
                                >
                                  {config.displayName || roleName}
                                </button>
                                {hasInfo && (
                                  <button
                                    type="button"
                                    onClick={() => setRoleInfoOpen(isInfoOpen ? null : roleName)}
                                    className="flex items-center gap-1 px-2.5 border-2 border-l-0 rounded-r-lg transition-all text-xs font-medium"
                                    style={{
                                      backgroundColor: isInfoOpen ? `${homeTheme.accents.primary}22` : homeTheme.background.primary,
                                      borderColor,
                                      color: homeTheme.accents.primary,
                                    }}
                                    aria-label={`Info about ${config.displayName || roleName}`}
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Info
                                  </button>
                                )}
                              </div>
                              {isInfoOpen && hasInfo && (
                                <div
                                  className="absolute left-0 top-full mt-1 z-50 rounded-xl border shadow-lg p-4 min-w-[240px] max-w-xs"
                                  style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33` }}
                                >
                                  <p className="font-semibold text-sm mb-2" style={{ color: homeTheme.text.primary }}>
                                    {config.displayName || roleName}
                                  </p>
                                  {config.description && (
                                    <p className="text-xs mb-3 leading-relaxed" style={{ color: homeTheme.text.secondary }}>
                                      {config.description}
                                    </p>
                                  )}
                                  {roleChars.length > 0 && (
                                    <>
                                      <div className="flex items-center gap-1.5 mb-2">
                                        {previewChars.map(c => (
                                          c.icon_url ? (
                                            <img
                                              key={c.character_id}
                                              src={c.icon_url}
                                              alt={c.character_name}
                                              title={c.character_name}
                                              className="w-8 h-8 object-contain rounded"
                                            />
                                          ) : (
                                            <div
                                              key={c.character_id}
                                              className="w-8 h-8 rounded flex items-center justify-center text-xs font-bold flex-shrink-0"
                                              title={c.character_name}
                                              style={{ backgroundColor: homeTheme.background.tertiary, color: homeTheme.text.primary }}
                                            >
                                              {c.character_name.charAt(0)}
                                            </div>
                                          )
                                        ))}
                                        {extraCount > 0 && (
                                          <div
                                            className="w-8 h-8 rounded flex items-center justify-center text-xs font-semibold flex-shrink-0"
                                            style={{ backgroundColor: homeTheme.background.tertiary, color: homeTheme.text.muted }}
                                          >
                                            +{extraCount}
                                          </div>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => { setRoleInfoOpen(null); setRoleModalOpen(roleName); }}
                                        className="flex items-center gap-1 text-xs font-medium mt-1 transition-opacity hover:opacity-75"
                                        style={{ color: homeTheme.accents.primary }}
                                      >
                                        View all {roleChars.length} {charTypeLabel} for this role
                                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                        </svg>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {validationErrors[`custom_${field.field_id}`] && (
                        <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>
                          {validationErrors[`custom_${field.field_id}`]}
                        </p>
                      )}
                      <p className="mt-1.5 text-xs" style={{ color: homeTheme.text.muted }}>
                        Select all that apply. Selecting all roles means you&apos;re happy to play anything (Flex).
                      </p>
                    </div>
                  )}

                  {field.type === 'evidence' && (() => {
                    const mode = evidenceMode[field.field_id] || 'screenshot';
                    const current = customResponses[field.field_id] as { type: string; url: string } | undefined;
                    const isUploading = evidenceUploading[field.field_id];
                    const uploadErr = evidenceUploadError[field.field_id];
                    return (
                      <div>
                        {/* Mode switcher */}
                        <div className="flex gap-2 mb-3">
                          {(['screenshot', 'link'] as const).map(m => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                setEvidenceMode(prev => ({ ...prev, [field.field_id]: m }));
                                handleFieldChange(field.field_id, undefined);
                              }}
                              className="px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors"
                              style={{
                                backgroundColor: mode === m ? `${homeTheme.accents.primary}22` : homeTheme.background.primary,
                                borderColor: mode === m ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                                color: mode === m ? homeTheme.accents.primary : homeTheme.text.secondary,
                              }}
                            >
                              {m === 'screenshot' ? 'Upload Screenshot' : 'Paste a Link'}
                            </button>
                          ))}
                        </div>

                        {mode === 'screenshot' ? (
                          <div>
                            <label
                              className="flex flex-col items-center justify-center w-full h-32 rounded-lg border-2 border-dashed cursor-pointer transition-colors hover:opacity-80"
                              style={{
                                borderColor: validationErrors[`custom_${field.field_id}`] ? '#ef4444' : `${homeTheme.accents.primary}44`,
                                backgroundColor: homeTheme.background.primary,
                              }}
                            >
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleEvidenceUpload(field.field_id, file);
                                }}
                              />
                              {isUploading ? (
                                <span className="text-sm" style={{ color: homeTheme.text.muted }}>Uploading...</span>
                              ) : current?.type === 'screenshot' && current.url ? (
                                <img src={current.url} alt="Evidence" className="max-h-28 max-w-full rounded object-contain" />
                              ) : (
                                <div className="flex flex-col items-center gap-1">
                                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                  </svg>
                                  <span className="text-sm" style={{ color: homeTheme.text.muted }}>Click to upload (JPEG, PNG, or WebP, max 5MB)</span>
                                </div>
                              )}
                            </label>
                            {current?.type === 'screenshot' && current.url && (
                              <button
                                type="button"
                                onClick={() => handleFieldChange(field.field_id, undefined)}
                                className="mt-1 text-xs"
                                style={{ color: '#ef4444' }}
                              >
                                Remove screenshot
                              </button>
                            )}
                            {uploadErr && <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>{uploadErr}</p>}
                          </div>
                        ) : (
                          <input
                            type="url"
                            placeholder="https://tracker.gg/..."
                            value={current?.type === 'link' ? (current.url || '') : ''}
                            onChange={(e) => handleFieldChange(field.field_id, e.target.value ? { type: 'link', url: e.target.value } : undefined)}
                            className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                            style={{
                              backgroundColor: homeTheme.background.primary,
                              borderColor: validationErrors[`custom_${field.field_id}`] ? '#ef4444' : `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                              fontSize: '16px',
                            }}
                          />
                        )}
                        {validationErrors[`custom_${field.field_id}`] && (
                          <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>
                            {validationErrors[`custom_${field.field_id}`]}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {field.type !== 'multiselect_characters' && field.type !== 'rank_selector' && field.type !== 'role_selector' && field.type !== 'evidence' && validationErrors[`custom_${field.field_id}`] && (
                    <p className="mt-1 text-sm" style={{ color: '#ef4444' }}>
                      {validationErrors[`custom_${field.field_id}`]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center py-8" style={{ color: homeTheme.text.muted }}>
              No application questions configured for this trial.
            </p>
          )}

          {/* Submit Button */}
          <div className="mt-8">
            <button
              type="submit"
              disabled={submitting}
              className="w-full px-6 py-3 rounded-lg font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: homeTheme.accents.primary,
                color: 'white',
              }}
            >
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>

      {/* Full character modal for a role */}
      {roleModalOpen && trial?.character_role_mappings && (() => {
        const roleCharIds = trial.character_role_mappings[roleModalOpen] || [];
        const roleChars = characters.filter(c => roleCharIds.includes(c.character_id));
        const config = trial.custom_role_config?.[roleModalOpen];
        const charTypeSingular = roleChars[0]?.character_type
          ? roleChars[0].character_type.toLowerCase().replace(/s$/, '')
          : 'character';
        const charTypeLabel = roleChars.length === 1 ? charTypeSingular : `${charTypeSingular}s`;
        return (
          <div
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
            style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}
            onClick={() => setRoleModalOpen(null)}
          >
            <div
              className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden"
              style={{ backgroundColor: homeTheme.background.secondary, maxHeight: '85vh' }}
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div
                className="flex items-center justify-between px-5 py-4 border-b"
                style={{ borderColor: `${homeTheme.accents.primary}22` }}
              >
                <div>
                  <p className="font-semibold text-base" style={{ color: homeTheme.text.primary }}>
                    {config?.displayName || roleModalOpen}
                  </p>
                  {config?.description && (
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.text.secondary }}>{config.description}</p>
                  )}
                  {roleChars.length > 0 && (
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                      {roleChars.length} {charTypeLabel}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(null)}
                  className="p-1.5 rounded-lg transition-opacity hover:opacity-75"
                  style={{ color: homeTheme.text.muted }}
                  aria-label="Close"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Description */}
              {config?.description && (
                <div className="px-5 pt-4 pb-2">
                  <p className="text-sm leading-relaxed" style={{ color: homeTheme.text.secondary }}>
                    {config.description}
                  </p>
                </div>
              )}

              {/* Character grid */}
              <div className="overflow-y-auto px-5 py-4" style={{ maxHeight: '60vh' }}>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                  {roleChars.map(c => (
                    <div
                      key={c.character_id}
                      className="flex flex-col items-center gap-2 rounded-xl p-3"
                      style={{ backgroundColor: homeTheme.background.primary }}
                    >
                      {c.icon_url ? (
                        <img src={c.icon_url} alt={c.character_name} className="w-12 h-12 object-contain" />
                      ) : (
                        <div
                          className="w-12 h-12 rounded-lg flex items-center justify-center text-lg font-bold"
                          style={{ backgroundColor: homeTheme.background.tertiary, color: homeTheme.text.primary }}
                        >
                          {c.character_name.charAt(0)}
                        </div>
                      )}
                      <span className="text-xs text-center font-medium leading-tight" style={{ color: homeTheme.text.secondary }}>
                        {c.character_name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default TrialSignupPage;
