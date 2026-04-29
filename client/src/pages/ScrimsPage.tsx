import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import ScrimRequestCard from '../components/scrims/ScrimRequestCard';
import { MatchCard } from '../components/scrims/MatchCard';
import { ApplicationCard } from '../components/scrims/ApplicationCard';
import { PostRequestModal } from '../components/scrims/PostRequestModal';
import { RecordResultModal } from '../components/scrims/RecordResultModal';
import { getScrimBoard, getMyMatches } from '../services/scrimsService';
import { getGames } from '../services/publicService';
import ParticleBackground from '../components/ParticleBackground';
import GridBackground from '../components/GridBackground';
import homeTheme from '../config/homeTheme';

const REDUCED_GRAPHICS_KEY = 'reducedGraphics';

// ─── Types ──────────────────────────────────────────────────────────────────────

interface ScrimRequest {
  request_id: number;
  team_id: number;
  uni_id: number;
  game_id: number;
  match_type: 'scrim' | 'exhibition';
  message: string | null;
  scheduled_at: string | null;
  status: string;
  created_at: string;
  team_name: string;
  captain_id: number;
  uni_name: string;
  society_name: string | null;
  uni_slug: string | null;
  game_name: string;
  game_image_url: string | null;
  created_by_username: string;
  created_by_name: string;
  application_count?: number;
  best_of: number | null;
  confirm_mode: 'per_game' | 'at_end' | null;
  create_discord_channels: boolean | null;
}

interface Match {
  match_id: number;
  match_type: 'scrim' | 'exhibition';
  scheduled_at: string | null;
  status: string;
  notes: string | null;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenged_name: string;
  challenger_uni: string | null;
  challenged_uni: string | null;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  best_of: number | null;
  confirm_mode: 'per_game' | 'at_end' | null;
  create_discord_channels: boolean | null;
  winner_team_id: number | null;
  score: string | null;
  result_notes: string | null;
  result_status: string | null;
  result_recorded_by: number | null;
}

interface Application {
  application_id: number;
  request_id: number;
  applicant_team_id: number;
  applicant_team_name: string;
  applicant_uni: string;
  applicant_society: string | null;
  message: string | null;
  status: string;
  created_at: string;
  match_type: 'scrim' | 'exhibition';
  scheduled_at: string | null;
  poster_team_id: number;
  poster_team_name: string;
  game_name: string;
  game_image_url: string | null;
}

interface MyApplication {
  application_id: number;
  request_id: number;
  team_id: number;
  status: string;
  created_at: string;
  match_type: string;
  poster_team_name: string;
  poster_uni: string;
}

interface CaptainTeam {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url?: string | null;
}

interface Game {
  game_id: number;
  game_name: string;
  image_url: string | null;
}

// ─── Helpers ────────────────────────────────────────────────────────────────────

const Spinner = () => (
  <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin mx-auto" style={{ borderColor: `${homeTheme.accents.primary} transparent transparent transparent` }} />
);

type Panel = 'board' | 'mine';

// ─── Page ───────────────────────────────────────────────────────────────────────

const ScrimsPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [reducedGraphics, setReducedGraphics] = useState<boolean>(
    () => localStorage.getItem(REDUCED_GRAPHICS_KEY) === 'true'
  );
  const toggleReducedGraphics = () => {
    setReducedGraphics(prev => {
      const next = !prev;
      localStorage.setItem(REDUCED_GRAPHICS_KEY, String(next));
      return next;
    });
  };

  const [requests, setRequests] = useState<ScrimRequest[]>([]);
  const [myMatches, setMyMatches] = useState<Match[]>([]);
  const [incomingApplications, setIncomingApplications] = useState<Application[]>([]);
  const [myApplications, setMyApplications] = useState<MyApplication[]>([]);
  const [captainTeams, setCaptainTeams] = useState<CaptainTeam[]>([]);
  const [games, setGames] = useState<Game[]>([]);

  const [loadingBoard, setLoadingBoard] = useState(true);
  const [loadingMyMatches, setLoadingMyMatches] = useState(false);
  const [myMatchesError, setMyMatchesError] = useState(false);

  const [filterGame, setFilterGame] = useState<number | ''>('');
  const [filterType, setFilterType] = useState<'' | 'scrim' | 'exhibition'>('');

  const [postMode, setPostMode] = useState<'board' | 'invite' | null>(null);
  const [resultMatch, setResultMatch] = useState<Match | null>(null);
  const [activePanel, setActivePanel] = useState<Panel>('board');

  // Fetch board
  const fetchBoard = useCallback(async () => {
    setLoadingBoard(true);
    const params = new URLSearchParams();
    if (filterGame) params.set('game_id', String(filterGame));
    if (filterType) params.set('match_type', filterType);
    try {
      const data = await getScrimBoard(params);
      setRequests((data?.requests as unknown as ScrimRequest[]) || []);
    } catch {
      setRequests([]);
    } finally {
      setLoadingBoard(false);
    }
  }, [filterGame, filterType]);

  // Fetch my matches + applications
  const fetchMyMatches = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingMyMatches(true);
    setMyMatchesError(false);
    try {
      const data = await getMyMatches();
      setMyMatches((data?.matches as unknown as Match[]) || []);
      setCaptainTeams((data?.captain_teams as unknown as CaptainTeam[]) || []);
      setIncomingApplications((data?.incoming_applications as unknown as Application[]) || []);
      setMyApplications((data?.my_applications as unknown as MyApplication[]) || []);
    } catch {
      setMyMatchesError(true);
    } finally {
      setLoadingMyMatches(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    getGames().then(d => setGames((d?.games as unknown as Game[]) || [])).catch(() => {});
  }, []);

  useEffect(() => { fetchBoard(); }, [fetchBoard]);
  useEffect(() => { fetchMyMatches(); }, [fetchMyMatches]);

  const isCaptain = captainTeams.length > 0;

  // Applied request IDs (so ScrimRequestCard can show "Request Sent" state)
  const appliedRequestIds = myApplications.map(a => a.request_id);

  // Badge counts
  const pendingInviteCount = myMatches.filter(m =>
    m.status === 'pending' && captainTeams.some(t => t.team_id === m.challenged_team_id)
  ).length;
  const pendingResultCount = myMatches.filter(m =>
    m.result_status === 'pending' && m.result_recorded_by !== null
  ).length;
  const mineCount = incomingApplications.length + pendingInviteCount + pendingResultCount;

  const refresh = () => { fetchBoard(); fetchMyMatches(); };

  return (
    <div className="relative min-h-screen" style={{ background: homeTheme.background.primary, color: 'var(--text-primary)' }}>

      {!reducedGraphics && (
        <GridBackground
          gridSize={homeTheme.grid.size}
          lineWidth={homeTheme.grid.lineWidth}
          opacity={homeTheme.grid.opacity * 0.5}
          showDots={homeTheme.grid.showDots}
          parallaxSpeed={0}
        />
      )}
      <ParticleBackground
        particleCount={80}
        particleSpeed={0.2}
        connectionDistance={130}
        particleSize={2}
        parallaxSpeed={0.2}
        reducedMode={reducedGraphics}
      />

      <div className="relative z-[2]">

      {/* ── Header ── */}
      <div className="border-b" style={{ borderColor: `${homeTheme.accents.primary}22`, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', backgroundColor: `${homeTheme.background.primary}cc` }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 sm:py-6">
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => navigate('/')}
              className="flex items-center gap-1 text-sm hover:opacity-80 shrink-0"
              style={{ color: 'var(--text-muted)' }}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back
            </button>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Scrims Board</h1>
              <p className="text-sm mt-0.5 hidden sm:block" style={{ color: 'var(--text-muted)' }}>
                Find opponents · arrange matches · track results
              </p>
            </div>
            {isAuthenticated && (
              <div className="flex gap-2 w-full sm:w-auto">
                <button onClick={() => setPostMode('board')}
                  className="flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold text-white min-h-[44px]"
                  style={{ background: `linear-gradient(135deg,${homeTheme.accents.primary},${homeTheme.accents.secondary})` }}>
                  Post Request
                </button>
                <button onClick={() => setPostMode('invite')}
                  className="flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium border min-h-[44px]"
                  style={{ color: homeTheme.text.secondary, borderColor: `${homeTheme.accents.primary}44` }}>
                  Challenge Team
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6">

        {/* My matches fetch error banner */}
        {myMatchesError && (
          <div className="mb-4 px-4 py-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}>
            Could not load your match data. Please refresh the page to try again.
          </div>
        )}

        {/* Mobile tab switcher (captains only) */}
        {isCaptain && (
          <div className="flex md:hidden rounded-xl overflow-hidden border mb-4" style={{ borderColor: 'var(--border)' }}>
            {(['board', 'mine'] as Panel[]).map(p => (
              <button key={p} onClick={() => setActivePanel(p)}
                className="flex-1 py-3 text-sm font-medium transition-colors min-h-[44px]"
                style={{
                  backgroundColor: activePanel === p ? 'var(--surface)' : 'transparent',
                  color: activePanel === p ? 'var(--text-primary)' : 'var(--text-muted)',
                }}>
                {p === 'board' ? 'Open Requests' : 'My Matches'}
                {p === 'mine' && mineCount > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: homeTheme.accents.primary }}>{mineCount}</span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

          {/* ── Left: Open Board ── */}
          <div className={`${isCaptain ? 'md:col-span-2' : 'col-span-full'} ${isCaptain && activePanel === 'mine' ? 'hidden md:block' : ''}`}>

            {/* Filter bar */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mb-4">
              <select
                className="px-3 py-2 sm:py-1.5 rounded-lg text-sm border focus:outline-none min-h-[44px] sm:min-h-0"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                value={filterGame}
                onChange={e => setFilterGame(e.target.value === '' ? '' : Number(e.target.value))}>
                <option value="">All Games</option>
                {games.map(g => <option key={g.game_id} value={g.game_id}>{g.game_name}</option>)}
              </select>
              <select
                className="px-3 py-2 sm:py-1.5 rounded-lg text-sm border focus:outline-none min-h-[44px] sm:min-h-0"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                value={filterType}
                onChange={e => setFilterType(e.target.value as '' | 'scrim' | 'exhibition')}>
                <option value="">All Types</option>
                <option value="scrim">Scrims</option>
                <option value="exhibition">Exhibition</option>
              </select>
            </div>

            {loadingBoard ? (
              <div className="py-12"><Spinner /></div>
            ) : requests.length === 0 ? (
              <div className="py-12 text-center rounded-xl" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
                <p className="text-base font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>No open requests</p>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  {isCaptain ? 'Post a request to find opponents.' : 'Check back later or sign in to post.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map(r => (
                  <ScrimRequestCard
                    key={r.request_id}
                    request={r}
                    captainTeams={captainTeams}
                    appliedRequestIds={appliedRequestIds}
                    onApplied={refresh}
                    onCancelled={refresh}
                  />
                ))}
              </div>
            )}
          </div>

          {/* ── Right: My Matches (captains only) ── */}
          {isCaptain && (
            <div className={`md:col-span-1 ${activePanel === 'board' ? 'hidden md:block' : ''}`}>
              <div className="rounded-xl overflow-hidden" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
                <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: 'var(--border)' }}>
                  <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>My Matches</h2>
                  {mineCount > 0 && (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: homeTheme.accents.primary }}>{mineCount}</span>
                  )}
                </div>

                <div className="p-3 space-y-3 md:max-h-[75vh] md:overflow-y-auto">
                  {loadingMyMatches ? (
                    <div className="py-6"><Spinner /></div>
                  ) : (
                    <>
                      {/* Incoming applications to my board posts */}
                      {incomingApplications.length > 0 && (
                        <div className="space-y-2">
                          {incomingApplications.map(app => (
                            <ApplicationCard
                              key={app.application_id}
                              application={app}
                              onResponded={refresh}
                            />
                          ))}
                        </div>
                      )}

                      {/* My sent applications (pending) */}
                      {myApplications.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] uppercase tracking-widest font-semibold px-1"
                            style={{ color: 'var(--text-muted)' }}>Sent Requests</p>
                          {myApplications.map(app => (
                            <div key={app.application_id}
                              className="px-3 py-2 rounded-lg text-xs"
                              style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
                              <p style={{ color: 'var(--text-secondary)' }}>
                                Requested vs <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{app.poster_team_name}</span>
                              </p>
                              <p style={{ color: 'var(--text-muted)' }}>{app.poster_uni} · waiting…</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Active/upcoming matches */}
                      {myMatches.length > 0 && (
                        <div className="space-y-2.5">
                          {(incomingApplications.length > 0 || myApplications.length > 0) && (
                            <p className="text-[10px] uppercase tracking-widest font-semibold px-1 pt-1"
                              style={{ color: 'var(--text-muted)' }}>Matches</p>
                          )}
                          {myMatches.map(m => (
                            <MatchCard
                              key={m.match_id}
                              match={m}
                              captainTeams={captainTeams}
                              onUpdate={refresh}
                              onRecordResult={(m) => setResultMatch(m)}
                            />
                          ))}
                        </div>
                      )}

                      {incomingApplications.length === 0 && myApplications.length === 0 && myMatches.length === 0 && (
                        <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                          No matches yet. Post a request or challenge a team.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Modals ── */}
      {postMode && (
        <PostRequestModal
          captainTeams={captainTeams}
          initialMode={postMode}
          onClose={() => setPostMode(null)}
          onPosted={refresh}
        />
      )}
      {resultMatch && (
        <RecordResultModal
          match={resultMatch}
          onClose={() => setResultMatch(null)}
          onRecorded={() => { refresh(); setResultMatch(null); }}
        />
      )}
      </div>{/* end z-[2] wrapper */}

      {/* Reduced graphics toggle — fixed bottom-right */}
      <div className="fixed bottom-5 right-5 z-20">
        <button
          onClick={toggleReducedGraphics}
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium shadow-lg backdrop-blur-sm transition-all duration-200 hover:scale-105"
          style={{
            backgroundColor: reducedGraphics ? `${homeTheme.accents.primary}22` : 'var(--bg-secondary)',
            border: `1px solid ${reducedGraphics ? homeTheme.accents.primary + '66' : homeTheme.accents.primary + '33'}`,
            color: reducedGraphics ? homeTheme.accents.primary : homeTheme.text.secondary,
            boxShadow: reducedGraphics ? `0 0 12px ${homeTheme.accents.primary}33` : '0 4px 16px rgba(0,0,0,0.3)',
          }}
          title={reducedGraphics ? 'Reduced graphics on — click to restore full effects' : 'Enable reduced graphics (better performance on slower devices)'}
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
          </svg>
          {reducedGraphics ? 'Low graphics' : 'Reduce graphics'}
        </button>
      </div>
    </div>
  );
};

export default ScrimsPage;
