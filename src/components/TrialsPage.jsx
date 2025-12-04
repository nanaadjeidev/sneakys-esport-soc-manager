import React, { useState } from 'react';

const TrialsPage = () => {
  const [currentRound, setCurrentRound] = useState(1);
  const [playerFilterRole, setPlayerFilterRole] = useState('all');
  const [playerFilterRank, setPlayerFilterRank] = useState('all');
  const [playerFilterAvailability, setPlayerFilterAvailability] = useState('all');
  const [playerNotes, setPlayerNotes] = useState({});
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [collapsedLobbies, setCollapsedLobbies] = useState({});

  // Current game being played (would come from previous page)
  const currentGame = 'overwatch';

  // Game configurations
  const gameConfigs = {
    'splatoon': { name: 'Splatoon', teamSize: 4 },
    'league': { name: 'League of Legends', teamSize: 5 },
    'overwatch': { name: 'Overwatch', teamSize: 5 },
    'siege': { name: 'Rainbow Six Siege', teamSize: 5 },
    'rocketleague': { name: 'Rocket League', teamSize: 3 },
    'csgo': { name: 'CS:GO', teamSize: 5 },
    'valorant': { name: 'Valorant', teamSize: 5 }
  };

  const gameConfig = gameConfigs[currentGame];

  // Lobbies with matches (all same game)
  const dummyLobbies = [
    {
      id: 1,
      name: 'Lobby Alpha',
      matches: [
        {
          id: 1,
          name: 'Match 1',
          teamA: [
            { id: 1, name: 'ShieldHero', rank: 'Diamond', roles: ['Tank'], availability: 'Weekends', comfort: 4, trialRating: 8.5 },
            { id: 2, name: 'DeadEye', rank: 'Diamond', roles: ['Damage'], availability: 'Flexible', comfort: 3, trialRating: 6.5 },
            { id: 3, name: 'PhoenixFlame', rank: 'Gold', roles: ['Damage'], availability: 'Weekdays', comfort: 5, trialRating: 8.0 },
            { id: 4, name: 'MercyMain', rank: 'Platinum', roles: ['Support'], availability: 'Weekends', comfort: 4, trialRating: 7.5 },
            { id: 5, name: 'BapWindow', rank: 'Diamond', roles: ['Support'], availability: 'Evenings', comfort: 3, trialRating: 8.0 }
          ],
          teamB: [
            { id: 6, name: 'BallPlayer', rank: 'Master', roles: ['Tank'], availability: 'Flexible', comfort: 5, trialRating: 9.5 },
            { id: 7, name: 'TracerOTP', rank: 'Gold', roles: ['Damage'], availability: 'Flexible', comfort: 3, trialRating: 7.0 },
            { id: 8, name: 'SojournAim', rank: 'Diamond', roles: ['Damage'], availability: 'Weekends', comfort: 5, trialRating: 8.5 },
            { id: 9, name: 'LucioSpeed', rank: 'Diamond', roles: ['Support'], availability: 'Evenings', comfort: 4, trialRating: 7.5 },
            { id: 10, name: 'AnaSnipes', rank: 'Platinum', roles: ['Support'], availability: 'Flexible', comfort: 5, trialRating: 8.5 }
          ]
        }
      ]
    },
    {
      id: 2,
      name: 'Lobby Beta',
      matches: [
        {
          id: 2,
          name: 'Match 1',
          teamA: [
            { id: 11, name: 'WinstonMain', rank: 'Platinum', roles: ['Tank'], availability: 'Evenings', comfort: 4, trialRating: 7.5 },
            { id: 12, name: 'GenjiBlades', rank: 'Gold', roles: ['Damage'], availability: 'Flexible', comfort: 3, trialRating: 6.0 },
            { id: 13, name: 'WidowHS', rank: 'Platinum', roles: ['Damage'], availability: 'Weekdays', comfort: 4, trialRating: 7.0 },
            { id: 14, name: 'ZenGod', rank: 'Diamond', roles: ['Support'], availability: 'Evenings', comfort: 5, trialRating: 8.0 },
            { id: 15, name: 'MoiraHeals', rank: 'Platinum', roles: ['Support'], availability: 'Flexible', comfort: 4, trialRating: 7.5 }
          ],
          teamB: [
            { id: 16, name: 'ZaryaEnergy', rank: 'Master', roles: ['Tank'], availability: 'Flexible', comfort: 5, trialRating: 9.0 },
            { id: 17, name: 'PharahJustice', rank: 'Diamond', roles: ['Damage'], availability: 'Evenings', comfort: 4, trialRating: 8.0 },
            { id: 18, name: 'AsheCoach', rank: 'Gold', roles: ['Damage'], availability: 'Weekdays', comfort: 3, trialRating: 6.5 },
            { id: 19, name: 'KirikoTP', rank: 'Platinum', roles: ['Support'], availability: 'Flexible', comfort: 4, trialRating: 7.5 },
            { id: 20, name: 'BrigStun', rank: 'Diamond', roles: ['Support'], availability: 'Weekends', comfort: 5, trialRating: 8.0 }
          ]
        }
      ]
    },
    {
      id: 3,
      name: 'Lobby Gamma',
      matches: [
        {
          id: 3,
          name: 'Match 1',
          teamA: [
            { id: 21, name: 'DoomDive', rank: 'Diamond', roles: ['Tank'], availability: 'Evenings', comfort: 4, trialRating: 7.5 },
            { id: 22, name: 'ReaperWrath', rank: 'Diamond', roles: ['Damage'], availability: 'Flexible', comfort: 4, trialRating: 8.0 },
            { id: 23, name: 'JunkTire', rank: 'Gold', roles: ['Damage'], availability: 'Weekdays', comfort: 3, trialRating: 6.0 },
            { id: 24, name: 'IllariBeam', rank: 'Platinum', roles: ['Support'], availability: 'Evenings', comfort: 4, trialRating: 7.0 },
            { id: 25, name: 'LifeWeaver', rank: 'Diamond', roles: ['Support'], availability: 'Flexible', comfort: 3, trialRating: 7.5 }
          ],
          teamB: [
            { id: 26, name: 'MaugaFire', rank: 'Master', roles: ['Tank'], availability: 'Flexible', comfort: 5, trialRating: 9.5 },
            { id: 27, name: 'Soldier76', rank: 'Platinum', roles: ['Damage'], availability: 'Evenings', comfort: 4, trialRating: 7.5 },
            { id: 28, name: 'CassFlash', rank: 'Gold', roles: ['Damage'], availability: 'Weekdays', comfort: 3, trialRating: 6.5 },
            { id: 29, name: 'AnaBio', rank: 'Diamond', roles: ['Support'], availability: 'Flexible', comfort: 5, trialRating: 8.5 },
            { id: 30, name: 'MercyPocket', rank: 'Platinum', roles: ['Support'], availability: 'Weekends', comfort: 4, trialRating: 8.0 }
          ]
        }
      ]
    }
  ];

  // Unassigned players (not in any match yet)
  const unassignedPlayers = [
    { id: 100, name: 'ReinMain', rank: 'Platinum', roles: ['Tank'], availability: 'Weekends', comfort: 3, trialRating: null },
    { id: 101, name: 'HanzoOnly', rank: 'Diamond', roles: ['Damage'], availability: 'Evenings', comfort: 4, trialRating: null },
    { id: 102, name: 'FlexSupport', rank: 'Gold', roles: ['Support'], availability: 'Flexible', comfort: 4, trialRating: null },
    { id: 103, name: 'SymTurrets', rank: 'Platinum', roles: ['Damage'], availability: 'Weekdays', comfort: 3, trialRating: null },
    { id: 104, name: 'DVaMain', rank: 'Diamond', roles: ['Tank'], availability: 'Weekends', comfort: 5, trialRating: null },
    { id: 105, name: 'KirikoFlex', rank: 'Master', roles: ['Support'], availability: 'Flexible', comfort: 5, trialRating: null }
  ];

  // Filter unassigned players
  const filteredPlayers = unassignedPlayers.filter(player => {
    if (playerFilterRole !== 'all' && !player.roles.some(role => role.toLowerCase() === playerFilterRole.toLowerCase())) {
      return false;
    }
    if (playerFilterRank !== 'all' && player.rank.toLowerCase() !== playerFilterRank.toLowerCase()) {
      return false;
    }
    if (playerFilterAvailability !== 'all' && player.availability.toLowerCase() !== playerFilterAvailability.toLowerCase()) {
      return false;
    }
    return true;
  });

  const getComfortColor = (level) => {
    const colors = {
      1: 'bg-red-500',
      2: 'bg-orange-500',
      3: 'bg-yellow-500',
      4: 'bg-lime-500',
      5: 'bg-green-500'
    };
    return colors[level] || 'bg-gray-500';
  };

  const getRatingColor = (rating) => {
    if (rating === null) return 'text-slate-400';
    if (rating >= 9) return 'text-green-400';
    if (rating >= 7.5) return 'text-lime-400';
    if (rating >= 6) return 'text-yellow-400';
    if (rating >= 4) return 'text-orange-400';
    return 'text-red-400';
  };

  const handleAddNote = (playerId) => {
    setEditingNoteId(playerId);
  };

  const handleSaveNote = (playerId, note) => {
    setPlayerNotes({ ...playerNotes, [playerId]: note });
    setEditingNoteId(null);
  };

  const toggleLobby = (lobbyId) => {
    setCollapsedLobbies(prev => ({
      ...prev,
      [lobbyId]: !prev[lobbyId]
    }));
  };

  const handleReportWin = (lobbyId, matchId, team) => {
    // Placeholder for win reporting logic
    alert(`Team ${team} won in ${lobbyId} - ${matchId}`);
  };

  const totalAssignedPlayers = dummyLobbies.reduce((sum, lobby) =>
    sum + lobby.matches.reduce((matchSum, match) =>
      matchSum + match.teamA.length + match.teamB.length, 0), 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-3 sm:p-6">
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-4 sm:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-5xl font-bold mb-1 sm:mb-2 bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              Trials
            </h1>
            <p className="text-sm sm:text-base text-slate-400">Manage and evaluate esports trial participants</p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs sm:text-sm text-slate-400 mb-1">Current Game</p>
            <div className="flex items-center gap-2">
              <p className="text-lg sm:text-2xl font-bold text-blue-300">{gameConfig.name}</p>
              <span className="px-2 sm:px-3 py-1 bg-purple-600/30 text-purple-300 rounded-md border border-purple-500/30 text-xs sm:text-sm">
                {gameConfig.teamSize}v{gameConfig.teamSize}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Round Indicator */}
      <div className="max-w-7xl mx-auto mb-4 sm:mb-6">
        <div className="relative bg-gradient-to-r from-purple-600 to-blue-600 rounded-xl overflow-hidden shadow-2xl">
          <div className="absolute inset-0 bg-black/10"></div>
          <div className="relative px-4 sm:px-8 py-5 sm:py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
              {/* Round Number */}
              <div className="flex items-baseline gap-3">
                <div className="text-base sm:text-lg font-medium text-white/80">Round</div>
                <div className="text-5xl sm:text-6xl font-black tracking-tight">{currentRound}</div>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-6 sm:gap-8">
                <div className="flex flex-col">
                  <div className="text-2xl sm:text-3xl font-bold">{totalAssignedPlayers}</div>
                  <div className="text-xs sm:text-sm font-medium text-white/70 uppercase tracking-wide">In Match</div>
                </div>
                <div className="w-px h-12 bg-white/20"></div>
                <div className="flex flex-col">
                  <div className="text-2xl sm:text-3xl font-bold">{unassignedPlayers.length}</div>
                  <div className="text-xs sm:text-sm font-medium text-white/70 uppercase tracking-wide">Waiting</div>
                </div>
              </div>

              {/* Navigation */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentRound(Math.max(1, currentRound - 1))}
                  disabled={currentRound === 1}
                  className="p-2 sm:p-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-all backdrop-blur-sm border border-white/10"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  onClick={() => setCurrentRound(currentRound + 1)}
                  className="px-4 sm:px-5 py-2 sm:py-2.5 bg-white/10 hover:bg-white/20 rounded-lg transition-all backdrop-blur-sm border border-white/10 font-semibold text-sm sm:text-base"
                >
                  Next Round
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Lobbies Section - Takes 2/3 width */}
        <div className="xl:col-span-2 space-y-4 sm:space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-200 mb-3 sm:mb-4">Active Lobbies</h2>
          {dummyLobbies.map((lobby) => {
            const totalPlayers = lobby.matches.reduce((sum, match) => sum + match.teamA.length + match.teamB.length, 0);

            return (
              <div
                key={lobby.id}
                className="bg-slate-800/50 backdrop-blur-sm rounded-lg border border-slate-700 overflow-hidden"
              >
                {/* Lobby Header */}
                <div
                  className="bg-gradient-to-r from-slate-700 to-slate-800 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-600 cursor-pointer hover:from-slate-600 hover:to-slate-700 transition-colors"
                  onClick={() => toggleLobby(lobby.id)}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-1">
                      <button className="text-slate-400 hover:text-white transition-colors">
                        {collapsedLobbies[lobby.id] ? (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        )}
                      </button>
                      <div>
                        <h3 className="text-lg sm:text-xl font-bold text-blue-300">{lobby.name}</h3>
                        <p className="text-xs sm:text-sm text-slate-400 mt-1">
                          {totalPlayers} players
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                      }}
                      className="bg-slate-700 hover:bg-slate-600 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-medium transition-colors border border-slate-600 text-xs sm:text-sm"
                    >
                      Manual Adjust
                    </button>
                  </div>
                </div>

                {/* Matches */}
                {!collapsedLobbies[lobby.id] && (
                  <div className="p-4 space-y-4">
                    {lobby.matches.map((match) => (
                    <div
                      key={match.id}
                      className="bg-slate-700/30 rounded-lg border border-slate-600 overflow-hidden"
                    >
                      {/* Match Header */}
                      <div className="bg-slate-700/50 px-4 py-2 border-b border-slate-600">
                        <h4 className="font-semibold text-base text-slate-200">{match.name}</h4>
                      </div>

                      {/* Teams Container */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-slate-600">
                        {/* Team A */}
                        <div className="p-3">
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                              <h5 className="font-semibold text-blue-400 text-sm">Team A</h5>
                              <span className="text-xs text-slate-500">({match.teamA.length})</span>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReportWin(lobby.name, match.name, 'A');
                              }}
                              className="bg-blue-600 hover:bg-blue-500 px-2 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Report Win
                            </button>
                          </div>
                          <div className="space-y-2">
                            {match.teamA.map((player) => (
                              <div
                                key={player.id}
                                className="bg-slate-800/50 rounded-lg p-2 sm:p-2.5 border border-slate-600 hover:border-blue-500 transition-colors"
                              >
                                <div className="flex items-start justify-between mb-1.5 gap-2">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                      <h6 className="font-semibold text-xs sm:text-sm text-white truncate">{player.name}</h6>
                                      <span
                                        className={`text-xs font-bold whitespace-nowrap ${getRatingColor(player.trialRating)} cursor-help`}
                                        title="Trial Performance Rating (0-10)"
                                      >
                                        {player.trialRating !== null ? player.trialRating.toFixed(1) : 'N/A'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-blue-300">{player.rank}</p>
                                  </div>
                                  <div
                                    className="flex items-center gap-0.5 flex-shrink-0 cursor-help"
                                    title={`Comfort Level: ${player.comfort}/5`}
                                  >
                                    {[1, 2, 3, 4, 5].map((level) => (
                                      <div
                                        key={level}
                                        className={`w-1.5 h-1.5 rounded-full ${
                                          level <= player.comfort ? getComfortColor(player.comfort) : 'bg-slate-600'
                                        }`}
                                      />
                                    ))}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                                  {player.roles.map((role, idx) => (
                                    <span
                                      key={idx}
                                      className="px-1.5 py-0.5 bg-blue-600/30 text-blue-300 text-xs rounded border border-blue-500/30"
                                    >
                                      {role}
                                    </span>
                                  ))}
                                  <span className="px-1.5 py-0.5 bg-purple-600/20 text-purple-300 text-xs rounded border border-purple-500/20">
                                    {player.availability}
                                  </span>
                                </div>
                                {editingNoteId === player.id ? (
                                  <div className="mt-1.5">
                                    <textarea
                                      autoFocus
                                      defaultValue={playerNotes[player.id] || ''}
                                      onBlur={(e) => handleSaveNote(player.id, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && e.ctrlKey) {
                                          handleSaveNote(player.id, e.target.value);
                                        } else if (e.key === 'Escape') {
                                          setEditingNoteId(null);
                                        }
                                      }}
                                      className="w-full bg-slate-700 border border-slate-500 rounded px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                                      rows="2"
                                      placeholder="Add trial notes (Ctrl+Enter to save, Esc to cancel)"
                                    />
                                  </div>
                                ) : (
                                  <div className="mt-1.5">
                                    {playerNotes[player.id] ? (
                                      <div
                                        onClick={() => handleAddNote(player.id)}
                                        className="text-xs text-slate-300 bg-slate-700/50 rounded px-2 py-1 cursor-pointer hover:bg-slate-700"
                                      >
                                        {playerNotes[player.id]}
                                      </div>
                                    ) : (
                                      <button
                                        onClick={() => handleAddNote(player.id)}
                                        className="text-xs text-slate-500 hover:text-blue-400 transition-colors"
                                      >
                                        + Add trial note
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Team B */}
                        <div className="p-3">
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-orange-500"></div>
                              <h5 className="font-semibold text-orange-400 text-sm">Team B</h5>
                              <span className="text-xs text-slate-500">({match.teamB.length})</span>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReportWin(lobby.name, match.name, 'B');
                              }}
                              className="bg-orange-600 hover:bg-orange-500 px-2 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Report Win
                            </button>
                          </div>
                          <div className="space-y-2">
                            {match.teamB.map((player) => (
                              <div
                                key={player.id}
                                className="bg-slate-800/50 rounded-lg p-2 sm:p-2.5 border border-slate-600 hover:border-orange-500 transition-colors"
                              >
                                <div className="flex items-start justify-between mb-1.5 gap-2">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                      <h6 className="font-semibold text-xs sm:text-sm text-white truncate">{player.name}</h6>
                                      <span
                                        className={`text-xs font-bold whitespace-nowrap ${getRatingColor(player.trialRating)} cursor-help`}
                                        title="Trial Performance Rating (0-10)"
                                      >
                                        {player.trialRating !== null ? player.trialRating.toFixed(1) : 'N/A'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-orange-300">{player.rank}</p>
                                  </div>
                                  <div
                                    className="flex items-center gap-0.5 flex-shrink-0 cursor-help"
                                    title={`Comfort Level: ${player.comfort}/5`}
                                  >
                                    {[1, 2, 3, 4, 5].map((level) => (
                                      <div
                                        key={level}
                                        className={`w-1.5 h-1.5 rounded-full ${
                                          level <= player.comfort ? getComfortColor(player.comfort) : 'bg-slate-600'
                                        }`}
                                      />
                                    ))}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                                  {player.roles.map((role, idx) => (
                                    <span
                                      key={idx}
                                      className="px-1.5 py-0.5 bg-orange-600/30 text-orange-300 text-xs rounded border border-orange-500/30"
                                    >
                                      {role}
                                    </span>
                                  ))}
                                  <span className="px-1.5 py-0.5 bg-purple-600/20 text-purple-300 text-xs rounded border border-purple-500/20">
                                    {player.availability}
                                  </span>
                                </div>
                                {editingNoteId === player.id ? (
                                  <div className="mt-1.5">
                                    <textarea
                                      autoFocus
                                      defaultValue={playerNotes[player.id] || ''}
                                      onBlur={(e) => handleSaveNote(player.id, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && e.ctrlKey) {
                                          handleSaveNote(player.id, e.target.value);
                                        } else if (e.key === 'Escape') {
                                          setEditingNoteId(null);
                                        }
                                      }}
                                      className="w-full bg-slate-700 border border-slate-500 rounded px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                                      rows="2"
                                      placeholder="Add trial notes (Ctrl+Enter to save, Esc to cancel)"
                                    />
                                  </div>
                                ) : (
                                  <div className="mt-1.5">
                                    {playerNotes[player.id] ? (
                                      <div
                                        onClick={() => handleAddNote(player.id)}
                                        className="text-xs text-slate-300 bg-slate-700/50 rounded px-2 py-1 cursor-pointer hover:bg-slate-700"
                                      >
                                        {playerNotes[player.id]}
                                      </div>
                                    ) : (
                                      <button
                                        onClick={() => handleAddNote(player.id)}
                                        className="text-xs text-slate-500 hover:text-orange-400 transition-colors"
                                      >
                                        + Add trial note
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              </div>
            );
          })}
        </div>

        {/* Unassigned Players Section - Takes 1/3 width */}
        <div className="xl:col-span-1">
          <div className="bg-slate-800/50 backdrop-blur-sm rounded-lg border border-slate-700 overflow-hidden sticky top-6">
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-700 to-slate-800 px-4 py-3 border-b border-slate-600">
              <h3 className="text-lg font-bold text-slate-200">Unassigned Players</h3>
              <p className="text-sm text-slate-400 mt-1">{filteredPlayers.length} player{filteredPlayers.length !== 1 ? 's' : ''}</p>
            </div>

            {/* Filters */}
            <div className="p-4 border-b border-slate-600 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
                <select
                  value={playerFilterRole}
                  onChange={(e) => setPlayerFilterRole(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Roles</option>
                  <option value="tank">Tank</option>
                  <option value="damage">Damage</option>
                  <option value="support">Support</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Rank</label>
                <select
                  value={playerFilterRank}
                  onChange={(e) => setPlayerFilterRank(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Ranks</option>
                  <option value="master">Master</option>
                  <option value="diamond">Diamond</option>
                  <option value="platinum">Platinum</option>
                  <option value="gold">Gold</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Availability</label>
                <select
                  value={playerFilterAvailability}
                  onChange={(e) => setPlayerFilterAvailability(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="weekends">Weekends</option>
                  <option value="evenings">Evenings</option>
                  <option value="flexible">Flexible</option>
                </select>
              </div>
            </div>

            {/* Player List */}
            <div className="p-3 space-y-2 max-h-[600px] overflow-y-auto">
              {filteredPlayers.length > 0 ? (
                filteredPlayers.map((player) => (
                  <div
                    key={player.id}
                    className="bg-slate-700/50 rounded-lg p-2.5 sm:p-3 border border-slate-600 hover:border-purple-500 transition-colors"
                  >
                    <div className="flex items-start justify-between mb-2 gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          <h6 className="font-semibold text-xs sm:text-sm text-white truncate">{player.name}</h6>
                          <span
                            className={`text-xs font-bold whitespace-nowrap ${getRatingColor(player.trialRating)} cursor-help`}
                            title="Trial Performance Rating (0-10)"
                          >
                            {player.trialRating !== null ? player.trialRating.toFixed(1) : 'N/A'}
                          </span>
                        </div>
                        <p className="text-xs text-purple-300">{player.rank}</p>
                      </div>
                      <div
                        className="flex items-center gap-0.5 flex-shrink-0 cursor-help"
                        title={`Comfort Level: ${player.comfort}/5`}
                      >
                        {[1, 2, 3, 4, 5].map((level) => (
                          <div
                            key={level}
                            className={`w-1.5 h-1.5 rounded-full ${
                              level <= player.comfort ? getComfortColor(player.comfort) : 'bg-slate-600'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mb-2">
                      {player.roles.map((role, idx) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 bg-purple-600/30 text-purple-300 text-xs rounded border border-purple-500/30"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                    <span className="px-1.5 py-0.5 bg-slate-600/50 text-slate-300 text-xs rounded border border-slate-500/30 inline-block mb-2">
                      {player.availability}
                    </span>
                    {editingNoteId === player.id ? (
                      <div className="mt-1.5">
                        <textarea
                          autoFocus
                          defaultValue={playerNotes[player.id] || ''}
                          onBlur={(e) => handleSaveNote(player.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && e.ctrlKey) {
                              handleSaveNote(player.id, e.target.value);
                            } else if (e.key === 'Escape') {
                              setEditingNoteId(null);
                            }
                          }}
                          className="w-full bg-slate-700 border border-slate-500 rounded px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                          rows="2"
                          placeholder="Add trial notes (Ctrl+Enter to save, Esc to cancel)"
                        />
                      </div>
                    ) : (
                      <div className="mt-1.5">
                        {playerNotes[player.id] ? (
                          <div
                            onClick={() => handleAddNote(player.id)}
                            className="text-xs text-slate-300 bg-slate-700/50 rounded px-2 py-1 cursor-pointer hover:bg-slate-700"
                          >
                            {playerNotes[player.id]}
                          </div>
                        ) : (
                          <button
                            onClick={() => handleAddNote(player.id)}
                            className="text-xs text-slate-500 hover:text-purple-400 transition-colors"
                          >
                            + Add trial note
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-400">
                  <p className="text-sm">No players match filters</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TrialsPage;
