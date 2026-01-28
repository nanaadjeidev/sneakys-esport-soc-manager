import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import SignupDetailsModal from './SignupDetailsModal';

interface TrialSignupsListProps {
  uniId: number;
  trialSessionId: number;
  onBack: () => void;
}

interface CharacterDetail {
  character_id: number;
  character_name: string;
  icon_url?: string;
  icon_main_url?: string;
}

interface Signup {
  signup_id: number;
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
  status: string;
  signed_up_at: string;
  comment_count: number;
}

interface Stats {
  total: number;
  pending: number;
  accepted: number;
  rejected: number;
  waitlist: number;
  average_rating: string | null;
}

interface Trial {
  trial_session_id: number;
  uni_id: number;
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
  signup_count: number;
  public_url: string;
}

// Color coding for 1-10 rating scale
const getRatingColor = (rating: number): string => {
  if (rating < 4) return '#ef4444';      // red
  if (rating < 6) return '#f97316';      // orange
  if (rating < 7.5) return '#eab308';    // yellow
  if (rating < 9) return '#84cc16';      // lime
  return '#22c55e';                       // green
};

const TrialSignupsList: React.FC<TrialSignupsListProps> = ({ uniId, trialSessionId, onBack }) => {
  const navigate = useNavigate();
  const [trial, setTrial] = useState<Trial | null>(null);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('signup_date');
  const [selectedSignup, setSelectedSignup] = useState<number | null>(null);

  useEffect(() => {
    fetchTrial();
    fetchSignups();
  }, [trialSessionId, filterStatus, sortBy]);

  const fetchTrial = async () => {
    try {
      // We need to get the trial info - we'll need to add game_id to the props or fetch it
      const response = await fetch(`/api/committee/${uniId}/trials`, {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        const foundTrial = data.trials.find((t: any) => t.trial_session_id === trialSessionId);
        if (foundTrial) {
          // Fetch the active trial to get public URL
          const activeResponse = await fetch(`/api/committee/${uniId}/trials/${foundTrial.game_id}/active`, {
            credentials: 'include',
          });
          if (activeResponse.ok) {
            const activeData = await activeResponse.json();
            setTrial(activeData.trial);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching trial:', err);
    }
  };

  const fetchSignups = async () => {
    try {
      const params = new URLSearchParams();
      if (filterStatus !== 'all') {
        params.append('status', filterStatus);
      }
      params.append('sort', sortBy);

      const response = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/signups?${params}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch signups');
      }

      const data = await response.json();
      setSignups(data.signups);
      setStats(data.stats);
      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleStartTrials = async () => {
    if (!confirm('Are you sure you want to start trials? This will lock signups and open the trials organizer.')) {
      return;
    }

    try {
      const response = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/start`, {
        method: 'PUT',
        credentials: 'include',
      });

      if (response.ok) {
        // Navigate to trials organization page
        navigate(`/committee/${uniId}/trials/${trialSessionId}/organize`);
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to start trials');
      }
    } catch (err) {
      alert('Failed to start trials');
    }
  };

  const handleCloseTrials = async () => {
    if (!confirm('Are you sure you want to close this trial? This cannot be undone.')) {
      return;
    }

    try {
      const response = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/close`, {
        method: 'PUT',
        credentials: 'include',
      });

      if (response.ok) {
        alert('Trial closed successfully!');
        onBack();
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to close trial');
      }
    } catch (err) {
      alert('Failed to close trial');
    }
  };

  const handleQuickRate = async (signupId: number, rating: number) => {
    try {
      const response = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ rating }),
      });

      if (response.ok) {
        fetchSignups();
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to update rating');
      }
    } catch (err) {
      alert('Failed to update rating');
    }
  };

  const handleQuickStatus = async (signupId: number, status: string) => {
    try {
      const response = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });

      if (response.ok) {
        fetchSignups();
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to update status');
      }
    } catch (err) {
      alert('Failed to update status');
    }
  };

  const copyPublicUrl = () => {
    if (trial?.public_url) {
      const fullUrl = `${window.location.origin}${trial.public_url}`;
      navigator.clipboard.writeText(fullUrl);
      alert('Public URL copied to clipboard!');
    }
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      pending: { bg: '#f59e0b', text: '#ffffff' },
      accepted: { bg: '#10b981', text: '#ffffff' },
      rejected: { bg: '#ef4444', text: '#ffffff' },
      waitlist: { bg: '#6366f1', text: '#ffffff' },
    };

    const color = colors[status as keyof typeof colors] || colors.pending;

    return (
      <span
        className="px-2 py-1 rounded-full text-xs font-medium"
        style={{ backgroundColor: color.bg, color: color.text }}
      >
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
        <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading signups...</p>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={onBack}
          className="flex items-center gap-2 mb-4 text-sm font-medium transition-colors"
          style={{ color: homeTheme.accents.primary }}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Trials
        </button>

        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
              {trial?.title || 'Trial Signups'}
            </h2>
            <p style={{ color: homeTheme.text.secondary }}>
              {trial?.game_name}
            </p>
          </div>

          {trial && (
            <div className="flex gap-2">
              {trial.status === 'open' && (
                <>
                  <button
                    onClick={copyPublicUrl}
                    className="px-4 py-2 rounded-lg font-medium border transition-colors"
                    style={{
                      borderColor: homeTheme.accents.primary,
                      color: homeTheme.accents.primary,
                    }}
                  >
                    📋 Copy Public URL
                  </button>
                  <button
                    onClick={() => navigate(`/committee/${uniId}/trials/${trialSessionId}/pre-trial`)}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    Pre-Trial Setup
                  </button>
                  <button
                    onClick={handleStartTrials}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: '#f59e0b',
                      color: 'white',
                    }}
                  >
                    Start Trials
                  </button>
                </>
              )}
              {trial.status === 'in_progress' && (
                <>
                  <button
                    onClick={() => navigate(`/committee/${uniId}/trials/${trialSessionId}/organize`)}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    Organize Trials
                  </button>
                  <button
                    onClick={handleCloseTrials}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: '#6b7280',
                      color: 'white',
                  }}
                  >
                    Close Trial
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-6">
          <div className="rounded-xl border p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-2xl font-bold" style={{ color: homeTheme.accents.primary }}>{stats.total}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Total</p>
          </div>
          <div className="rounded-xl border p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-2xl font-bold" style={{ color: '#f59e0b' }}>{stats.pending}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Pending</p>
          </div>
          <div className="rounded-xl border p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-2xl font-bold" style={{ color: '#10b981' }}>{stats.accepted}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Accepted</p>
          </div>
          <div className="rounded-xl border p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-2xl font-bold" style={{ color: '#ef4444' }}>{stats.rejected}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Rejected</p>
          </div>
          <div className="rounded-xl border p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-2xl font-bold" style={{ color: '#6366f1' }}>{stats.waitlist}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Waitlist</p>
          </div>
          <div className="rounded-xl border p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>{stats.average_rating || '-'}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Avg Rating</p>
          </div>
        </div>
      )}

      {/* Filters and Sort */}
      <div className="mb-6 flex gap-4">
        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Filter by Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-2 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="waitlist">Waitlist</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Sort By</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="signup_date">Sign-up Date</option>
            <option value="rating">Rating</option>
            <option value="name">Name</option>
          </select>
        </div>
      </div>

      {/* Signups List */}
      {signups.length === 0 ? (
        <div className="text-center py-12 rounded-xl border" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <p style={{ color: homeTheme.text.secondary }}>No signups yet</p>
        </div>
      ) : (
        <div className="space-y-4">
          {signups.map((signup) => (
            <div
              key={signup.signup_id}
              className="rounded-xl border p-6"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}22`,
              }}
            >
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                    {signup.player_name}
                  </h3>
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    {signup.in_game_name} • {signup.player_email}
                  </p>
                </div>
                {getStatusBadge(signup.status)}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 text-sm">
                {signup.current_rank && (
                  <div>
                    <p className="font-medium" style={{ color: homeTheme.text.secondary }}>Current Rank</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.current_rank}</p>
                  </div>
                )}
                {signup.roles_positions && (
                  <div>
                    <p className="font-medium" style={{ color: homeTheme.text.secondary }}>Roles</p>
                    <p style={{ color: homeTheme.text.primary }}>{signup.roles_positions}</p>
                  </div>
                )}
                {(signup.character_details && signup.character_details.length > 0) || (signup.character_names && signup.character_names.length > 0) || signup.main_characters ? (
                  <div>
                    <p className="font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Mains</p>
                    {signup.character_details && Array.isArray(signup.character_details) && signup.character_details.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {[...signup.character_details]
                          .sort((a: any, b: any) => {
                            // Sort main character first
                            if (a.character_id === signup.main_character_id) return -1;
                            if (b.character_id === signup.main_character_id) return 1;
                            return 0;
                          })
                          .map((char: any) => {
                            const isMain = char.character_id === signup.main_character_id;
                            const iconUrl = (isMain && char.icon_main_url) ? char.icon_main_url : char.icon_url;

                            return iconUrl ? (
                              <div
                                key={char.character_id}
                                className="relative group"
                                title={char.character_name}
                              >
                                <img
                                  src={iconUrl}
                                  alt={char.character_name}
                                  className="w-10 h-10 object-contain rounded-lg border-2 transition-all"
                                  style={{
                                    borderColor: isMain ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                                    boxShadow: isMain ? `0 0 6px ${homeTheme.accents.primary}` : 'none'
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
                                key={char.character_id}
                                className="text-xs px-2 py-1 rounded flex items-center gap-1"
                                style={{
                                  backgroundColor: isMain ? homeTheme.accents.primary : homeTheme.accents.primary + '11',
                                  color: isMain ? 'white' : homeTheme.text.primary,
                                  fontWeight: isMain ? 'bold' : 'normal'
                                }}
                                title={char.character_name}
                              >
                                {isMain && <span style={{ fontSize: '0.7em' }}>★</span>}
                                {char.character_name}
                              </span>
                            );
                          })}
                      </div>
                    ) : signup.character_names && signup.character_names.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {signup.character_names.slice(0, 3).map((name: string) => {
                          const isMain = name === signup.main_character_name;
                          return (
                            <span
                              key={name}
                              className="text-xs px-2 py-1 rounded flex items-center gap-1"
                              style={{
                                backgroundColor: isMain ? homeTheme.accents.primary : homeTheme.accents.primary + '11',
                                color: isMain ? 'white' : homeTheme.text.primary,
                                fontWeight: isMain ? 'bold' : 'normal'
                              }}
                            >
                              {isMain && <span style={{ fontSize: '0.7em' }}>★</span>}
                              {name}
                            </span>
                          );
                        })}
                        {signup.character_names.length > 3 && (
                          <span className="text-xs px-2 py-1" style={{ color: homeTheme.text.muted }}>
                            +{signup.character_names.length - 3}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p style={{ color: homeTheme.text.primary }}>{signup.main_characters}</p>
                    )}
                  </div>
                ) : null}
                <div>
                  <p className="font-medium" style={{ color: homeTheme.text.secondary }}>Signed Up</p>
                  <p style={{ color: homeTheme.text.primary }}>
                    {new Date(signup.signed_up_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              {/* Rating (1-10 slider) */}
              <div className="mb-4">
                <p className="text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Rating</p>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="1"
                    max="10"
                    step="0.5"
                    value={signup.rating ?? 5}
                    onChange={(e) => handleQuickRate(signup.signup_id, parseFloat(e.target.value))}
                    className="w-40 h-2 rounded-lg appearance-none cursor-pointer"
                    style={{
                      background: `linear-gradient(to right, ${getRatingColor(Number(signup.rating) || 5)} 0%, ${getRatingColor(Number(signup.rating) || 5)} ${((Number(signup.rating) || 5) - 1) / 9 * 100}%, #374151 ${((Number(signup.rating) || 5) - 1) / 9 * 100}%, #374151 100%)`,
                    }}
                  />
                  <span
                    className="text-lg font-bold min-w-[3rem] text-center px-2 py-1 rounded"
                    style={{
                      color: getRatingColor(Number(signup.rating) || 5),
                      backgroundColor: `${getRatingColor(Number(signup.rating) || 5)}22`,
                    }}
                  >
                    {signup.rating != null ? Number(signup.rating).toFixed(1) : '-'}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <button
                  onClick={() => setSelectedSignup(signup.signup_id)}
                  className="px-4 py-2 rounded-lg font-medium border transition-colors"
                  style={{
                    borderColor: homeTheme.accents.primary,
                    color: homeTheme.accents.primary,
                  }}
                >
                  View Details {signup.comment_count > 0 && `(${signup.comment_count} comments)`}
                </button>
                {signup.status === 'pending' && (
                  <>
                    <button
                      onClick={() => handleQuickStatus(signup.signup_id, 'accepted')}
                      className="px-4 py-2 rounded-lg font-medium transition-colors"
                      style={{
                        backgroundColor: '#10b981',
                        color: 'white',
                      }}
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => handleQuickStatus(signup.signup_id, 'rejected')}
                      className="px-4 py-2 rounded-lg font-medium transition-colors"
                      style={{
                        backgroundColor: '#ef4444',
                        color: 'white',
                      }}
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Signup Details Modal */}
      {selectedSignup && (
        <SignupDetailsModal
          isOpen={true}
          onClose={() => setSelectedSignup(null)}
          uniId={uniId}
          signupId={selectedSignup}
          onSignupUpdated={fetchSignups}
        />
      )}
    </div>
  );
};

export default TrialSignupsList;
