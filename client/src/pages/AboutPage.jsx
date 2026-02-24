import { useNavigate } from 'react-router-dom';
import homeTheme from '../config/homeTheme';

const AboutPage = () => {
  const navigate = useNavigate();
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: homeTheme.background.primary }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-10 text-center"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}33`,
        }}
      >
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5"
          style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
        >
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"
            style={{ color: homeTheme.accents.primary }}>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
          Page Under Construction
        </h1>
        <p className="text-sm mb-8" style={{ color: homeTheme.text.secondary }}>
          The About page is coming soon. Check back later.
        </p>
        <button
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 border"
          style={{
            backgroundColor: 'transparent',
            borderColor: `${homeTheme.accents.primary}44`,
            color: homeTheme.text.secondary,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = homeTheme.accents.primary; e.currentTarget.style.color = homeTheme.text.primary; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = `${homeTheme.accents.primary}44`; e.currentTarget.style.color = homeTheme.text.secondary; }}
        >
          ← Back to Home
        </button>
      </div>
    </div>
  );
};

export default AboutPage;
