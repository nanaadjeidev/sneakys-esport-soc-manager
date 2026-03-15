import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PageSection, PublicCommitteeMember } from '../../../types/universityProfile';
import { getUniversityCommittee } from '../../../services/publicService';

interface CommitteeMembersSectionProps {
  section: PageSection;
  accentColor?: string;
  cardColor?: string;
  uniSlug: string;
}

const Avatar = ({
  src,
  name,
  accentColor,
  size = 14,
}: {
  src: string | null;
  name: string;
  accentColor: string;
  size?: number;
}) => {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const sz = `w-${size} h-${size}`;
  if (src) {
    return <img src={src} alt={name} className={`${sz} rounded-full object-cover shrink-0 ring-2`} style={{ ringColor: `${accentColor}33` }} />;
  }
  return (
    <div
      className={`${sz} rounded-full shrink-0 flex items-center justify-center text-sm font-bold`}
      style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
    >
      {initials || '?'}
    </div>
  );
};

const INITIAL_ROLES_SHOWN = 3;

const CommitteeMembersSection = ({
  section,
  accentColor = '#6366f1',
  cardColor = '#1e293b',
  uniSlug,
}: CommitteeMembersSectionProps) => {
  const [members, setMembers] = useState<PublicCommitteeMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

  const title = (section.config?.title as string) || 'Meet the Committee';
  const showNames = section.config?.show_names !== false; // default true

  useEffect(() => {
    getUniversityCommittee(uniSlug)
      .then(d => setMembers((d?.committee ?? []) as unknown as PublicCommitteeMember[]))
      .catch(() => setMembers([]))
      .finally(() => setIsLoading(false));
  }, [uniSlug]);

  if (isLoading) {
    return (
      <div className="py-10 px-4 max-w-7xl mx-auto">
        <div className="h-8 w-48 rounded mb-8 animate-pulse" style={{ backgroundColor: `${accentColor}22` }} />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="rounded-xl p-5 animate-pulse" style={{ backgroundColor: cardColor }}>
              <div className="w-14 h-14 rounded-full mx-auto mb-3" style={{ backgroundColor: `${accentColor}22` }} />
              <div className="h-3 w-20 rounded mx-auto mb-2" style={{ backgroundColor: `${accentColor}22` }} />
              <div className="h-3 w-14 rounded mx-auto" style={{ backgroundColor: `${accentColor}11` }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (members.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400">No committee members listed yet.</div>
    );
  }

  // Group by role, preserving order (role_order ASC)
  const grouped: { roleId: number; roleName: string; members: PublicCommitteeMember[] }[] = [];
  for (const m of members) {
    const existing = grouped.find(g => g.roleId === m.role_id);
    if (existing) {
      existing.members.push(m);
    } else {
      grouped.push({ roleId: m.role_id, roleName: m.role_name, members: [m] });
    }
  }

  const visibleGroups = showAll ? grouped : grouped.slice(0, INITIAL_ROLES_SHOWN);
  const hasMore = grouped.length > INITIAL_ROLES_SHOWN;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <h2 className="text-3xl font-bold text-white mb-8">{title}</h2>

      {visibleGroups.map(group => (
        <div key={group.roleId} className="mb-10">
          <h3 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: accentColor }}>
            {group.roleName}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {group.members.map(member => {
              const card = (
                <div
                  className="rounded-xl p-5 flex flex-col items-center text-center border transition-all duration-200 hover:scale-105"
                  style={{
                    backgroundColor: cardColor,
                    borderColor: `${accentColor}22`,
                  }}
                >
                  <Avatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} size={14} />
                  {showNames && (
                    <p className="mt-3 text-sm font-semibold text-white truncate w-full">{member.display_name}</p>
                  )}
                  {!showNames && (
                    <p className="mt-3 text-xs text-gray-500">Committee Member</p>
                  )}
                </div>
              );

              if (showNames && member.username) {
                return (
                  <Link key={member.user_id} to={`/user/${member.username}`} className="block">
                    {card}
                  </Link>
                );
              }
              return <div key={member.user_id}>{card}</div>;
            })}
          </div>
        </div>
      ))}

      {hasMore && (
        <div className="text-center mt-2">
          <button
            onClick={() => setShowAll(!showAll)}
            className="px-5 py-2 rounded-lg text-sm font-medium transition-colors"
            style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}33`; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}22`; }}
          >
            {showAll ? 'Show Less' : `Show More (${grouped.length - INITIAL_ROLES_SHOWN} more)`}
          </button>
        </div>
      )}
    </div>
  );
};

export default CommitteeMembersSection;
