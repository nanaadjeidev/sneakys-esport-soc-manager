import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from './Navbar';
import homeTheme from '../config/homeTheme';

const UniversitiesPage = () => {
  const navigate = useNavigate();
  const [universities, setUniversities] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Fetch universities from API
  useEffect(() => {
    const fetchUniversities = async () => {
      try {
        const response = await fetch('/api/universities');
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch universities');
        }

        setUniversities(data.universities);
      } catch (err) {
        console.error('Error fetching universities:', err);
        setError(err.message);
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
        {/* Header */}
        <div className="mb-8 animate-fade-in-up">
          <h1 className="text-4xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
            Registered Universities
          </h1>
          <p className="text-lg" style={{ color: homeTheme.text.secondary }}>
            Browse esports societies from universities across the UK
          </p>
        </div>

        {/* Search Bar */}
        <div className="mb-8 animate-fade-in-up-delay">
          <input
            type="text"
            placeholder="Search universities..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full max-w-md px-4 py-3 rounded-lg border-2 transition-all duration-300 focus:outline-none focus:ring-2"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
            onFocus={(e) => {
              e.target.style.borderColor = homeTheme.accents.primary;
            }}
            onBlur={(e) => {
              e.target.style.borderColor = `${homeTheme.accents.primary}33`;
            }}
          />
          <p className="mt-2 text-sm" style={{ color: homeTheme.text.muted }}>
            {filteredUniversities.length} {filteredUniversities.length === 1 ? 'university' : 'universities'} found
          </p>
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredUniversities.length > 0 ? (
              filteredUniversities.map((uni, index) => (
                <UniversityCard
                  key={uni.uni_id}
                  name={uni.uni_name}
                  societyName={uni.society_name}
                  emailDomain={uni.email_domain}
                  logoUrl={uni.logo_url}
                  teamCount={parseInt(uni.team_count)}
                  memberCount={parseInt(uni.member_count)}
                  onClick={() => navigate(`/university/${uni.url_slug || uni.uni_id}`)}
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

const UniversityCard = ({ name, societyName, emailDomain, logoUrl, teamCount, memberCount, onClick, animationDelay = 0 }) => {
  return (
    <div
      onClick={onClick}
      className="group p-6 rounded-xl transition-all duration-300 hover:scale-105 cursor-pointer border hover:shadow-xl animate-fade-in-up"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}33`,
        animationDelay: `${0.4 + animationDelay * 0.1}s`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = homeTheme.accents.primary;
      }}
      onMouseLeave={(e) => {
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
        <div className="flex items-center gap-1">
          <span>🎮</span>
          <span>{teamCount} {teamCount === 1 ? 'team' : 'teams'}</span>
        </div>
        <div className="flex items-center gap-1">
          <span>👥</span>
          <span>{memberCount} {memberCount === 1 ? 'member' : 'members'}</span>
        </div>
      </div>
    </div>
  );
};

export default UniversitiesPage;
