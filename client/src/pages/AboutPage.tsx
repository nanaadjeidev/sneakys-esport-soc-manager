import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import homeTheme from '../config/homeTheme';
import { getPlatformStats, type PlatformStats } from '../services/publicService';
import { getChangelog, type ChangelogEntry } from '../services/changelogService';
import ParticleBackground from '../components/ParticleBackground';
import GridBackground from '../components/GridBackground';

const useCountUp = (target: number | null) => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (target == null) return;

    const duration = 1200;
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.round(eased * target));

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }, [target]);

  return target == null ? null : count;
};

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'faq', label: 'FAQ' },
  { id: 'changelog', label: 'Changelog' },
] as const;

const missionPoints = [
  'Sneaky\'s Esports Uni Hub is built to centralise the way university esports societies operate, so committees are not juggling spreadsheets, Discord threads, forms, docs, and handover notes across five different places.',
  'The platform connects a web app directly with your Discord server so teams, trials, events, welfare, public pages, and internal committee work can sit in one system.',
  'The platform becomes more useful as more universities adopt it, especially for cross-university scrims, society mail, shared visibility, and a more interconnected university esports ecosystem.',
];

const featureGroups = [
  {
    title: 'Everything in one place',
    icon: 'hub',
    items: [
      'Committee tasks, meetings, welfare logs, trials, teams, templates, public pages, and society data are kept together instead of scattered across separate tools.',
      'Handover quality improves because context is stored structurally rather than relying on memory, screenshots, or private chats.',
      'Historical records remain available for future committees, making it easier to understand what happened, why decisions were made, and how systems were previously configured.',
    ],
  },
  {
    title: 'Deep Discord integration',
    icon: 'discord',
    items: [
      'The platform is meant to work with Discord rather than replace it, including linked roles, synced permissions, Discord event creation, and linked community workflows.',
      'Welfare logs or tickets that started in Discord can be imported into the system and made searchable for continuity.',
      'Trials can announce teams automatically and move players into the correct voice channels, reducing the amount of manual intervention needed during sessions.',
      'Scrims can generate Discord coordination spaces when matches are arranged, making captain-to-captain communication easier.',
    ],
  },
  {
    title: 'Dynamic university websites',
    icon: 'page',
    items: [
      'Each university can have a public-facing page that updates automatically with teams, achievements, articles, announcements, events, and committee information.',
      'The page builder is configurable, so societies are not stuck with a static page that needs manual maintenance every time committee membership or results change.',
      'Members-only sections can exist alongside public sections, giving societies a controlled place to share internal information with their own community.',
    ],
  },
  {
    title: 'Data-driven trials',
    icon: 'trials',
    items: [
      'Trials are one of the core systems: signups, session structure, role definitions, team balancing, performance metrics, and evaluation all happen in the platform.',
      'You can define roles per game, customise team compositions, use presets, and rate players across multiple metrics rather than reducing everything to a single vague impression.',
      'The system already includes predefined characters and roles for supported games, but the structure is still configurable for different communities and formats.',
      'Live trial flows include signup management, lobby management, player placement, team creation, and Discord coordination.',
    ],
  },
  {
    title: 'Cross-university scrims',
    icon: 'scrims',
    items: [
      'Captains can post scrim requests and browse opportunities across universities instead of relying entirely on ad hoc Discord networking.',
      'Society mail gives committees a built-in way to contact other universities directly through the platform, making inter-society communication less fragmented.',
      'Once a scrim is set up, the platform can manage the match workflow and related Discord spaces for both teams.',
      'The system also supports match records and wider coordination tools that help societies stay organised beyond a single message thread and make university esports feel more connected overall.',
    ],
  },
  {
    title: 'Verified access and governance',
    icon: 'shield',
    items: [
      'Members can verify through university email so restricted features are less likely to be opened to random external accounts.',
      'Role-based access controls let committees, reps, captains, admins, and general members access the parts of the system relevant to them.',
      'Manual admin support exists for edge cases such as incomplete role handovers where proof is available but access was not transferred properly.',
    ],
  },
] as const;

const platformAreas = [
  {
    title: 'Committee operations',
    items: [
      'Committee dashboards and role management',
      'Task management and assignment',
      'Meeting management and notes',
      'Audit logs and accountability',
      'Discord configuration and support-server settings',
      'Society mail for direct committee-to-committee communication',
      'Committee year transitions and handovers',
    ],
  },
  {
    title: 'Teams and player management',
    items: [
      'Team creation, categories, captains, rosters, and visibility controls',
      'Player profiles with optional personalisation and privacy controls',
      'Achievements and exhibition records',
      'Public and internal team presentation',
      'Role and permission management for team-related workflows',
    ],
  },
  {
    title: 'University pages and content',
    items: [
      'Customisable public university pages',
      'Articles, announcements, and event sections',
      'Committee and member listings',
      'Internal members-only sections',
      'Media configuration, hero images, and layout controls',
    ],
  },
  {
    title: 'Trials and evaluation',
    items: [
      'Public trial signup pages',
      'Pre-trial setup and custom field support',
      'Role and character-aware balancing',
      'Live trial management and lobby state',
      'Metric-based ratings and trial feedback loops',
      'Template support for repeatable formats',
    ],
  },
  {
    title: 'Events, welfare, and support',
    items: [
      'Event creation, linking, and RSVP support',
      'Welfare concern logging and continuity',
      'Reports and moderation-adjacent workflows',
      'Notifications and reminders',
      'Better continuity around sensitive cases',
    ],
  },
  {
    title: 'Admin and platform tools',
    items: [
      'University management',
      'User management and role assignment',
      'Support-server tools and system configuration',
      'Reports, backups, audit visibility, and platform stats',
      'Reverification and moderation support',
    ],
  },
] as const;

const roleCards = [
  {
    title: 'Committee members',
    items: [
      'Full management access for operational tools, settings, roles, logs, welfare workflows, website content, and trials.',
      'Useful for presidents, secretaries, welfare officers, esports officers, and anyone involved in day-to-day society management.',
    ],
  },
  {
    title: 'Reps and team staff',
    items: [
      'Can manage teams, track achievements, work with trial flows, and handle game-specific organisation depending on permissions.',
      'The trial workflow supports signups, lobbies, team creation, and Discord coordination directly through the platform.',
    ],
  },
  {
    title: 'General members',
    items: [
      'Can access the website, members-only content, dashboards, event and team information, and self-service features tied to their account.',
      'Captains can use scrim tools and match workflows, while ordinary members still benefit from cleaner communication and a clearer society website.',
    ],
  },
] as const;

const realityChecks = [
  'Getting full committee buy-in can still be the hardest part. Even a good system only works if people actually use it consistently.',
  'The platform is still in beta, so there may be bugs or rough edges. The goal is that these are fixable issues rather than critical failures.',
  'Every Discord server is structured a bit differently, so some setups will be easier to integrate than others.',
  'Any system that centralises operations also needs sensible permission setup and good habits, otherwise committees can still create messy data inside a better tool.',
];

const privacyPoints = [
  'Societies control what appears on their public page. Members, committee details, and specific sections can be hidden when needed.',
  'There is a members-only area that can be restricted to users from the same university.',
  'The platform is designed to minimise stored personal data. Typical stored details include email, pronouns, and optional real names.',
  'The intent is to keep data secured in an encrypted, password-protected database and expose only what is necessary for the society to function.',
];

const roadmapPoints = [
  'The intention is to keep maintaining the platform long term rather than treating it as a one-off university submission.',
  'This project has already gone far beyond what a final-year project needed to be. A large amount of time went into making it usable as a real operational system, well past the point needed to satisfy the academic brief.',
  'In practice, that means the platform was built because I care about the problem itself, not just because I needed something to hand in. If anything, I have arguably spent too much time building the application and not enough time writing the report.',
  'If adoption grows, development can expand, but the core functionality is intended to remain accessible.',
  'In the unlikely event that I ever stop maintaining it personally, the plan would be to make the code open source rather than leave societies dependent on a dead private system.',
  'If paid features ever appear, they are intended to be optional extras rather than gatekeeping the core operating system a society needs.',
];

const feedbackPoints = [
  'What helps most right now is realistic usage: real committee workflows, real trial data, real setup friction, and honest feedback on what feels clunky.',
  'Useful feedback includes where terminology is unclear, where setup feels too long, what information is hard to find, and which workflows reduce admin work versus create more of it.',
  'If your society tries it and something feels wrong, that is still valuable. Negative feedback is often more useful than polite silence.',
];

const faqItems = [
  {
    question: 'Is this trying to sell me something?',
    answer: 'Not at this stage. The immediate goal is to get real-world usage, realistic test data, and feedback on how the system feels to use. The project benefits from societies actually trying it, pointing out weak spots, and showing what breaks down in real committee workflows.',
  },
  {
    question: 'What problem is this actually solving?',
    answer: 'Most university esports societies run across a mix of Discord channels, Google Forms, documents, spreadsheets, and informal handover messages. This platform is trying to replace that fragmentation with one operational system that handles teams, trials, welfare, events, website content, and society administration together.',
  },
  {
    question: 'Do we have to stop using Discord?',
    answer: 'No. The platform is built around the assumption that Discord remains the main community space. The point is to integrate with Discord, not replace it, so societies can keep their existing server culture while using stronger structure behind the scenes.',
  },
  {
    question: 'Who is the platform for?',
    answer: 'Committee members, reps, captains, and general members all get value from different parts of it. Committees get management and continuity tools, reps get team and trial workflows, captains get scrim coordination, and members get a cleaner university hub with relevant private and public information.',
  },
  {
    question: 'What games does it support?',
    answer: 'The codebase already includes support structures for multiple games, especially around roles, characters, and trial data. Splatoon, Valorant, Overwatch, Siege, League of Legends, Rocket League, and CS2-related structures are present, and the system is designed to be configurable rather than hard-locked to one format.',
  },
  {
    question: 'How much setup work is involved?',
    answer: 'Setup should be manageable, but there is still real work involved in assigning roles, connecting Discord structures, configuring page content, and getting committee members to use the system consistently. The technology can reduce admin overhead, but it cannot remove the need for some initial organisation.',
  },
  {
    question: 'What happens if our committee changes and access is not handed over properly?',
    answer: 'That can be resolved manually. With proof of handover, roles can be updated directly through the admin backend so a society is not permanently locked out because previous committee members handled access badly.',
  },
  {
    question: 'How does the trials system help beyond normal signups?',
    answer: 'It supports structured signups, game-aware team balancing, metric tracking, role definitions, character support, live lobby organisation, and Discord coordination. The main advantage is reducing trial-day chaos while also capturing better information for decision-making afterward.',
  },
  {
    question: 'How does the scrim system help?',
    answer: 'It gives captains a place to post and browse scrim requests across universities, then helps manage the follow-up once a match is arranged. That reduces the need to coordinate everything manually in scattered Discord DMs or one-off messages.',
  },
  {
    question: 'Can we control what is public?',
    answer: 'Yes. Public pages are configurable, and the platform supports members-only sections as well as controls around visible members, committee information, and other public-facing content.',
  },
  {
    question: 'What personal data is stored?',
    answer: 'The platform aims to keep stored personal data minimal. Common examples are university email, pronouns, and optional real-name fields where useful. The intention is to store only what is needed to run the society properly.',
  },
  {
    question: 'Is it stable enough to use?',
    answer: 'It is usable, but it is still a beta system. That means you should expect some rough edges, occasional bugs, and edge cases that need refinement. The goal is to fix issues quickly rather than pretend they do not exist.',
  },
  {
    question: 'Will this still be maintained after the final-year project ends?',
    answer: 'Yes, that is the intention. This was not built as the minimum needed to pass a module and then abandon it. The system is already much more complex and much more usable than it needed to be for the academic requirement, which is honestly part of why I have barely started the report compared with the amount of application work already done. That only makes sense if the goal is to keep it running and improving beyond the project deadline. In the unlikely event that I ever stop maintaining it, I would rather open source the code than leave it as a dead private project.',
  },
  {
    question: 'Can smaller societies still use it, or is it only for large ones?',
    answer: 'Smaller societies can still benefit because the main problems it addresses, messy handovers, fragmented tools, missing context, and inconsistent access control, are not limited to large communities. The value may just show up differently depending on scale.',
  },
  {
    question: 'What kind of feedback is most useful if we try it?',
    answer: 'The most useful feedback is concrete: where setup is confusing, what permissions feel wrong, which parts of the UI slow you down, what information you expected but could not find, and which workflows save time versus add friction.',
  },
] as const;

const UsersIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
  </svg>
);

const ShieldIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
  </svg>
);

const TargetIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
);

const DocumentIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

const DiscordIcon = () => (
  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515a.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0a12.64 12.64 0 0 0-.617-1.25a.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057a19.9 19.9 0 0 0 5.993 3.03a.078.078 0 0 0 .084-.028a14.09 14.09 0 0 0 1.226-1.994a.076.076 0 0 0-.041-.106a13.107 13.107 0 0 1-1.872-.892a.077.077 0 0 1-.008-.128a10.2 10.2 0 0 0 .372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127a12.299 12.299 0 0 1-1.873.892a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028a19.839 19.839 0 0 0 6.002-3.03a.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
  </svg>
);

const ArchiveIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
  </svg>
);

const GitHubIcon = () => (
  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
    <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
  </svg>
);

const EmailIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const TrophyIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
  </svg>
);

const SparkIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18l-1.813-2.096L5 15l2.187-.904L9 12l.813 2.096L12 15l-2.187.904ZM18 13l-.82 1.88L15 15.7l1.8.82L18 18l.82-1.48 1.8-.82-2.18-.82L18 13ZM12 3l1.286 3.214L16.5 7.5l-3.214 1.286L12 12l-1.286-3.214L7.5 7.5l3.214-1.286L12 3Z" />
  </svg>
);

const iconMap = {
  hub: <ArchiveIcon />,
  discord: <DiscordIcon />,
  page: <DocumentIcon />,
  trials: <TargetIcon />,
  scrims: <UsersIcon />,
  shield: <ShieldIcon />,
} as const;

const cardStyle = {
  backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 62%, transparent)',
  borderColor: `${homeTheme.accents.primary}33`,
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
};

const CountUpStatCell = ({ target, label }: { target: number | null; label: string }) => {
  const count = useCountUp(target);

  return (
    <div className="text-center">
      <div className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: homeTheme.accents.primary }}>
        {count == null ? '-' : count.toLocaleString()}
      </div>
      <div className="text-xs sm:text-sm" style={{ color: homeTheme.text.secondary }}>
        {label}
      </div>
    </div>
  );
};

const BulletList = ({ items }: { items: readonly string[] }) => (
  <ul className="space-y-3">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-3 text-sm sm:text-base leading-relaxed" style={{ color: homeTheme.text.secondary }}>
        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: homeTheme.accents.primary }} />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const SectionShell = ({ title, eyebrow, children }: { title: string; eyebrow?: string; children: ReactNode }) => (
  <section className="mb-12 sm:mb-16">
    {eyebrow ? (
      <p className="text-xs font-semibold uppercase tracking-[0.25em] mb-3" style={{ color: homeTheme.text.muted }}>
        {eyebrow}
      </p>
    ) : null}
    <h2 className="text-2xl sm:text-3xl font-bold mb-5" style={{ color: homeTheme.text.primary }}>
      {title}
    </h2>
    {children}
  </section>
);

const FeatureCard = ({ title, icon, items }: { title: string; icon: ReactNode; items: readonly string[] }) => (
  <div className="rounded-2xl border p-6" style={cardStyle}>
    <div className="flex items-center gap-3 mb-5">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary }}
      >
        {icon}
      </div>
      <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
        {title}
      </h3>
    </div>
    <BulletList items={items} />
  </div>
);

const SimpleCard = ({ title, items }: { title: string; items: readonly string[] }) => (
  <div className="rounded-2xl border p-6" style={cardStyle}>
    <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
      {title}
    </h3>
    <BulletList items={items} />
  </div>
);

const REDUCED_GRAPHICS_KEY = 'reducedGraphics';

const AboutPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as (typeof tabs)[number]['id'] | null) ?? 'overview';
  const [stats, setStats] = useState<PlatformStats | null>(null);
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
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]['id']>(
    tabs.some(t => t.id === initialTab) ? initialTab : 'overview',
  );
  const [openFaqs, setOpenFaqs] = useState<number[]>([0, 1, 2]);
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);
  const [changelogLoading, setChangelogLoading] = useState(false);
  const targetVersion = searchParams.get('v');

  useEffect(() => {
    getPlatformStats()
      .then((data) => {
        if (data) setStats(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab !== 'changelog') return;
    setChangelogLoading(true);
    getChangelog()
      .then(data => setChangelog(data.entries))
      .catch(() => {})
      .finally(() => setChangelogLoading(false));
  }, [activeTab]);

  // Scroll to and highlight a specific version when the list has loaded
  useEffect(() => {
    if (!targetVersion || changelogLoading || changelog.length === 0) return;
    const el = document.getElementById(`changelog-v${targetVersion}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [targetVersion, changelog, changelogLoading]);

  const toggleFaq = (index: number) => {
    setOpenFaqs((current) => (
      current.includes(index)
        ? current.filter((item) => item !== index)
        : [...current, index]
    ));
  };

  return (
    <div className="relative min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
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
        particleCount={120}
        particleSpeed={0.2}
        connectionDistance={150}
        particleSize={2.5}
        parallaxSpeed={0.3}
        reducedMode={reducedGraphics}
      />

      <div className="relative z-[2]">
      <div className="border-b" style={{ borderColor: `${homeTheme.accents.primary}22`, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', backgroundColor: `${homeTheme.background.primary}cc` }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-sm hover:opacity-80 transition-opacity"
            style={{ color: homeTheme.text.muted }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Home
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-20">
        <section className="mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-6" style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary }}>
            <TrophyIcon />
            Final-Year Project
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)] gap-8 items-start">
            <div>
              <h1
                className="text-4xl sm:text-6xl font-extrabold mb-6 tracking-tight"
                style={{
                  background: `linear-gradient(135deg, ${homeTheme.text.primary} 0%, ${homeTheme.accents.primary} 100%)`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                About Sneaky&apos;s Esports Uni Hub
              </h1>

              <div className="rounded-2xl border p-5 sm:p-6 space-y-4 text-base sm:text-lg leading-relaxed" style={{ ...cardStyle, color: homeTheme.text.secondary }}>
                <p>
                  This platform is built to help university esports societies run properly: teams, trials, events, welfare,
                  public pages, Discord integration, society mail, handovers, and day-to-day committee work in one place.
                </p>
                <p>
                  It comes from first-hand experience of how messy student society operations can get when everything is spread
                  across disconnected tools and then handed to a new committee every year. A big part of the long-term value
                  is making university esports feel less isolated and more interconnected between societies.
                </p>
                <p style={{ color: homeTheme.text.primary, fontWeight: 600 }}>
                  The more universities that adopt it, the more useful it becomes for the wider university esports ecosystem.
                </p>
              </div>
            </div>

            <div className="rounded-3xl border p-6 sm:p-7" style={{ ...cardStyle, backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 90%, transparent)' }}>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary }}>
                  <SparkIcon />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: homeTheme.text.muted }}>
                    Why it exists
                  </p>
                  <h2 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                    Built for real committee friction
                  </h2>
                </div>
              </div>
              <BulletList items={missionPoints} />
            </div>
          </div>
        </section>

        <div className="mb-12 sm:mb-16 rounded-2xl p-6 sm:p-8 border backdrop-blur-md" style={cardStyle}>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] mb-6" style={{ color: homeTheme.text.muted }}>
            Platform at a glance
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 sm:gap-8">
            {[
              { key: 'total_users' as keyof PlatformStats, label: 'Users' },
              { key: 'total_universities' as keyof PlatformStats, label: 'Universities' },
              { key: 'total_teams' as keyof PlatformStats, label: 'Teams' },
              { key: 'total_trials_run' as keyof PlatformStats, label: 'Trials Run' },
              { key: 'total_matches_played' as keyof PlatformStats, label: 'Matches Played' },
            ].map(({ key, label }) => (
              <CountUpStatCell key={key} target={stats ? (stats[key] as number) : null} label={label} />
            ))}
          </div>
        </div>

        <div className="mb-10 flex flex-wrap gap-3">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="px-4 py-2.5 rounded-full text-sm font-semibold border transition-all"
                style={{
                  backgroundColor: isActive ? `${homeTheme.accents.primary}18` : 'color-mix(in srgb, var(--bg-secondary) 67%, transparent)',
                  borderColor: isActive ? `${homeTheme.accents.primary}55` : `${homeTheme.accents.primary}22`,
                  color: isActive ? homeTheme.text.primary : homeTheme.text.secondary,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'changelog' ? (
          <section id="changelog" className="space-y-5">
            <div className="rounded-2xl border p-6 sm:p-8" style={cardStyle}>
              <h2 className="text-2xl sm:text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
                Changelog
              </h2>
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: homeTheme.text.secondary }}>
                Platform updates and release notes.
              </p>
            </div>

            {changelogLoading && (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading…</p>
            )}

            {!changelogLoading && changelog.length === 0 && (
              <div className="rounded-2xl border p-8 text-center" style={cardStyle}>
                <p style={{ color: homeTheme.text.muted }}>No changelog entries yet.</p>
              </div>
            )}

            {changelog.map(entry => {
              const isTarget = targetVersion === entry.version;
              return (
              <div
                key={entry.changelog_id}
                id={`changelog-v${entry.version}`}
                className="rounded-2xl border overflow-hidden transition-all"
                style={{
                  ...cardStyle,
                  borderColor: isTarget ? `${homeTheme.accents.primary}88` : cardStyle.borderColor,
                  boxShadow: isTarget ? `0 0 0 2px ${homeTheme.accents.primary}44` : undefined,
                }}
              >
                <div className="px-6 py-4 border-b flex items-center gap-3 flex-wrap" style={{ borderColor: `${homeTheme.accents.primary}18` }}>
                  <span
                    className="text-xs font-mono font-bold px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                  >
                    {entry.version}
                  </span>
                  <h3 className="font-semibold text-base flex-1 min-w-0" style={{ color: homeTheme.text.primary }}>
                    {entry.title}
                  </h3>
                  <span className="text-xs shrink-0" style={{ color: homeTheme.text.muted }}>
                    {new Date(entry.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
                <div
                  className="px-6 py-5 prose prose-invert prose-sm max-w-none"
                  style={{ color: homeTheme.text.secondary }}
                >
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {entry.content}
                  </ReactMarkdown>
                </div>
              </div>
              );
            })}
          </section>
        ) : activeTab === 'overview' ? (
          <>
            <SectionShell title="What it does well" eyebrow="Core strengths">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {featureGroups.map((group) => (
                  <FeatureCard
                    key={group.title}
                    title={group.title}
                    icon={iconMap[group.icon]}
                    items={group.items}
                  />
                ))}
              </div>
            </SectionShell>

            <SectionShell title="Feature coverage" eyebrow="Across the platform">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {platformAreas.map((group) => (
                  <SimpleCard key={group.title} title={group.title} items={group.items} />
                ))}
              </div>
            </SectionShell>

            <SectionShell title="Who it is useful for" eyebrow="By role">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {roleCards.map((card) => (
                  <SimpleCard key={card.title} title={card.title} items={card.items} />
                ))}
              </div>
            </SectionShell>

            <SectionShell title="Continuity and handovers" eyebrow="One of the main reasons it exists">
              <div className="rounded-2xl border p-6 sm:p-8" style={cardStyle}>
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary }}>
                    <ArchiveIcon />
                  </div>
                  <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                    Built so institutional memory survives committee turnover
                  </h3>
                </div>
                <BulletList
                  items={[
                    'A major problem in student-run communities is that important operational context disappears every academic year.',
                    'This platform is deliberately designed so authorised successors can inherit structure, logs, settings, records, and society context instead of starting from scratch.',
                    'If a role handover goes wrong, access can still be corrected manually through the admin backend when there is proof of handover.',
                  ]}
                />
              </div>
            </SectionShell>

            <SectionShell title="Realistic downsides" eyebrow="Things worth knowing">
              <div className="rounded-2xl border p-6 sm:p-8" style={cardStyle}>
                <BulletList items={realityChecks} />
              </div>
            </SectionShell>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-12 sm:mb-16">
              <div className="rounded-2xl border p-6 sm:p-8" style={cardStyle}>
                <h2 className="text-2xl font-bold mb-5" style={{ color: homeTheme.text.primary }}>
                  Privacy and control
                </h2>
                <BulletList items={privacyPoints} />
              </div>

              <div className="rounded-2xl border p-6 sm:p-8" style={cardStyle}>
                <h2 className="text-2xl font-bold mb-5" style={{ color: homeTheme.text.primary }}>
                  Long-term plan
                </h2>
                <BulletList items={roadmapPoints} />
              </div>
            </div>

            <SectionShell title="What helps most if you want to try it" eyebrow="Feedback">
              <div className="rounded-2xl border p-6 sm:p-8" style={cardStyle}>
                <BulletList items={feedbackPoints} />
              </div>
            </SectionShell>
          </>
        ) : (
          <section className="space-y-4" id="faq">
            <div className="rounded-2xl border p-6 sm:p-8" style={cardStyle}>
              <h2 className="text-2xl sm:text-3xl font-bold mb-3" style={{ color: homeTheme.text.primary }}>
                Frequently asked questions
              </h2>
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: homeTheme.text.secondary }}>
                These cover the main questions societies usually have before trying a platform like this: what it is,
                who it is for, how much work setup involves, what happens during handover issues, and what kind of
                feedback is actually useful.
              </p>
            </div>

            {faqItems.map((item, index) => {
              const isOpen = openFaqs.includes(index);

              return (
                <div key={item.question} className="rounded-2xl border overflow-hidden" style={cardStyle}>
                  <button
                    onClick={() => toggleFaq(index)}
                    className="w-full flex items-center justify-between gap-4 text-left px-5 py-4 sm:px-6 sm:py-5"
                    style={{ color: homeTheme.text.primary }}
                  >
                    <span className="text-base sm:text-lg font-semibold">{item.question}</span>
                    <span
                      className="text-xl leading-none transition-transform"
                      style={{
                        color: homeTheme.accents.primary,
                        transform: isOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                      }}
                    >
                      +
                    </span>
                  </button>

                  {isOpen ? (
                    <div className="px-5 pb-5 sm:px-6 sm:pb-6 text-sm sm:text-base leading-relaxed border-t" style={{ color: homeTheme.text.secondary, borderColor: `${homeTheme.accents.primary}18` }}>
                      <p className="pt-4">{item.answer}</p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-14 sm:mt-16">
          {/* Register your university */}
          <div className="rounded-2xl p-6 sm:p-8 border" style={{ backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 65%, transparent)', borderColor: `${homeTheme.accents.primary}33`, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}>
            <h2 className="text-lg font-bold mb-3" style={{ color: homeTheme.text.primary }}>
              Register your university
            </h2>
            <p className="text-sm sm:text-base leading-relaxed mb-4" style={{ color: homeTheme.text.secondary }}>
              To get your university added, email{' '}
              <a href="mailto:admin@esportsunihub.com" className="underline" style={{ color: homeTheme.accents.primary }}>
                admin@esportsunihub.com
              </a>{' '}
              with the subject <span style={{ color: homeTheme.text.primary, fontFamily: 'monospace' }}>New University Request (your university)</span> or DM me directly on Discord. Include:
            </p>
            <ul className="text-sm sm:text-base space-y-1.5 mb-5 list-disc list-inside" style={{ color: homeTheme.text.secondary }}>
              <li>University official name</li>
              <li>Society name</li>
              <li>University email domain (e.g. <span style={{ color: homeTheme.text.primary, fontFamily: 'monospace' }}>port.ac.uk</span>)</li>
              <li>President's Discord username or ID</li>
            </ul>
            <div className="flex flex-wrap gap-3">
              <a
                href="mailto:admin@esportsunihub.com?subject=New%20University%20Request%20(University%20Name)&body=University%20official%20name:%0D%0ASociety%20name:%0D%0AEmail%20domain:%0D%0APresident's%20Discord%20username%20or%20ID:%0D%0A"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all hover:opacity-80 text-sm font-medium"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}12`,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <EmailIcon />
                Email us
              </a>
              {stats?.owner_discord_id && (
                <a
                  href={`https://discord.com/users/${stats.owner_discord_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all hover:opacity-80 text-sm font-medium"
                  style={{
                    backgroundColor: '#5865F218',
                    borderColor: '#5865F233',
                    color: homeTheme.text.primary,
                  }}
                >
                  <span style={{ color: '#5865F2' }}><DiscordIcon /></span>
                  @{stats.owner_discord_username ?? 'sneakyonnightmode'}
                </a>
              )}
            </div>
          </div>

          {/* Get in touch */}
          <div className="rounded-2xl p-6 sm:p-8 border" style={{ backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 65%, transparent)', borderColor: `${homeTheme.accents.primary}33`, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}>
            <h2 className="text-lg font-bold mb-3" style={{ color: homeTheme.text.primary }}>
              Get in touch
            </h2>
            <p className="text-sm sm:text-base leading-relaxed mb-5" style={{ color: homeTheme.text.secondary }}>
              If your society wants to try the platform, give feedback, or report rough edges, contact me directly.
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3">
              <a
                href="mailto:nanaadjei6981@gmail.com"
                className="flex items-center gap-3 px-4 py-3 rounded-xl border transition-all hover:opacity-80 text-sm font-medium"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}12`,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <span style={{ color: homeTheme.accents.primary }}><EmailIcon /></span>
                nanaadjei6981@gmail.com
              </a>
              <a
                href="https://github.com/Sneakynarnar"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-4 py-3 rounded-xl border transition-all hover:opacity-80 text-sm font-medium"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}12`,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <span style={{ color: homeTheme.accents.primary }}><GitHubIcon /></span>
                github.com/Sneakynarnar
              </a>
              {stats?.owner_discord_id && (
                <a
                  href={`https://discord.com/users/${stats.owner_discord_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 px-4 py-3 rounded-xl border transition-all hover:opacity-80 text-sm font-medium"
                  style={{
                    backgroundColor: '#5865F218',
                    borderColor: '#5865F233',
                    color: homeTheme.text.primary,
                  }}
                >
                  <span style={{ color: '#5865F2' }}><DiscordIcon /></span>
                  @{stats.owner_discord_username ?? 'sneakyonnightmode'}
                </a>
              )}
              {stats?.support_server_invite && (
                <a
                  href={stats.support_server_invite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 px-4 py-3 rounded-xl border transition-all hover:opacity-80 text-sm font-medium"
                  style={{
                    backgroundColor: '#5865F218',
                    borderColor: '#5865F233',
                    color: homeTheme.text.primary,
                  }}
                >
                  <span style={{ color: '#5865F2' }}><DiscordIcon /></span>
                  Join the Discord server
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="border-t py-8 px-6 text-center" style={{ borderColor: `${homeTheme.accents.primary}22`, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', backgroundColor: `${homeTheme.background.primary}aa` }}>
        <p className="text-sm" style={{ color: homeTheme.text.muted }}>
          © 2025 Sneaky&apos;s Esports Uni Hub. Built for university esports communities.
        </p>
      </footer>
      </div>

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

export default AboutPage;
