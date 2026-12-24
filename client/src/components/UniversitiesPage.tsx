import React, { useState, useEffect } from 'react';
import Navbar from './Navbar';
import homeTheme from '../config/homeTheme';
import { getUniversities } from '../services/publicService';

interface University {
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  email_domain: string;
  logo_url: string | null;
  team_count: string | number;
  member_count: string | number;
  url_slug: string | null;
}

interface UniversityResponse {
  universities: University[];
}

const UniversitiesPage: React.FC = () => {
  const [universities, setUniversities] = useState<University[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch universities from API
  useEffect(() => {
    const fetchUniversities = async () => {
      try {
        const data = await getUniversities() as UniversityResponse;
        setUniversities(data?.universities ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch universities');
      } finally {
        setIsLoading(false);
      }
    };

    fetchUniversities();
  }, []);

  // Filter universities based on search term
  const filteredUniversities = universities.filter((uni) =>
    uni.uni_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    uni.email_domain.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (uni.society_name && uni.society_name.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
      {/* Navbar */}
      <Navbar />

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 pt-24 pb-12">
        {/* Header + Search */}
        <div className="mb-8 animate-fade-in-up flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div>
            <h1 className="text-4xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
              Registered Universities
            </h1>
            <p className="text-lg" style={{ color: homeTheme.text.secondary }}>
              Browse esports societies from universities across the UK
            </p>
          </div>
          <div className="animate-fade-in-up-delay shrink-0">
            <input
              type="text"
              placeholder="Search universities..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full lg:w-72 px-4 py-3 rounded-lg border-2 transition-all duration-300 focus:outline-none focus:ring-2"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              onFocus={(e: React.FocusEvent<HTMLInputElement>) => {
                e.target.style.borderColor = homeTheme.accents.primary;
              }}
              onBlur={(e: React.FocusEvent<HTMLInputElement>) => {
                e.target.style.borderColor = `${homeTheme.accents.primary}33`;
              }}
            />
            <p className="mt-2 text-sm" style={{ color: homeTheme.text.muted }}>
              {filteredUniversities.length} {filteredUniversities.length === 1 ? 'university' : 'universities'} found
            </p>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
            <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading universities...</p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="text-center py-12">
            <p className="text-red-500">Error: {error}</p>
          </div>
        )}

        {/* Universities Grid */}
        {!isLoading && !error && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredUniversities.length > 0 ? (
              filteredUniversities.map((uni, index) => (
                <UniversityCard
                  key={uni.uni_id}
                  name={uni.uni_name}
                  societyName={uni.society_name}
                  emailDomain={uni.email_domain}
                  logoUrl={uni.logo_url}
                  teamCount={typeof uni.team_count === 'string' ? parseInt(uni.team_count) : uni.team_count}
                  memberCount={typeof uni.member_count === 'string' ? parseInt(uni.member_count) : uni.member_count}
                  href={`/university/${uni.url_slug || uni.uni_id}`}
                  animationDelay={index}
                />
              ))
            ) : (
              <div className="col-span-full text-center py-12">
                <p style={{ color: homeTheme.text.secondary }}>
                  No universities found matching "{searchTerm}"
                </p>
              </div>
            )}
          </div>
        )}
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
          animation: fade-in-up 0.8s ease-out both;
        }

        .animate-fade-in-up-delay {
          animation: fade-in-up 0.8s ease-out 0.2s both;
        }
      `}</style>
    </div>
  );
};

interface UniversityCardProps {
  name: string;
  societyName: string | null;
  emailDomain: string;
  logoUrl: string | null;
  teamCount: number;
  memberCount: number;
  href: string;
  animationDelay?: number;
}

const UniversityCard: React.FC<UniversityCardProps> = ({ name, societyName, emailDomain, logoUrl, teamCount, memberCount, href, animationDelay = 0 }) => {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group p-6 rounded-xl transition-all duration-300 hover:scale-105 cursor-pointer border hover:shadow-xl animate-fade-in-up block no-underline"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}33`,
        animationDelay: `${0.4 + animationDelay * 0.1}s`,
      }}
      onMouseEnter={(e: React.MouseEvent<HTMLAnchorElement>) => {
        e.currentTarget.style.borderColor = homeTheme.accents.primary;
      }}
      onMouseLeave={(e: React.MouseEvent<HTMLAnchorElement>) => {
        e.currentTarget.style.borderColor = `${homeTheme.accents.primary}33`;
      }}
    >
      {/* Logo */}
      <div className="mb-4 flex items-center justify-center">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={`${name} logo`}
            className="w-20 h-20 object-contain rounded-lg"
          />
        ) : (
          <div
            className="w-20 h-20 rounded-lg flex items-center justify-center text-3xl font-bold text-white"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
            }}
          >
            {name.charAt(0)}
          </div>
        )}
      </div>

      {/* University Info */}
      <h3 className="text-xl font-bold mb-2 text-center" style={{ color: homeTheme.text.primary }}>
        {name}
      </h3>
      <p className="text-sm mb-4 text-center" style={{ color: homeTheme.text.secondary }}>
        {societyName || emailDomain}
      </p>

      {/* Stats */}
      <div className="flex justify-center gap-4 text-sm" style={{ color: homeTheme.text.muted }}>
        <div className="flex items-center gap-1.5">
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <span>{teamCount} active {teamCount === 1 ? 'team' : 'teams'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span>{memberCount} {memberCount === 1 ? 'member' : 'members'}</span>
        </div>
      </div>
    </a>
  );
};

export default UniversitiesPage;
