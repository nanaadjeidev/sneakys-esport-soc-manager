import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import homeTheme from '../config/homeTheme';
import { getPlatformStats, PlatformStats } from '../services/publicService';

// Count-up hook — animates from 0 to target over ~1.2s with ease-out cubic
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
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }, [target]);
  return target == null ? null : count;
};

// ─── Icon components ───────────────────────────────────────────────────────────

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

// ─── Count-up stat cell ────────────────────────────────────────────────────────
const CountUpStatCell = ({ target, label }: { target: number | null; label: string }) => {
  const count = useCountUp(target);
  return (
    <div className="text-center">
      <div className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: homeTheme.accents.primary }}>
        {count == null ? '—' : count.toLocaleString()}
      </div>
      <div className="text-xs sm:text-sm" style={{ color: homeTheme.text.secondary }}>{label}</div>
    </div>
  );
};

// ─── Sub-components ────────────────────────────────────────────────────────────

const SectionCard = ({ icon, title, items }: { icon: React.ReactNode; title: string; items: string[] }) => (
  <div
    className="rounded-2xl p-6 sm:p-8 border"
    style={{
      backgroundColor: `${homeTheme.background.secondary}cc`,
      borderColor: `${homeTheme.accents.primary}22`,
    }}
  >
    <div className="flex items-center gap-3 mb-5">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
      >
        {icon}
      </div>
      <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>{title}</h3>
    </div>
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2.5 text-sm" style={{ color: homeTheme.text.secondary }}>
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: homeTheme.accents.primary }} />
          {item}
        </li>
      ))}
    </ul>
  </div>
);

const ProseSection = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="mb-10 sm:mb-14">
    <h2 className="text-xl sm:text-2xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
      {title}
    </h2>
    <div className="space-y-3 text-sm sm:text-base leading-relaxed" style={{ color: homeTheme.text.secondary }}>
      {children}
    </div>
  </div>
);

// ─── Page ──────────────────────────────────────────────────────────────────────

const AboutPage = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<PlatformStats | null>(null);

  useEffect(() => {
    getPlatformStats()
      .then(d => { if (d) setStats(d); })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>

      {/* Back nav */}
      <div className="border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-8 py-4">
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

      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-12 sm:py-20">

        {/* Hero */}
        <div className="mb-14 sm:mb-20">
          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-6"
            style={{ backgroundColor: `${homeTheme.accents.primary}18`, color: homeTheme.accents.primary }}
          >
            <TrophyIcon />
            Final-Year Project
          </div>
          <h1
            className="text-3xl sm:text-5xl font-extrabold mb-6 tracking-tight"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.text.primary} 0%, ${homeTheme.accents.primary} 100%)`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            Sneaky's Esports<br />Uni Hub
          </h1>
          <p className="text-base sm:text-xl leading-relaxed max-w-2xl" style={{ color: homeTheme.text.secondary }}>
            A platform built to help university esports societies run properly.
            The name comes from my nickname, Sneaky.
          </p>
        </div>

        {/* Live Stats */}
        <div
          className="mb-14 sm:mb-20 rounded-2xl p-6 sm:p-8 border"
          style={{
            backgroundColor: `${homeTheme.background.secondary}cc`,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest mb-6" style={{ color: homeTheme.text.muted }}>
            Platform at a glance
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 sm:gap-8">
            {[
              { key: 'total_users' as keyof PlatformStats,          label: 'Users' },
              { key: 'total_universities' as keyof PlatformStats,   label: 'Universities' },
              { key: 'total_teams' as keyof PlatformStats,          label: 'Teams' },
              { key: 'total_trials_run' as keyof PlatformStats,     label: 'Trials Run' },
              { key: 'total_matches_played' as keyof PlatformStats, label: 'Matches Played' },
            ].map(({ key, label }) => (
              <CountUpStatCell key={key} target={stats ? (stats[key] as number) : null} label={label} />
            ))}
          </div>
        </div>

        {/* Origin */}
        <ProseSection title="Where it came from">
          <p>
            What started as a final-year project became a full system designed to solve real organisational
            problems I kept seeing in student esports. I wanted to build infrastructure that student
            committees could actually rely on, not just another tool that gets abandoned after one academic year.
          </p>
          <p>
            University esports has grown quickly, but most societies still operate across scattered spreadsheets,
            Discord threads, Google Forms, and informal processes. It works until it doesn't. Context gets lost.
            Decisions are hard to track. New committees inherit chaos.
          </p>
          <p style={{ color: homeTheme.accents.primary, fontWeight: 600 }}>
            I built this to change that.
          </p>
        </ProseSection>

        {/* Core functionality cards */}
        <div className="mb-14">
          <h2 className="text-xl sm:text-2xl font-bold mb-6" style={{ color: homeTheme.text.primary }}>
            Core Functionality
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SectionCard
              icon={<UsersIcon />}
              title="Committee Organisation"
              items={[
                'Internal committee dashboards',
                'Role-based access controls',
                'Welfare tracking logs for ongoing concerns',
                'Historical context for future committees',
              ]}
            />
            <SectionCard
              icon={<ShieldIcon />}
              title="Team & Match Management"
              items={[
                'Create and manage competitive teams across games',
                'Scrim and exhibition match coordination',
                'Result tracking and public exhibition records',
                'Historical player records across academic years',
              ]}
            />
            <SectionCard
              icon={<TargetIcon />}
              title="Player Trials"
              items={[
                'Structured sign-up and evaluation workflows',
                'Performance tracking during tryouts',
                'Role and character-based team building',
                'Drag-and-drop team arrangement tools',
              ]}
            />
            <SectionCard
              icon={<DocumentIcon />}
              title="University Public Pages"
              items={[
                'A dedicated public webpage for every society',
                'Showcase teams, achievements, events, and articles',
                'Customisable layout with a visual page builder',
                'Committee-only internal sections',
              ]}
            />
          </div>
          <p className="mt-4 text-sm" style={{ color: homeTheme.text.muted }}>
            Everything lives in one system so committees are not constantly switching tools.
          </p>
        </div>

        {/* Welfare */}
        <ProseSection title="Committee Organisation and Welfare">
          <p>
            Running an esports society is more than picking teams. Committees handle welfare concerns,
            inter-society communication, scheduling, disciplinary issues, event planning, and day-to-day
            operations. That work is often undocumented or buried in private chats.
          </p>
          <p>
            Welfare tracking is particularly important. Committees regularly deal with player conflicts,
            wellbeing concerns, and sensitive situations. Instead of relying on fragmented messages,
            the system allows these issues to be logged securely and handled with continuity and accountability.
          </p>
        </ProseSection>

        {/* Discord */}
        <div
          className="rounded-2xl p-6 sm:p-8 border mb-14"
          style={{
            backgroundColor: `${homeTheme.background.secondary}cc`,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(88,101,242,0.18)', color: '#7289da' }}
            >
              <DiscordIcon />
            </div>
            <h2 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
              Discord Integration and Deep Linking
            </h2>
          </div>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: homeTheme.text.secondary }}>
            University esports lives on Discord. Ignoring that reality would make no sense. The platform
            supports Discord server deep linking, allowing societies to connect their operational system
            directly with their community space. Rather than replacing Discord, the system complements it.
            Organising internally through the platform while still using Discord as the primary communication hub.
          </p>
        </div>

        {/* Continuity */}
        <div
          className="rounded-2xl p-6 sm:p-8 border mb-14"
          style={{
            backgroundColor: `${homeTheme.background.secondary}cc`,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
            >
              <ArchiveIcon />
            </div>
            <h2 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
              Built for Continuity
            </h2>
          </div>
          <p className="text-sm sm:text-base leading-relaxed mb-3" style={{ color: homeTheme.text.secondary }}>
            One of the biggest problems in student-run organisations is turnover. Every year, new people
            step in and try to reconstruct how things were previously managed.
          </p>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: homeTheme.text.secondary }}>
            I designed this platform so knowledge does not disappear when committee members graduate. Data,
            structure, welfare logs, and organisational context remain accessible to authorised successors.
            That continuity matters for fairness, professionalism, and player trust.
          </p>
        </div>

        {/* Vision */}
        <ProseSection title="The Vision">
          <p>
            I developed Sneaky's Esports Uni Hub as my final-year university project, based on first-hand
            experience within UK university esports communities. It started with a simple thought: there
            has to be a better way to run this.
          </p>
          <p>
            My long-term goal is to continue expanding the platform with deeper analytics, improved
            feedback workflows, and stronger inter-university connectivity. University esports is no
            longer casual. The systems behind it should reflect that.
          </p>
        </ProseSection>

        {/* Contact */}
        <div
          className="rounded-2xl p-6 sm:p-8 border"
          style={{
            backgroundColor: `${homeTheme.background.secondary}cc`,
            borderColor: `${homeTheme.accents.primary}33`,
          }}
        >
          <h2 className="text-lg font-bold mb-5" style={{ color: homeTheme.text.primary }}>Get in Touch</h2>
          <div className="flex flex-col sm:flex-row gap-4">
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
          </div>
        </div>

      </div>

      {/* Footer */}
      <footer
        className="border-t py-8 px-6 text-center"
        style={{ borderColor: `${homeTheme.accents.primary}22` }}
      >
        <p className="text-sm" style={{ color: homeTheme.text.muted }}>
          © 2025 Sneaky's Esports Uni Hub. Built for university esports communities.
        </p>
      </footer>

    </div>
  );
};

export default AboutPage;
