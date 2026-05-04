import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import ParticleBackground from '../components/ParticleBackground';

const DiscordIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z" />
  </svg>
);

interface InviterInfo {
  display_name: string;
  avatar_url: string | null;
}

interface UniInfo {
  uni_name: string;
  society_name: string | null;
  logo_url: string | null;
}

const LoginPage: React.FC = () => {
  const { isAuthenticated, login, isLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const uniSlug = searchParams.get('uni');
  const type = searchParams.get('type'); // 'committee' | 'president' | null
  const byUserId = searchParams.get('by');

  const [inviter, setInviter] = useState<InviterInfo | null>(null);
  const [uni, setUni] = useState<UniInfo | null>(null);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate]);

  useEffect(() => {
    if (uniSlug) {
      fetch(`/api/university/${encodeURIComponent(uniSlug)}`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data?.uni_name) setUni(data);
        })
        .catch(() => {});
    }
  }, [uniSlug]);

  useEffect(() => {
    if (byUserId) {
      fetch(`/api/users/mini/${encodeURIComponent(byUserId)}`)
        .then(r => r.ok ? r.json() : null)
        .then(data => { if (data) setInviter(data); })
        .catch(() => {});
    }
  }, [byUserId]);

  if (isLoading) return null;

  const uniDisplay = uni?.society_name || uni?.uni_name || null;
  const destination = type === 'committee' && uniDisplay
    ? `${uniDisplay} committee`
    : type === 'president' && uniDisplay
    ? `${uniDisplay} as president`
    : uniDisplay || null;

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden" style={{ backgroundColor: '#0a0a14' }}>
      <ParticleBackground particleCount={60} particleSpeed={0.25} />

      {/* Glow orbs - give the backdrop-filter something vivid to blur through */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 1 }}>
        <div style={{
          position: 'absolute', top: '15%', left: '50%', transform: 'translateX(-60%)',
          width: 520, height: 520, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(109,40,217,0.45) 0%, transparent 70%)',
          filter: 'blur(40px)',
        }} />
        <div style={{
          position: 'absolute', bottom: '10%', right: '20%',
          width: 380, height: 380, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(59,130,246,0.35) 0%, transparent 70%)',
          filter: 'blur(50px)',
        }} />
        <div style={{
          position: 'absolute', top: '50%', left: '15%',
          width: 280, height: 280, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(236,72,153,0.2) 0%, transparent 70%)',
          filter: 'blur(40px)',
        }} />
      </div>

      {/* Grid pattern */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(rgba(99,102,241,0.08) 1px, transparent 1px),
            linear-gradient(90deg, rgba(99,102,241,0.08) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
          zIndex: 2,
        }}
      />

      {/* Soft vignette - lighter so orbs bleed through at edges */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at center, transparent 30%, rgba(10,10,20,0.75) 100%)', zIndex: 3 }}
      />

      <div
        className="relative w-full max-w-md mx-4 rounded-2xl px-8 py-10 flex flex-col items-center text-center"
        style={{
          zIndex: 10,
          background: 'rgba(12, 10, 28, 0.55)',
          backdropFilter: 'blur(24px) saturate(160%)',
          WebkitBackdropFilter: 'blur(24px) saturate(160%)',
          border: '1px solid rgba(255,255,255,0.13)',
          boxShadow: '0 0 0 1px rgba(139,92,246,0.2), 0 32px 80px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.1)',
        }}
      >
        {/* Top shimmer line */}
        <div
          className="absolute top-0 left-8 right-8 h-px rounded-full pointer-events-none"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.22), transparent)' }}
        />
        {/* Inviter row - only shown when ?by= is present */}
        {inviter && (
          <div className="flex items-center gap-2 mb-5">
            {inviter.avatar_url ? (
              <img src={inviter.avatar_url} alt="" className="w-8 h-8 rounded-full flex-shrink-0" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-indigo-500/40 flex-shrink-0" />
            )}
            <span className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.7)' }}>
              {inviter.display_name}
            </span>
          </div>
        )}

        {/* Logo mark - always shown; university logo takes priority over generic icon */}
        {uni?.logo_url ? (
          <img
            src={uni.logo_url}
            alt={uni.uni_name}
            className="w-16 h-16 rounded-2xl object-contain mb-6"
            style={{ background: 'rgba(255,255,255,0.08)', padding: 6 }}
          />
        ) : (
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6"
            style={{ background: 'linear-gradient(135deg, #667eea, #764ba2)' }}
          >
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" strokeWidth={1.8} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                d="M3 12h18M12 3c-2.5 3-4 5.5-4 9s1.5 6 4 9M12 3c2.5 3 4 5.5 4 9s-1.5 6-4 9" />
            </svg>
          </div>
        )}

        <h1 className="text-2xl font-bold text-white mb-2">
          {destination
            ? inviter
              ? `${inviter.display_name} invited you to join ${destination}`
              : `You've been invited to join ${destination}`
            : "We're so happy to have you here!"}
        </h1>

        <p className="text-sm mb-1" style={{ color: 'rgba(255,255,255,0.35)', lineHeight: 1.6 }}>
          Sneaky's Esports Uni Hub
        </p>

        <p className="text-sm mb-8" style={{ color: 'rgba(255,255,255,0.55)', lineHeight: 1.6 }}>
          Sign in with Discord to get started. You'll be asked to verify your
          university email afterwards, but that can wait until you're ready.
        </p>

        <button
          onClick={login}
          className="w-full flex items-center justify-center gap-3 py-3 px-6 rounded-xl font-semibold text-white transition-all duration-200 hover:opacity-90 active:scale-95"
          style={{ background: '#5865F2', fontSize: 16 }}
        >
          <DiscordIcon />
          Sign in with Discord
        </button>

        <p className="mt-6 text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
          By signing in you agree to our community guidelines and{' '}
          <Link to="/privacy" className="underline hover:opacity-80 transition-opacity">
            Privacy Policy
          </Link>
          . A session cookie will be set to keep you logged in.
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
