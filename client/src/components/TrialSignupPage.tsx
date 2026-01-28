import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { homeTheme } from '../config/homeTheme';
import { MultiSelectCharacters } from './shared/MultiSelectCharacters';

interface CustomField {
  field_id: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'multiselect_characters';
  required: boolean;
  options?: string[];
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
}

const TrialSignupPage: React.FC = () => {
  const { url_slug, gamename } = useParams<{ url_slug: string; gamename: string }>();
  const navigate = useNavigate();

  const [trial, setTrial] = useState<TrialInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const [customResponses, setCustomResponses] = useState<Record<string, any>>({});
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchTrialInfo();
  }, [url_slug, gamename]);

  const fetchTrialInfo = async () => {
    try {
      const response = await fetch(`/api/trials/public/${url_slug}/${gamename}`, {
        credentials: 'include',
      });

      if (response.status === 401) {
        // Not authenticated - redirect to login
        const returnUrl = encodeURIComponent(window.location.pathname);
        window.location.href = `/auth/discord?returnTo=${returnUrl}`;
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to load trial information');
      }

      const data = await response.json();
      console.log('Trial data loaded:', data.trial);
      console.log('Custom fields:', data.trial.custom_fields);
      setTrial(data.trial);
      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    // Validate required custom fields
    if (trial?.custom_fields) {
      trial.custom_fields.forEach((field) => {
        if (field.type === 'multiselect_characters' && field.required) {
          const selection = customResponses[field.field_id];
          if (!selection || !selection.character_ids || selection.character_ids.length === 0) {
            errors[`custom_${field.field_id}`] = `Please select at least one character`;
          }
        } else if (field.required) {
          const value = customResponses[field.field_id];
          if (!value || (typeof value === 'string' && !value.trim())) {
            errors[`custom_${field.field_id}`] = `${field.label} is required`;
          }
        }
      });
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`/api/trials/public/${url_slug}/${gamename}/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          custom_responses: customResponses,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to submit signup');
      }

      setSuccess(true);
      window.scrollTo(0, 0);
    } catch (err: any) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const handleFieldChange = (fieldId: string, value: any) => {
    setCustomResponses(prev => ({ ...prev, [fieldId]: value }));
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
          <h2 className="text-3xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>Successfully Signed Up!</h2>
          <p className="text-lg mb-2" style={{ color: homeTheme.text.secondary }}>
            Thank you for signing up for {trial?.title}
          </p>
          <p className="mb-8" style={{ color: homeTheme.text.muted }}>
            The {trial?.society_name || trial?.uni_name} committee will review your application and contact you soon.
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
          <h1 className="text-4xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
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
        <form onSubmit={handleSubmit} className="rounded-xl border p-8" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <h2 className="text-2xl font-bold mb-6" style={{ color: homeTheme.text.primary }}>Trial Application</h2>

          {trial.custom_fields && trial.custom_fields.length > 0 ? (
            <div className="space-y-4">
              {trial.custom_fields.map((field) => (
                <div key={field.field_id}>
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
                    />
                  )}

                  {field.type !== 'multiselect_characters' && validationErrors[`custom_${field.field_id}`] && (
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
    </div>
  );
};

export default TrialSignupPage;
