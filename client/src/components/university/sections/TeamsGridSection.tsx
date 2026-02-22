import { Link } from 'react-router-dom';
import { PublicTeam, PublicTeamMember } from '../../../types/universityProfile';

interface TeamsGridSectionProps {
  teams: PublicTeam[];
  accentColor?: string;
  cardColor?: string;
  sectionConfig?: Record<string, unknown>;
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
    <Avatar src={member.avatar_url} name={member.display_name} size={7} />
    <div className="flex-1 min-w-0">
      {member.username ? (
        <Link to={`/user/${member.username}`} className="text-sm font-medium text-white truncate block hover:underline" style={{ color: accentColor }}>
          {member.display_name}
        </Link>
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

const TeamsGridSection = ({ teams, accentColor = '#6366f1', cardColor = '#1e293b', sectionConfig }: TeamsGridSectionProps) => {
  const title = (sectionConfig?.title as string) || 'Our Teams';
  const selectedIds = (sectionConfig?.selected_team_ids as number[]) || [];

  const visibleTeams = selectedIds.length > 0
    ? teams.filter(t => selectedIds.includes(t.team_id))
    : teams;

  const grouped = visibleTeams.reduce<Record<string, PublicTeam[]>>((acc, team) => {
    const key = team.game_name;
    if (!acc[key]) acc[key] = [];
    acc[key].push(team);
    return acc;
  }, {});

  if (visibleTeams.length === 0) {
    return <div className="text-center py-12 text-gray-400">No teams to display yet.</div>;
  }

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <h2 className="text-3xl font-bold text-white mb-8">{title}</h2>
      {Object.entries(grouped).map(([gameName, gameTeams]) => (
        <div key={gameName} className="mb-10">
          <h3 className="text-xl font-semibold mb-4 flex items-center gap-2" style={{ color: accentColor }}>
            {gameTeams[0]?.game_image_url && (
              <img src={gameTeams[0].game_image_url} alt={gameName} className="w-6 h-6 object-contain" />
            )}
            {gameName}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {gameTeams.map((team) => (
              <div key={team.team_id} className="rounded-xl border overflow-hidden flex flex-col"
                style={{ backgroundColor: cardColor, borderColor: `${accentColor}33` }}>

                {/* Team header */}
                <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b"
                  style={{ borderColor: `${accentColor}1a` }}>
                  <h4 className="font-bold text-white text-base leading-tight">{team.team_name}</h4>
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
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

                {/* Footer: member count */}
                <div className="px-5 py-2.5 border-t" style={{ borderColor: `${accentColor}1a` }}>
                  <span className="text-xs" style={{ color: '#64748b' }}>
                    {Number(team.member_count)} {Number(team.member_count) === 1 ? 'member' : 'members'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

export default TeamsGridSection;
