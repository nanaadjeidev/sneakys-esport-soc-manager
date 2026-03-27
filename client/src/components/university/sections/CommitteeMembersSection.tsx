import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PageSection, PublicCommitteeMember } from '../../../types/universityProfile';
import { getUniversityCommittee, CommitteeYearPublic } from '../../../services/publicService';
import SectionHeading from './SectionHeading';

interface CommitteeMembersSectionProps {
  section: PageSection;
  accentColor?: string;
  cardColor?: string;
  uniSlug: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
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
    return <img src={src} alt={name} className={`${sz} rounded-full object-cover shrink-0 ring-2`} style={{ outline: `2px solid ${accentColor}33` }} />;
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

const ChevronIcon = ({ open }: { open: boolean }) => (
  <svg
    className={`w-4 h-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
  </svg>
);

type GroupedRole = { roleId: number; roleName: string; members: PublicCommitteeMember[] };

function groupByRole(members: PublicCommitteeMember[]): GroupedRole[] {
  const grouped: GroupedRole[] = [];
  for (const m of members) {
    const existing = grouped.find(g => g.roleId === m.role_id);
    if (existing) {
      existing.members.push(m);
    } else {
      grouped.push({ roleId: m.role_id, roleName: m.role_name, members: [m] });
    }
  }
  return grouped;
}

// ── Grid layout (default): centered avatar cards grouped by role ──────────────

const GridMemberCard = ({
  member,
  showNames,
  accentColor,
  cardColor,
}: {
  member: PublicCommitteeMember;
  showNames: boolean;
  accentColor: string;
  cardColor: string;
}) => {
  const card = (
    <div
      className="rounded-xl p-5 flex flex-col items-center text-center border transition-all duration-200 hover:scale-105"
      style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
    >
      <Avatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} size={14} />
      {showNames ? (
        <p className="mt-3 text-sm font-semibold text-white truncate w-full">{member.display_name}</p>
      ) : (
        <p className="mt-3 text-xs text-gray-500">Committee Member</p>
      )}
      {member.custom_description && (
        <p className="mt-1 text-xs leading-relaxed italic" style={{ color: `${accentColor}99` }}>
          "{member.custom_description}"
        </p>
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
};

const GridRoleGroup = ({
  group,
  showNames,
  accentColor,
  cardColor,
}: {
  group: GroupedRole;
  showNames: boolean;
  accentColor: string;
  cardColor: string;
}) => (
  <div className="mb-10">
    <h3 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: accentColor }}>
      {group.roleName}
    </h3>
    <div className="flex flex-wrap justify-center gap-4">
      {group.members.map(member => (
        <div key={`${member.user_id}-${member.role_id}`} className="w-[calc(50%-0.5rem)] sm:w-36 md:w-40">
          <GridMemberCard
            member={member}
            showNames={showNames}
            accentColor={accentColor}
            cardColor={cardColor}
          />
        </div>
      ))}
    </div>
  </div>
);

// ── List layout: horizontal row per member, avatar left + info right ──────────

const ListRoleGroup = ({
  group,
  showNames,
  accentColor,
  cardColor,
}: {
  group: GroupedRole;
  showNames: boolean;
  accentColor: string;
  cardColor: string;
}) => (
  <div className="mb-8">
    <h3 className="text-sm font-semibold uppercase tracking-widest mb-3" style={{ color: accentColor }}>
      {group.roleName}
    </h3>
    <div className="space-y-2">
      {group.members.map(member => {
        const content = (
          <div
            className="flex items-center gap-3 p-3 rounded-xl border transition-all duration-150 hover:opacity-80"
            style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
          >
            <Avatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} size={10} />
            <div className="flex-1 min-w-0">
              {showNames ? (
                <p className="text-sm font-semibold text-white truncate">{member.display_name}</p>
              ) : (
                <p className="text-sm text-gray-500">Committee Member</p>
              )}
              {member.custom_description && (
                <p className="text-xs italic mt-0.5 line-clamp-2" style={{ color: `${accentColor}99` }}>
                  "{member.custom_description}"
                </p>
              )}
            </div>
          </div>
        );
        if (showNames && member.username) {
          return (
            <Link key={`${member.user_id}-${member.role_id}`} to={`/user/${member.username}`} className="block">
              {content}
            </Link>
          );
        }
        return <div key={`${member.user_id}-${member.role_id}`}>{content}</div>;
      })}
    </div>
  </div>
);

// ── Cards-with-role layout: flat grid, role pill inside each card ─────────────

const CardsWithRoleGrid = ({
  grouped,
  showNames,
  accentColor,
  cardColor,
}: {
  grouped: GroupedRole[];
  showNames: boolean;
  accentColor: string;
  cardColor: string;
}) => {
  const allWithRoles = grouped.flatMap(g =>
    g.members.map(m => ({ ...m, roleName: g.roleName }))
  );

  return (
    <div className="flex flex-wrap justify-center gap-4 mb-10">
      {allWithRoles.map(member => {
        const card = (
          <div
            className="rounded-xl p-4 flex flex-col items-center text-center border transition-all duration-200 hover:scale-105"
            style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
          >
            <Avatar src={member.avatar_url} name={member.display_name} accentColor={accentColor} size={12} />
            <span
              className="mt-2 text-xs font-semibold px-2 py-0.5 rounded-full"
              style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
            >
              {member.roleName}
            </span>
            {showNames ? (
              <p className="mt-1.5 text-sm font-semibold text-white truncate w-full">{member.display_name}</p>
            ) : (
              <p className="mt-1.5 text-xs text-gray-500">Committee Member</p>
            )}
            {member.custom_description && (
              <p className="mt-1 text-xs leading-relaxed italic" style={{ color: `${accentColor}99` }}>
                "{member.custom_description}"
              </p>
            )}
          </div>
        );
        if (showNames && member.username) {
          return (
            <Link key={`${member.user_id}-${member.role_id}`} to={`/user/${member.username}`} className="block w-[calc(50%-0.5rem)] sm:w-36 md:w-40">
              {card}
            </Link>
          );
        }
        return (
          <div key={`${member.user_id}-${member.role_id}`} className="w-[calc(50%-0.5rem)] sm:w-36 md:w-40">
            {card}
          </div>
        );
      })}
    </div>
  );
};

// ── Past committee section (shared across layouts) ───────────────────────────

const PastCommitteeSection = ({
  pastYears,
  showNames,
  accentColor,
  cardColor,
  layout,
  expandedPastYears,
  onToggle,
}: {
  pastYears: CommitteeYearPublic[];
  showNames: boolean;
  accentColor: string;
  cardColor: string;
  layout: string;
  expandedPastYears: Set<number>;
  onToggle: (id: number) => void;
}) => (
  <div className="mt-10 space-y-3">
    <h3 className="text-lg font-semibold text-gray-400 uppercase tracking-widest text-sm mb-4">
      Past Committees
    </h3>
    {pastYears.map(year => {
      const isOpen = expandedPastYears.has(year.year_id);
      const pastGrouped = groupByRole(year.members ?? []);
      return (
        <div
          key={year.year_id}
          className="rounded-xl border overflow-hidden"
          style={{ borderColor: `${accentColor}22` }}
        >
          <button
            onClick={() => onToggle(year.year_id)}
            className="w-full flex items-center justify-between px-5 py-4 text-left transition-colors"
            style={{ backgroundColor: `${accentColor}0d` }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}1a`; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}0d`; }}
          >
            <span className="font-semibold text-white">{year.year_label} Committee</span>
            <div className="flex items-center gap-3">
              {year.members && year.members.length > 0 && (
                <span className="text-xs" style={{ color: accentColor }}>
                  {year.members.length} {year.members.length === 1 ? 'member' : 'members'}
                </span>
              )}
              <span style={{ color: accentColor }}>
                <ChevronIcon open={isOpen} />
              </span>
            </div>
          </button>
          {isOpen && (
            <div className="px-5 py-5" style={{ backgroundColor: `${accentColor}08` }}>
              {pastGrouped.length > 0 ? (
                layout === 'list' ? (
                  pastGrouped.map(group => (
                    <ListRoleGroup key={group.roleId} group={group} showNames={showNames} accentColor={accentColor} cardColor={cardColor} />
                  ))
                ) : layout === 'cards_with_role' ? (
                  <CardsWithRoleGrid grouped={pastGrouped} showNames={showNames} accentColor={accentColor} cardColor={cardColor} />
                ) : (
                  pastGrouped.map(group => (
                    <GridRoleGroup key={group.roleId} group={group} showNames={showNames} accentColor={accentColor} cardColor={cardColor} />
                  ))
                )
              ) : (
                <p className="text-sm text-gray-500">No member data for this year.</p>
              )}
            </div>
          )}
        </div>
      );
    })}
  </div>
);

const INITIAL_ROLES_SHOWN = 3;

const CommitteeMembersSection = ({
  section,
  accentColor = '#6366f1',
  cardColor = '#1e293b',
  uniSlug,
  subtitleStyle,
  isPremium = false,
}: CommitteeMembersSectionProps) => {
  const [currentMembers, setCurrentMembers] = useState<PublicCommitteeMember[]>([]);
  const [currentYear, setCurrentYear] = useState<CommitteeYearPublic | null>(null);
  const [pastYears, setPastYears] = useState<CommitteeYearPublic[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAllCurrent, setShowAllCurrent] = useState(false);
  const [expandedPastYears, setExpandedPastYears] = useState<Set<number>>(new Set());

  const title = (section.config?.title as string) || 'Meet the Committee';
  const showNames = section.config?.show_names !== false;
  const layout = (section.config?.layout as string) || 'grid';
  const centered = section.config?.centered !== false;

  useEffect(() => {
    getUniversityCommittee(uniSlug)
      .then(d => {
        if (d) {
          setCurrentMembers(d.committee ?? []);
          setCurrentYear(d.current_year ?? null);
          setPastYears(d.past_years ?? []);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [uniSlug]);

  const togglePastYear = (yearId: number) => {
    setExpandedPastYears(prev => {
      const next = new Set(prev);
      if (next.has(yearId)) next.delete(yearId);
      else next.add(yearId);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className={`py-10 px-4${centered ? ' max-w-7xl mx-auto' : ''}`}>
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

  if (currentMembers.length === 0 && pastYears.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400">No committee members listed yet.</div>
    );
  }

  const grouped = groupByRole(currentMembers);
  const visibleGroups = showAllCurrent ? grouped : grouped.slice(0, INITIAL_ROLES_SHOWN);
  const hasMore = grouped.length > INITIAL_ROLES_SHOWN;

  return (
    <div className={`py-10 px-4${centered ? ' max-w-7xl mx-auto' : ''}`}>
      {/* Section title + year badge */}
      <div className="flex flex-wrap items-center gap-3 mb-8">
        <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="flex-1" />
        {currentYear && (
          <span
            className="text-xs font-semibold px-2.5 py-1 rounded-full"
            style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
          >
            {currentYear.year_label}
          </span>
        )}
      </div>

      {/* Current committee */}
      {layout === 'list' ? (
        visibleGroups.map(group => (
          <ListRoleGroup key={group.roleId} group={group} showNames={showNames} accentColor={accentColor} cardColor={cardColor} />
        ))
      ) : layout === 'cards_with_role' ? (
        <CardsWithRoleGrid grouped={visibleGroups} showNames={showNames} accentColor={accentColor} cardColor={cardColor} />
      ) : (
        visibleGroups.map(group => (
          <GridRoleGroup key={group.roleId} group={group} showNames={showNames} accentColor={accentColor} cardColor={cardColor} />
        ))
      )}

      {hasMore && (
        <div className="text-center mt-2 mb-8">
          <button
            onClick={() => setShowAllCurrent(!showAllCurrent)}
            className="px-5 py-2 rounded-lg text-sm font-medium transition-colors"
            style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}33`; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}22`; }}
          >
            {showAllCurrent ? 'Show Less' : `Show More (${grouped.length - INITIAL_ROLES_SHOWN} more)`}
          </button>
        </div>
      )}

      {/* Past committees */}
      {pastYears.length > 0 && (
        <PastCommitteeSection
          pastYears={pastYears}
          showNames={showNames}
          accentColor={accentColor}
          cardColor={cardColor}
          layout={layout}
          expandedPastYears={expandedPastYears}
          onToggle={togglePastYear}
        />
      )}
    </div>
  );
};

export default CommitteeMembersSection;
