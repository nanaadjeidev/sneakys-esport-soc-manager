import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';

interface PlayerMain {
  id: string;
  name: string;
  icon: string;
  icon_main?: string;
}

interface GameRank {
  rank_id: number;
  rank_name: string;
  rank_tier?: string | null;
  icon_url?: string | null;
  display_name: string;
}

interface Signup {
  signup_id: number;
  player_name: string;
  in_game_name: string;
  current_rank: string;
  roles: string;
  rating: number | null;
  pre_trial_rank: number | null;
  mains: PlayerMain[];
  signed_up_at: string;
  gameRank?: GameRank | null;
}

interface Trial {
  trial_session_id: number;
  title: string;
  status: string;
  game_id: number;
  game_name: string;
}

// Color coding for 1-10 rating scale
const getRatingColor = (rating: number): string => {
  if (rating < 3) return '#ef4444';      // red
  if (rating < 5) return '#f97316';      // orange
  if (rating < 7) return '#eab308';      // yellow
  if (rating < 9) return '#84cc16';      // lime
  return '#22c55e';                       // green
};

// Static player card (no drag)
const PlayerCard: React.FC<{
  signup: Signup;
  index: number;
}> = ({ signup, index }) => {
  return (
    <div
      className="flex items-center gap-4 p-4 rounded-lg border mb-2"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
    >
      {/* Rank Number */}
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0"
        style={{
          backgroundColor: `${homeTheme.accents.primary}22`,
          color: homeTheme.accents.primary,
        }}
      >
        {index + 1}
      </div>

      {/* Player Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-bold truncate" style={{ color: homeTheme.text.primary }}>
            {signup.in_game_name || signup.player_name}
          </span>
          <span className="text-sm flex-shrink-0" style={{ color: homeTheme.text.muted }}>
            ({signup.player_name})
          </span>
        </div>
        <div className="flex items-center gap-3 mt-1 text-sm">
          {/* Game Rank with Icon */}
          <div className="flex items-center gap-1">
            {signup.gameRank?.icon_url ? (
              <img
                src={signup.gameRank.icon_url}
                alt={signup.gameRank.display_name}
                className="w-5 h-5 object-contain"
                title={signup.gameRank.display_name}
              />
            ) : null}
            <span style={{ color: homeTheme.text.secondary }}>
              {signup.gameRank?.display_name || signup.current_rank}
            </span>
          </div>
          {signup.roles && (
            <span style={{ color: homeTheme.text.muted }}>
              {signup.roles}
            </span>
          )}
        </div>
      </div>

      {/* Mains */}
      {signup.mains && signup.mains.length > 0 && (
        <div className="flex items-center gap-1 flex-shrink-0">
          {signup.mains.slice(0, 3).map((main, idx) => (
            <img
              key={main.id}
              src={idx === 0 && main.icon_main ? main.icon_main : main.icon}
              alt={main.name}
              title={main.name}
              className="w-8 h-8 rounded border"
              style={{
                borderColor: idx === 0 ? '#eab308' : `${homeTheme.accents.primary}33`,
              }}
            />
          ))}
          {signup.mains.length > 3 && (
            <span className="text-xs" style={{ color: homeTheme.text.muted }}>
              +{signup.mains.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Rating */}
      <div className="text-center flex-shrink-0">
        {signup.rating != null ? (
          <span
            className="text-lg font-bold px-3 py-1 rounded"
            style={{
              color: getRatingColor(Number(signup.rating)),
              backgroundColor: `${getRatingColor(Number(signup.rating))}22`,
            }}
          >
            {Number(signup.rating).toFixed(1)}
          </span>
        ) : (
          <span className="text-sm" style={{ color: homeTheme.text.muted }}>
            Not rated
          </span>
        )}
      </div>
    </div>
  );
};

const PreTrialPage: React.FC = () => {
  const { uni_id, trial_session_id } = useParams<{ uni_id: string; trial_session_id: string }>();
  const navigate = useNavigate();

  const [trial, setTrial] = useState<Trial | null>(null);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lobbyCount, setLobbyCount] = useState<number>(2);

  useEffect(() => {
    fetchPreTrialData();
  }, [uni_id, trial_session_id]);

  const fetchPreTrialData = async () => {
    try {
      const response = await fetch(
        `/api/committee/${uni_id}/trials/${trial_session_id}/pre-trial`,
        { credentials: 'include' }
      );

      if (!response.ok) {
        if (response.status === 403) {
          setError('You do not have permission to access this trial');
          return;
        }
        throw new Error('Failed to fetch pre-trial data');
      }

      const data = await response.json();
      setTrial(data.trial);
      // Sort by rating descending (unrated players last)
      const sorted = [...data.signups].sort((a: Signup, b: Signup) => {
        if (a.rating == null && b.rating == null) return 0;
        if (a.rating == null) return 1;
        if (b.rating == null) return -1;
        return Number(b.rating) - Number(a.rating);
      });
      setSignups(sorted);
      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleStartTrials = async () => {
    if (!confirm('Are you sure you want to start trials? This will lock signups and open the trials organiser.')) {
      return;
    }

    try {
      const response = await fetch(
        `/api/committee/${uni_id}/trials/${trial_session_id}/start`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ lobby_count: lobbyCount }),
        }
      );

      if (response.ok) {
        navigate(`/committee/${uni_id}/trials/${trial_session_id}/organise`);
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to start trials');
      }
    } catch (err) {
      alert('Failed to start trials');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
          <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading pre-trial data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center">
          <p style={{ color: '#ef4444' }}>{error}</p>
          <button
            onClick={() => navigate(-1)}
            className="mt-4 px-4 py-2 rounded-lg"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const ratedCount = signups.filter(s => s.rating != null).length;

  return (
    <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 mb-4 text-sm font-medium transition-colors"
            style={{ color: homeTheme.accents.primary }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Signups
          </button>

          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.text.primary }}>
                Pre-Trial Setup
              </h1>
              <p className="mt-1" style={{ color: homeTheme.text.secondary }}>
                {trial?.title} - {trial?.game_name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Lobby Count Selector */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="lobbyCount"
                  className="text-sm font-medium"
                  style={{ color: homeTheme.text.secondary }}
                >
                  Lobbies:
                </label>
                <select
                  id="lobbyCount"
                  value={lobbyCount}
                  onChange={(e) => setLobbyCount(parseInt(e.target.value))}
                  className="px-3 py-2 rounded-lg border text-sm font-medium"
                  style={{
                    backgroundColor: homeTheme.background.secondary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map(num => (
                    <option key={num} value={num}>{num}</option>
                  ))}
                </select>
              </div>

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
            </div>
          </div>
        </div>

        {/* Info Banner */}
        <div
          className="mb-6 p-4 rounded-xl border"
          style={{
            backgroundColor: `${homeTheme.accents.primary}08`,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <div className="flex gap-3">
            <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" stroke={homeTheme.accents.primary} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="text-sm" style={{ color: homeTheme.text.secondary }}>
              <p className="font-medium mb-1" style={{ color: homeTheme.text.primary }}>How ratings work</p>
              <p>
                Players are ordered by the rating you gave them on the signups page. These ratings (1-10) are used
                to seed initial team matchups when using <strong>Auto Assign</strong> in the trials organiser, creating
                fair matches before the system has any match data. After matches are played, TrueSkill takes over and
                balances teams based on actual performance.
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="flex flex-wrap gap-3 sm:gap-4 mb-6">
          <div
            className="px-4 py-2 rounded-lg"
            style={{ backgroundColor: homeTheme.background.secondary }}
          >
            <span className="font-bold" style={{ color: homeTheme.accents.primary }}>
              {signups.length}
            </span>
            <span className="ml-2" style={{ color: homeTheme.text.secondary }}>
              accepted players
            </span>
          </div>
          <div
            className="px-4 py-2 rounded-lg"
            style={{ backgroundColor: homeTheme.background.secondary }}
          >
            <span className="font-bold" style={{ color: homeTheme.text.primary }}>
              {ratedCount}
            </span>
            <span className="ml-2" style={{ color: homeTheme.text.secondary }}>
              rated
            </span>
          </div>
          {ratedCount < signups.length && (
            <div
              className="px-4 py-2 rounded-lg"
              style={{ backgroundColor: '#f59e0b22' }}
            >
              <span className="font-bold" style={{ color: '#f59e0b' }}>
                {signups.length - ratedCount}
              </span>
              <span className="ml-2" style={{ color: '#f59e0b' }}>
                unrated — will be treated as average skill
              </span>
            </div>
          )}
        </div>

        {/* Player List */}
        {signups.length === 0 ? (
          <div
            className="text-center py-12 rounded-xl border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            <p style={{ color: homeTheme.text.secondary }}>
              No accepted players yet. Accept some signups first.
            </p>
          </div>
        ) : (
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            {signups.map((signup, index) => (
              <PlayerCard
                key={signup.signup_id}
                signup={signup}
                index={index}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default PreTrialPage;
