import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicTeam, PublicTeamMember } from '../../../types/universityProfile';
import { UserHoverCard } from '../../shared/UserHoverCard';
import { TeamHoverCard } from '../../shared/TeamHoverCard';
import SectionHeading from './SectionHeading';

interface ExhibitionRecord {
  team_id: number;
  wins: number;
  losses: number;
  draws: number;
}

interface TeamsGridSectionProps {
  teams: PublicTeam[];
  accentColor?: string;
  cardColor?: string;
  sectionConfig?: Record<string, unknown>;
  exhibitionRecords?: ExhibitionRecord[];
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const Avatar = ({ src, name, size = 8 }: { src: string | null; name: string; size?: number }) => {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const sz = `w-${size} h-${size}`;
  if (src) {
    return <img src={src} alt={name} className={`${sz} rounded-full object-cover shrink-0`} />;
  }
  return (
    <div className={`${sz} rounded-full shrink-0 flex items-center justify-center text-xs font-bold`}
      style={{ backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8' }}>
      {initials || '?'}
    </div>
  );
};

const MemberRow = ({ member, accentColor }: { member: PublicTeamMember; accentColor: string }) => (
  <div className="flex items-center gap-2.5 py-1.5">
    {member.username ? (
      <Link to={`/user/${member.username}`} className="shrink-0">
        <Avatar src={member.avatar_url} name={member.display_name} size={7} />
      </Link>
    ) : (
      <Avatar src={member.avatar_url} name={member.display_name} size={7} />
    )}
    <div className="flex-1 min-w-0">
      {member.username ? (
        <UserHoverCard username={member.username}>
          <Link to={`/user/${member.username}`} className="text-sm font-medium truncate block hover:underline underline-offset-2" style={{ color: accentColor }}>
            {member.display_name}
          </Link>
        </UserHoverCard>
      ) : (
        <span className="text-sm font-medium text-white truncate block">{member.display_name}</span>
      )}
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      {member.is_captain && (
        <span className="text-xs px-1.5 py-0.5 rounded font-semibold"
          style={{ backgroundColor: `${accentColor}25`, color: accentColor }}>
          Captain
        </span>
      )}
      {member.player_role && (
        <span className="text-xs px-1.5 py-0.5 rounded text-gray-400"
          style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
          {member.player_role}
        </span>
      )}
    </div>
  </div>
);

const TeamCard = ({ team, accentColor, cardColor, record }: {
  team: PublicTeam;
  accentColor: string;
  cardColor: string;
  record?: ExhibitionRecord;
}) => (
  <div className="rounded-xl border overflow-hidden flex flex-col"
    style={{ backgroundColor: cardColor, borderColor: `${accentColor}33` }}>

    {/* Team header */}
    <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b"
      style={{ borderColor: `${accentColor}1a` }}>
      <div className="flex-1 min-w-0">
        <h4 className="font-bold text-white text-base leading-tight">
          <TeamHoverCard teamId={team.team_id}>{team.team_name}</TeamHoverCard>
        </h4>
        {record && (record.wins + record.losses + record.draws) > 0 && (
          <div className="flex items-center gap-1 mt-1">
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ backgroundColor: 'rgba(34,197,94,0.15)', color: '#4ade80' }}>
              {record.wins}W
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: '#f87171' }}>
              {record.losses}L
            </span>
            {record.draws > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                style={{ backgroundColor: 'rgba(100,116,139,0.15)', color: '#94a3b8' }}>
                {record.draws}D
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 shrink-0 ml-2">
        {team.category_name && (
          <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
            style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#fbbf24', border: '1px solid rgba(234,179,8,0.2)' }}>
            {team.category_name}{team.category_rank ? ` · #${team.category_rank}` : ''}
          </span>
        )}
        {team.team_rating && (
          <span className="text-xs px-2 py-0.5 rounded-full font-medium"
            style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.25)' }}>
            {team.team_rating} Team
          </span>
        )}
        {team.team_type === 'alumni' && (
          <span className="text-xs px-2 py-0.5 rounded-full font-medium"
            style={{ backgroundColor: '#64748b22', color: '#94a3b8' }}>
            Alumni
          </span>
        )}
      </div>
    </div>

    {/* Roster */}
    <div className="px-5 py-2 flex-1">
      {team.members && team.members.length > 0 ? (
        <div>
          {team.members.map((m, i) => (
            <div key={m.user_id} style={i > 0 ? { borderTop: '1px solid rgba(255,255,255,0.05)' } : undefined}>
              <MemberRow member={m} accentColor={accentColor} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs py-3" style={{ color: '#64748b' }}>No roster listed</p>
      )}
    </div>

    {/* Footer: member count + NSE/NUEL badges + team page link */}
    <div className="px-5 py-2.5 border-t flex items-center gap-2 flex-wrap" style={{ borderColor: `${accentColor}1a` }}>
      <span className="text-xs" style={{ color: '#64748b' }}>
        {Number(team.member_count)} {Number(team.member_count) === 1 ? 'member' : 'members'}
      </span>
      {team.nse_link && (
        <a href={team.nse_link} target="_blank" rel="noopener noreferrer"
          className="text-xs px-1.5 py-0.5 rounded font-semibold hover:opacity-80 transition-opacity"
          style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}>
          NSE ↗
        </a>
      )}
      {team.nuel_link && (
        <a href={team.nuel_link} target="_blank" rel="noopener noreferrer"
          className="text-xs px-1.5 py-0.5 rounded font-semibold hover:opacity-80 transition-opacity"
          style={{ backgroundColor: 'rgba(139,92,246,0.15)', color: '#c4b5fd' }}>
          NUEL ↗
        </a>
      )}
      <Link to={`/team/${team.team_id}`}
        className="text-xs font-medium hover:underline underline-offset-2 ml-auto"
        style={{ color: accentColor }}>
        View Team →
      </Link>
    </div>
  </div>
);

const TeamsGameGroup = ({ gameName, gameTeams, accentColor, cardColor, exhibitionRecords }: {
  gameName: string;
  gameTeams: PublicTeam[];
  accentColor: string;
  cardColor: string;
  exhibitionRecords: ExhibitionRecord[];
}) => (
  <div className="mb-10">
    <h3 className="text-xl font-semibold mb-4 flex items-center gap-2" style={{ color: accentColor }}>
      {gameTeams[0]?.game_image_url && (
        <img src={gameTeams[0].game_image_url} alt={gameName} className="w-6 h-6 object-contain" />
      )}
      {gameName}
    </h3>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {gameTeams.map((team) => {
        const record = exhibitionRecords.find(r => r.team_id === team.team_id);
        return <TeamCard key={team.team_id} team={team} accentColor={accentColor} cardColor={cardColor} record={record} />;
      })}
    </div>
  </div>
);

const groupByGame = (teams: PublicTeam[]) =>
  teams.reduce<Record<string, PublicTeam[]>>((acc, team) => {
    if (!acc[team.game_name]) acc[team.game_name] = [];
    acc[team.game_name].push(team);
    return acc;
  }, {});

const TeamsGridSection = ({ teams, accentColor = '#6366f1', cardColor = '#1e293b', sectionConfig, exhibitionRecords = [], subtitleStyle, isPremium = false }: TeamsGridSectionProps) => {
  const [showInactive, setShowInactive] = useState(false);

  const title = (sectionConfig?.title as string) || 'Our Teams';
  const displayMode = (sectionConfig?.display_mode as string) || 'all';
  const selectedIds = (sectionConfig?.selected_team_ids as number[]) || [];
  const categoryId = (sectionConfig?.category_id as number) || null;

  let visibleTeams: PublicTeam[];
  if (displayMode === 'category' && categoryId != null) {
    visibleTeams = teams
      .filter(t => t.category_id === categoryId)
      .sort((a, b) => (a.category_rank ?? 9999) - (b.category_rank ?? 9999));
  } else if (displayMode === 'custom' && selectedIds.length > 0) {
    const idOrder = selectedIds.reduce<Record<number, number>>((acc, id, i) => { acc[id] = i; return acc; }, {});
    visibleTeams = teams
      .filter(t => selectedIds.includes(t.team_id))
      .sort((a, b) => (idOrder[a.team_id] ?? 999) - (idOrder[b.team_id] ?? 999));
  } else {
    visibleTeams = teams;
  }

  const activeTeams = visibleTeams.filter(t => t.is_active !== false);
  const inactiveTeams = visibleTeams.filter(t => t.is_active === false);

  const activeGrouped = groupByGame(activeTeams);
  const inactiveGrouped = groupByGame(inactiveTeams);

  if (visibleTeams.length === 0) {
    return <div className="text-center py-12 text-gray-400">No teams to display yet.</div>;
  }

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} />

      {/* Active teams — or empty state when all are inactive */}
      {activeTeams.length === 0 && inactiveTeams.length > 0 && (
        <p className="text-gray-400 text-sm mb-4">No active teams at the moment.</p>
      )}
      {Object.entries(activeGrouped).map(([gameName, gameTeams]) => (
        <TeamsGameGroup
          key={gameName}
          gameName={gameName}
          gameTeams={gameTeams}
          accentColor={accentColor}
          cardColor={cardColor}
          exhibitionRecords={exhibitionRecords}
        />
      ))}

      {/* Inactive teams — collapsed by default */}
      {inactiveTeams.length > 0 && (
        <div className="mt-6">
          {showInactive && (
            <div className="opacity-70 mb-4">
              {Object.entries(inactiveGrouped).map(([gameName, gameTeams]) => (
                <TeamsGameGroup
                  key={gameName}
                  gameName={gameName}
                  gameTeams={gameTeams}
                  accentColor={accentColor}
                  cardColor={cardColor}
                  exhibitionRecords={exhibitionRecords}
                />
              ))}
            </div>
          )}
          <button
            onClick={() => setShowInactive(prev => !prev)}
            className="text-sm font-medium transition-colors px-3 py-1 rounded-full border"
            style={{
              color: '#64748b',
              borderColor: '#64748b33',
              backgroundColor: showInactive ? '#64748b18' : 'transparent',
            }}
          >
            {showInactive ? 'Hide inactive teams' : `Show inactive teams (${inactiveTeams.length})`}
          </button>
        </div>
      )}
    </div>
  );
};

export default TeamsGridSection;
