import React, { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';

interface SignupDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  uniId: number;
  signupId: number;
  onSignupUpdated: () => void;
}

interface CharacterDetail {
  character_id: number;
  character_name: string;
  icon_url?: string;
  icon_main_url?: string;
}

interface SignupDetails {
  signup_id: number;
  trial_session_id: number;
  trial_title: string;
  game_name: string;
  player_name: string;
  player_email: string;
  user_id: number | null;
  in_game_name: string;
  current_rank: string;
  peak_rank: string;
  roles_positions: string;
  main_characters: string;
  character_names?: string[];
  character_details?: CharacterDetail[];
  main_character_name?: string | null;
  main_character_id?: number | null;
  previous_experience: string;
  team_experience: string;
  availability: string;
  preferred_contact: string;
  discord_username: string;
  additional_notes: string;
  rating: number | null;
  evaluator_notes: string;
  evaluated_by: number | null;
  evaluated_at: string | null;
  evaluator_name: string | null;
  status: string;
  signed_up_at: string;
  comments?: Comment[];
  custom_responses?: Record<string, any>;
  rank_name?: string | null;
  rank_tier?: string | null;
  rank_icon_url?: string | null;
  rank_display_name?: string | null;
}

interface Comment {
  comment_id: number;
  user_id: number;
  user_name: string;
  comment: string;
  created_at: string;
}

// Color coding for 1-10 rating scale
const getRatingColor = (rating: number): string => {
  if (rating < 3) return '#ef4444';      // red
  if (rating < 5) return '#f97316';      // orange
  if (rating < 7) return '#eab308';      // yellow
  if (rating < 9) return '#84cc16';      // lime
  return '#22c55e';                       // green
};

const SignupDetailsModal: React.FC<SignupDetailsModalProps> = ({ isOpen, onClose, uniId, signupId, onSignupUpdated }) => {
  const [signup, setSignup] = useState<SignupDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [rating, setRating] = useState<number | null>(null);
  const [evaluatorNotes, setEvaluatorNotes] = useState('');
  const [status, setStatus] = useState('pending');
  const [newComment, setNewComment] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchSignupDetails();
    }
  }, [isOpen, signupId]);

  const fetchSignupDetails = async () => {
    try {
      setIsLoading(true);
      const data = await committeeService.getSignupDetail(uniId, signupId);
      // Attach comments to signup object
      const signupWithComments = { ...data.signup, comments: data.comments || [] };
      setSignup(signupWithComments as unknown as SignupDetails);
      setRating(data.signup.rating != null ? parseFloat(String(data.signup.rating)) : null);
      setEvaluatorNotes((data.signup.evaluator_notes as string) || '');
      setStatus((data.signup.status as string) || 'pending');
    } catch (err: any) {
      setError(err.message || 'Failed to fetch signup details');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveEvaluation = async () => {
    try {
      setSaving(true);
      setError(null);
      await committeeService.updateSignupDetail(uniId, signupId, { rating, evaluator_notes: evaluatorNotes, status });
      await fetchSignupDetails();
      onSignupUpdated();
    } catch (err: any) {
      setError(err.message || 'Failed to save evaluation');
    } finally {
      setSaving(false);
    }
  };

  const handleAddComment = async () => {
    if (!newComment.trim()) return;

    try {
      await committeeService.addSignupComment(uniId, signupId, newComment.trim());
      setNewComment('');
      await fetchSignupDetails();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div
        className="rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: homeTheme.background.secondary }}
      >
        {/* Header */}
        <div className="p-6 border-b sticky top-0 z-10" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
                {isLoading ? 'Loading...' : signup?.player_name}
              </h2>
              {signup && (
                <p className="mt-1" style={{ color: homeTheme.text.secondary }}>
                  {signup.trial_title} - {signup.game_name}
                </p>
              )}
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg transition-colors"
              style={{ color: homeTheme.text.muted }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {isLoading && (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 rounded-lg border" style={{ backgroundColor: '#fee2e2', borderColor: '#ef4444', color: '#7f1d1d' }}>
              {error}
            </div>
          )}

          {!isLoading && signup && (
            <div className="space-y-6">
              {/* Player Information */}
              <div>
                <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                  Player Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Name</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.player_name}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Email</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.player_email}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>In-Game Name</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.in_game_name || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Preferred Contact</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.preferred_contact}</p>
                  </div>
                  {signup.discord_username && (
                    <div>
                      <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Discord</p>
                      <p style={{ color: homeTheme.text.primary }}>{signup.discord_username}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Signed Up</p>
                    <p style={{ color: homeTheme.text.primary }}>
                      {new Date(signup.signed_up_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Gaming Details */}
              <div className="pt-6 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                  Gaming Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Current Rank</p>
                    {signup.rank_display_name || signup.rank_name ? (
                      <div className="flex items-center gap-2">
                        {signup.rank_icon_url && (
                          <img src={signup.rank_icon_url} alt={signup.rank_display_name || ''} className="w-6 h-6 object-contain" />
                        )}
                        <p style={{ color: homeTheme.text.primary }}>{signup.rank_display_name || signup.rank_name}</p>
                      </div>
                    ) : (
                      <p style={{ color: homeTheme.text.primary }}>{signup.current_rank || 'N/A'}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Peak Rank</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.peak_rank || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Roles/Positions</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.roles_positions || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-2" style={{ color: homeTheme.text.muted }}>Main Characters</p>
                    {signup.character_details && Array.isArray(signup.character_details) && signup.character_details.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {[...signup.character_details]
                          .sort((a, b) => {
                            // Sort main character first
                            if (a.character_id === signup.main_character_id) return -1;
                            if (b.character_id === signup.main_character_id) return 1;
                            return 0;
                          })
                          .map((char) => {
                            const isMain = char.character_id === signup.main_character_id;
                            const iconUrl = (isMain && char.icon_main_url) ? char.icon_main_url : char.icon_url;

                            return (
                              <div
                                key={char.character_id}
                                className="relative group"
                                title={char.character_name}
                              >
                                {iconUrl ? (
                                  <div className="relative">
                                    <img
                                      src={iconUrl}
                                      alt={char.character_name}
                                      className="w-12 h-12 object-contain rounded-lg border-2 transition-all"
                                      style={{
                                        borderColor: isMain ? homeTheme.accents.primary : `${homeTheme.accents.primary}44`,
                                        boxShadow: isMain ? `0 0 8px ${homeTheme.accents.primary}` : 'none'
                                      }}
                                    />
                                    {isMain && (
                                      <span
                                        className="absolute -top-1 -right-1 text-xs"
                                        style={{ color: homeTheme.accents.primary, textShadow: '0 0 3px black' }}
                                      >
                                        ★
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span
                                    className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
                                    style={{
                                      backgroundColor: isMain ? homeTheme.accents.primary : homeTheme.accents.primary + '22',
                                      color: isMain ? 'white' : homeTheme.accents.primary,
                                      fontWeight: isMain ? 'bold' : 'normal'
                                    }}
                                  >
                                    {isMain && <span className="text-xs">★</span>}
                                    {char.character_name}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    ) : signup.character_names && signup.character_names.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {signup.character_names.map((name: string) => {
                          const isMain = name === signup.main_character_name;
                          return (
                            <span
                              key={name}
                              className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
                              style={{
                                backgroundColor: isMain ? homeTheme.accents.primary : homeTheme.accents.primary + '22',
                                color: isMain ? 'white' : homeTheme.accents.primary,
                                fontWeight: isMain ? 'bold' : 'normal'
                              }}
                            >
                              {isMain && <span className="text-xs">★</span>}
                              {name}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p style={{ color: homeTheme.text.primary }}>{signup.main_characters || 'N/A'}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Experience & Availability */}
              <div className="pt-6 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                  Experience & Availability
                </h3>
                <div className="space-y-4">
                  {signup.previous_experience && (
                    <div>
                      <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Previous Experience</p>
                      <p className="whitespace-pre-wrap" style={{ color: homeTheme.text.primary }}>{signup.previous_experience}</p>
                    </div>
                  )}
                  {signup.team_experience && (
                    <div>
                      <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Team Experience</p>
                      <p className="whitespace-pre-wrap" style={{ color: homeTheme.text.primary }}>{signup.team_experience}</p>
                    </div>
                  )}
                  {signup.availability && (
                    <div>
                      <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Availability</p>
                      <p className="whitespace-pre-wrap" style={{ color: homeTheme.text.primary }}>{signup.availability}</p>
                    </div>
                  )}
                  {signup.additional_notes && (
                    <div>
                      <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.muted }}>Additional Notes</p>
                      <p className="whitespace-pre-wrap" style={{ color: homeTheme.text.primary }}>{signup.additional_notes}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Rank Evidence */}
              {signup.custom_responses && (() => {
                const evidenceEntries = Object.entries(signup.custom_responses).filter(
                  ([, val]) => val && typeof val === 'object' && !Array.isArray(val) &&
                    (val.type === 'screenshot' || val.type === 'link') && val.url
                );
                if (evidenceEntries.length === 0) return null;
                return (
                  <div className="pt-6 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                    <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                      Rank Evidence
                    </h3>
                    <div className="space-y-4">
                      {evidenceEntries.map(([fieldId, ev]) => (
                        <div key={fieldId}>
                          {ev.type === 'screenshot' ? (
                            <a href={ev.url} target="_blank" rel="noopener noreferrer">
                              <img
                                src={ev.url}
                                alt="Rank evidence screenshot"
                                className="max-w-full rounded-lg border"
                                style={{ borderColor: `${homeTheme.accents.primary}33`, maxHeight: '400px', objectFit: 'contain' }}
                              />
                              <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>Click to open full size</p>
                            </a>
                          ) : (
                            <a
                              href={ev.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 text-sm hover:underline"
                              style={{ color: homeTheme.accents.primary }}
                            >
                              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                              </svg>
                              {ev.url}
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Evaluation */}
              <div className="pt-6 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                  Evaluation
                </h3>
                <div className="space-y-4">
                  {/* Rating (1-10 slider) */}
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                      Rating
                    </label>
                    <div className="flex items-center gap-4">
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="0.1"
                        value={rating ?? 5}
                        onChange={(e) => setRating(parseFloat(e.target.value))}
                        className="flex-1 h-2 rounded-lg appearance-none cursor-pointer"
                        style={{
                          background: `linear-gradient(to right, ${getRatingColor(Number(rating) || 5)} 0%, ${getRatingColor(Number(rating) || 5)} ${((Number(rating) || 5) - 1) / 9 * 100}%, #374151 ${((Number(rating) || 5) - 1) / 9 * 100}%, #374151 100%)`,
                        }}
                      />
                      <input
                        type="number"
                        min="1"
                        max="10"
                        step="0.1"
                        value={rating != null ? Number(rating).toFixed(1) : ''}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!isNaN(v)) setRating(Math.min(10, Math.max(1, Math.round(v * 10) / 10)));
                          else if (e.target.value === '') setRating(null);
                        }}
                        placeholder="-"
                        className="text-xl font-bold min-w-[4rem] text-center px-3 py-1.5 rounded-lg border-0 outline-none"
                        style={{
                          color: getRatingColor(Number(rating) || 5),
                          backgroundColor: `${getRatingColor(Number(rating) || 5)}22`,
                          fontSize: '16px',
                        }}
                      />
                      {rating && (
                        <button
                          onClick={() => setRating(null)}
                          className="px-3 py-1 rounded text-sm"
                          style={{ color: homeTheme.text.muted }}
                          type="button"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Status */}
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                      Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: `${homeTheme.accents.primary}33`,
                        color: homeTheme.text.primary,
                      }}
                    >
                      <option value="pending">Pending</option>
                      <option value="accepted">Accepted</option>
                      <option value="rejected">Rejected</option>
                      <option value="waitlist">Waitlist</option>
                    </select>
                  </div>

                  {/* Evaluator Notes */}
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                      Evaluator Notes
                    </label>
                    <textarea
                      value={evaluatorNotes}
                      onChange={(e) => setEvaluatorNotes(e.target.value)}
                      rows={4}
                      className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: `${homeTheme.accents.primary}33`,
                        color: homeTheme.text.primary,
                      }}
                      placeholder="Add notes about this player's performance, strengths, weaknesses, etc."
                    />
                  </div>

                  {/* Previous Evaluation Info */}
                  {signup.evaluated_at && (
                    <div className="p-3 rounded-lg" style={{ backgroundColor: `${homeTheme.accents.primary}11` }}>
                      <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                        Last evaluated by {signup.evaluator_name || 'Unknown'} on {new Date(signup.evaluated_at).toLocaleString()}
                      </p>
                    </div>
                  )}

                  {/* Save Button */}
                  <button
                    onClick={handleSaveEvaluation}
                    disabled={saving}
                    className="w-full px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                    style={{
                      backgroundColor: homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    {saving ? 'Saving...' : 'Save Evaluation'}
                  </button>
                </div>
              </div>

              {/* Comments */}
              <div className="pt-6 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                  Comments ({signup.comments?.length || 0})
                </h3>

                {/* Comment List */}
                <div className="space-y-3 mb-4">
                  {!signup.comments || signup.comments.length === 0 ? (
                    <p className="text-center py-4" style={{ color: homeTheme.text.muted }}>
                      No comments yet
                    </p>
                  ) : (
                    signup.comments.map((comment) => (
                      <div
                        key={comment.comment_id}
                        className="p-4 rounded-lg"
                        style={{ backgroundColor: homeTheme.background.primary }}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <p className="font-medium" style={{ color: homeTheme.text.primary }}>
                            {comment.user_name}
                          </p>
                          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                            {new Date(comment.created_at).toLocaleString()}
                          </p>
                        </div>
                        <p className="whitespace-pre-wrap" style={{ color: homeTheme.text.secondary }}>
                          {comment.comment}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Comment */}
                <div>
                  <textarea
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2 mb-2"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                    placeholder="Add a comment..."
                  />
                  <button
                    onClick={handleAddComment}
                    disabled={!newComment.trim()}
                    className="px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                    style={{
                      backgroundColor: homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    Add Comment
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SignupDetailsModal;
