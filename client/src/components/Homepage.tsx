import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import ParticleBackground from './ParticleBackground';
import GridBackground from './GridBackground';
import Navbar from './Navbar';
import homeTheme from '../config/homeTheme';
import { getPlatformStats } from '../services/publicService';

interface Stats {
  total_users: number;
  total_universities: number;
  total_teams: number;
  total_trials_run: number;
  total_matches_played: number;
}

const REDUCED_GRAPHICS_KEY = 'reducedGraphics';

const Homepage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, login, user } = useAuth();
  const { mode } = useTheme();

  const [stats, setStats] = useState<Stats | null>(null);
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

  useEffect(() => {
    getPlatformStats()
      .then((d: unknown) => { if (d) setStats(d as Stats); })
      .catch(() => {});
  }, []);

  return (
    <div className="relative min-h-[100svh] w-full overflow-hidden">
      {/* Grid Background - hidden in reduced graphics mode */}
      {!reducedGraphics && (
        <GridBackground
          gridSize={homeTheme.grid.size}
          lineWidth={homeTheme.grid.lineWidth}
          opacity={homeTheme.grid.opacity}
          showDots={homeTheme.grid.showDots}
          parallaxSpeed={homeTheme.parallax.grid}
        />
      )}

      {/* Particle Background */}
      <ParticleBackground
        particleCount={120}
        particleSpeed={0.2}
        connectionDistance={120}
        particleSize={2.5}
        parallaxSpeed={homeTheme.parallax.particles}
        reducedMode={reducedGraphics}
      />

      {/* Navbar */}
      <Navbar />

      {/* Hero Section */}
      <section className="relative z-10 min-h-[100svh] flex items-start md:items-center justify-center px-4 sm:px-6 pt-24 pb-12 md:pt-24">
        <div className="max-w-6xl mx-auto text-center">
          {/* Main Heading */}
          <div className="mb-8 animate-fade-in-up">
            <h1
              className="text-4xl sm:text-5xl md:text-7xl lg:text-8xl font-extrabold mb-6 tracking-tight"
              style={mode === 'dark' ? {
                background: `linear-gradient(135deg, ${homeTheme.text.primary} 0%, ${homeTheme.accents.primary} 100%)`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              } : {
                color: 'var(--text-primary)',
              }}
            >
              Sneaky's Esports
              <br />
              <span style={{ color: homeTheme.accents.primary }}>Uni Hub</span>
            </h1>

            <p
              className="text-lg sm:text-xl md:text-2xl mb-4 font-light max-w-3xl mx-auto leading-relaxed px-4"
              style={{ color: homeTheme.text.secondary }}
            >
              The all-in-one platform for managing your university esports society
            </p>

            <p
              className="text-xs sm:text-sm md:text-base max-w-2xl mx-auto px-4"
              style={{ color: homeTheme.text.muted }}
            >
              Committee management • Team organisation • Player trials • Discord integration
            </p>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-center mb-16 animate-fade-in-up-delay">
            {!isAuthenticated ? (
              <>
                <button
                  onClick={login}
                  className="group relative px-8 py-4 rounded-xl font-semibold text-base transition-all duration-300 transform hover:scale-105 hover:shadow-2xl flex items-center gap-3 min-w-[220px] justify-center overflow-hidden"
                  style={{
                    backgroundColor: homeTheme.buttons.discord.background,
                    color: homeTheme.buttons.discord.text,
                  }}
                >
                  <div className="absolute inset-0 bg-white opacity-0 group-hover:opacity-10 transition-opacity"></div>
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515a.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0a12.64 12.64 0 0 0-.617-1.25a.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057a19.9 19.9 0 0 0 5.993 3.03a.078.078 0 0 0 .084-.028a14.09 14.09 0 0 0 1.226-1.994a.076.076 0 0 0-.041-.106a13.107 13.107 0 0 1-1.872-.892a.077.077 0 0 1-.008-.128a10.2 10.2 0 0 0 .372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127a12.299 12.299 0 0 1-1.873.892a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028a19.839 19.839 0 0 0 6.002-3.03a.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419c0-1.333.956-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419c0-1.333.955-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.946 2.418-2.157 2.418z"/>
                  </svg>
                  <span className="relative z-10">Sign in with Discord</span>
                </button>

                <button
                  onClick={() => navigate('/universities')}
                  className="group relative px-8 py-4 rounded-xl font-semibold text-base transition-all duration-300 transform hover:scale-105 border-2 min-w-[220px] backdrop-blur-sm"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 60%, transparent)',
                    borderColor: homeTheme.accents.primary,
                    color: homeTheme.text.primary,
                  }}
                >
                  <span className="relative z-10">Browse Universities</span>
                </button>
              </>
            ) : (
              <div className="flex flex-col sm:flex-row gap-3 items-center">
                {user?.uni_id && (
                  <a
                    href={`/university/${user.uni_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative px-8 py-4 rounded-xl font-semibold text-base transition-all duration-300 transform hover:scale-105 border-2 min-w-[220px] backdrop-blur-sm text-center"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 60%, transparent)',
                      borderColor: homeTheme.accents.primary,
                      color: homeTheme.text.primary,
                    }}
                  >
                    Go to Uni Page →
                  </a>
                )}
                <button
                  onClick={() => navigate('/dashboard')}
                  className="group relative px-8 py-4 rounded-xl font-semibold text-base transition-all duration-300 transform hover:scale-105 border-2 min-w-[220px] backdrop-blur-sm"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 60%, transparent)',
                    borderColor: homeTheme.accents.primary,
                    color: homeTheme.text.primary,
                  }}
                >
                  Go to Dashboard
                </button>
              </div>
            )}
          </div>

          {/* Stats Row */}
          <div className="mb-16 animate-fade-in-up-delay-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-6 px-4">
              <StatCard target={stats?.total_users ?? null} label="Users" />
              <StatCard target={stats?.total_universities ?? null} label="Universities" />
              <StatCard target={stats?.total_teams ?? null} label="Teams" />
              <StatCard target={stats?.total_trials_run ?? null} label="Trials Run" />
              <StatCard target={stats?.total_matches_played ?? null} label="Matches Played" />
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="relative z-10 py-12 sm:py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2
              className="text-3xl md:text-4xl font-bold mb-4"
              style={{ color: homeTheme.text.primary }}
            >
              Everything you need to run your society
            </h2>
            <p
              className="text-lg max-w-2xl mx-auto"
              style={{ color: homeTheme.text.secondary }}
            >
              Powerful tools designed specifically for university esports communities
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <FeatureCard
              icon={
                <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              }
              title="Committee Management"
              description="Organise roles, track member responsibilities, and streamline society operations with ease"
            />
            <FeatureCard
              icon={
                <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              }
              title="Team Organisation"
              description="Create and manage competitive teams across multiple games. Track performance and player stats"
            />
            <FeatureCard
              icon={
                <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              }
              title="Player Trials"
              description="Run structured tryouts, evaluate performance, and build championship-caliber rosters"
            />
          </div>
        </div>
      </section>

      {/* Integration Section */}
      <section className="relative z-10 py-12 sm:py-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div
            className="p-12 rounded-2xl backdrop-blur-md border"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 65%, transparent)',
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            <h3
              className="text-2xl md:text-3xl font-bold mb-4"
              style={{ color: homeTheme.text.primary }}
            >
              Seamless Discord Integration
            </h3>
            <p
              className="text-lg mb-6"
              style={{ color: homeTheme.text.secondary }}
            >
              Connect your Discord server and manage everything in one place.
              Sync roles, track engagement, and streamline communication.
            </p>
            <div className="flex items-center justify-center gap-6 text-sm" style={{ color: homeTheme.text.muted }}>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: homeTheme.accents.tertiary }}></span>
                NSE Compatible
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: homeTheme.accents.tertiary }}></span>
                NUEL Integrated
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: homeTheme.accents.tertiary }}></span>
                Multi-game Support
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 py-8 px-6 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            © 2025 SneakyUniHub. Built for university esports communities.
          </p>
          <p className="text-xs mt-1" style={{ color: homeTheme.text.muted, opacity: 0.5 }}>
            v{__APP_VERSION__}
          </p>
          <div className="mt-3 flex justify-center gap-4">
            <a href="/privacy" className="text-xs underline" style={{ color: homeTheme.text.muted, opacity: 0.6 }}>
              Privacy Policy
            </a>
          </div>
        </div>
      </footer>

      {/* Reduced graphics toggle - fixed bottom-right, visible but unobtrusive */}
      <div className="fixed bottom-5 right-5 z-20">
        <button
          onClick={toggleReducedGraphics}
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium shadow-lg backdrop-blur-sm transition-all duration-200 hover:scale-105"
          style={{
            backgroundColor: reducedGraphics
              ? `${homeTheme.accents.primary}22`
              : 'var(--bg-secondary)',
            border: `1px solid ${reducedGraphics ? homeTheme.accents.primary + '66' : homeTheme.accents.primary + '33'}`,
            color: reducedGraphics ? homeTheme.accents.primary : homeTheme.text.secondary,
            boxShadow: reducedGraphics
              ? `0 0 12px ${homeTheme.accents.primary}33`
              : '0 4px 16px rgba(0,0,0,0.3)',
          }}
          title={reducedGraphics ? 'Reduced graphics on - click to restore full effects' : 'Enable reduced graphics (better performance on slower devices)'}
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
          </svg>
          {reducedGraphics ? 'Low graphics' : 'Reduce graphics'}
        </button>
      </div>

      {/* Custom Animations */}
      <style>{`
        @keyframes fade-in-up {
          from {
            opacity: 0;
            transform: translateY(30px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-fade-in-up {
          animation: fade-in-up 0.8s ease-out;
        }

        .animate-fade-in-up-delay {
          animation: fade-in-up 0.8s ease-out 0.2s both;
        }

        .animate-fade-in-up-delay-2 {
          animation: fade-in-up 0.8s ease-out 0.4s both;
        }
      `}</style>
    </div>
  );
};

// Count-up hook - animates from 0 to target over ~1.2s with ease-out cubic
const useCountUp = (target: number | null) => {
  const [count, setCount] = useState<number>(0);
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

// Stat Card Component
interface StatCardProps {
  target: number | null;
  label: string;
}

const StatCard: React.FC<StatCardProps> = ({ target, label }) => {
  const count = useCountUp(target);
  return (
    <div className="text-center">
      <div
        className="text-2xl sm:text-3xl md:text-4xl font-bold mb-1 sm:mb-2"
        style={{ color: homeTheme.accents.primary }}
      >
        {count == null ? '-' : count.toLocaleString()}
      </div>
      <div className="text-xs sm:text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
        {label}
      </div>
    </div>
  );
};

// Feature Card Component
interface FeatureCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ icon, title, description }) => {
  return (
    <div
      className="group p-8 rounded-2xl backdrop-blur-sm transition-all duration-300 hover:scale-105 hover:shadow-xl border cursor-pointer"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 60%, transparent)',
        borderColor: `${homeTheme.accents.primary}22`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = `${homeTheme.accents.primary}66`;
        e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--bg-secondary) 85%, transparent)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = `${homeTheme.accents.primary}22`;
        e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--bg-secondary) 60%, transparent)';
      }}
    >
      <div className="mb-4 transition-transform group-hover:scale-110" style={{ color: homeTheme.accents.primary }}>{icon}</div>
      <h3
        className="text-xl font-bold mb-3"
        style={{ color: homeTheme.text.primary }}
      >
        {title}
      </h3>
      <p
        className="text-sm leading-relaxed"
        style={{ color: homeTheme.text.secondary }}
      >
        {description}
      </p>
    </div>
  );
};

export default Homepage;
