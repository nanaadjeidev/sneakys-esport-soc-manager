import { useParams, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import homeTheme from '../config/homeTheme';

interface ErrorPageProps {
  code?: number;
}

interface ErrorConfig {
  title: string;
  description: string;
  icon: React.ReactNode;
  accentColor: string;
}

const NotFoundIcon = () => (
  <svg className="w-20 h-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
      d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const RateLimitIcon = () => (
  <svg className="w-20 h-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const ServerErrorIcon = () => (
  <svg className="w-20 h-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
  </svg>
);

const errorConfigs: Record<number, ErrorConfig> = {
  404: {
    title: 'Page Not Found',
    description: "The page you're looking for doesn't exist or has been moved.",
    icon: <NotFoundIcon />,
    accentColor: homeTheme.accents.primary,
  },
  429: {
    title: 'Too Many Requests',
    description: "You've been making requests too quickly. Please wait a moment before trying again.",
    icon: <RateLimitIcon />,
    accentColor: homeTheme.accents.tertiary,
  },
  500: {
    title: 'Server Error',
    description: 'Something went wrong on our end. Please try again later or contact support if the issue persists.',
    icon: <ServerErrorIcon />,
    accentColor: '#ef4444',
  },
};

const fallbackConfig: ErrorConfig = {
  title: 'Something Went Wrong',
  description: 'An unexpected error occurred. Please try again.',
  icon: <ServerErrorIcon />,
  accentColor: '#ef4444',
};

const ErrorPage = ({ code: codeProp }: ErrorPageProps) => {
  const { code: codeParam } = useParams<{ code: string }>();
  const navigate = useNavigate();

  const code = codeProp ?? (codeParam ? parseInt(codeParam, 10) : 404);
  const config = errorConfigs[code] ?? fallbackConfig;

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: homeTheme.background.primary }}
    >
      <Navbar />

      <div className="flex-1 flex items-center justify-center px-4 pt-20">
        <div className="max-w-md w-full text-center space-y-6">

          {/* Code badge */}
          <div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-mono font-semibold mb-2"
            style={{
              backgroundColor: `${config.accentColor}18`,
              color: config.accentColor,
              border: `1px solid ${config.accentColor}33`,
            }}
          >
            {code}
          </div>

          {/* Icon */}
          <div style={{ color: config.accentColor }} className="flex justify-center">
            {config.icon}
          </div>

          {/* Text */}
          <div className="space-y-3">
            <h1
              className="text-3xl font-bold tracking-tight"
              style={{ color: homeTheme.text.primary }}
            >
              {config.title}
            </h1>
            <p
              className="text-base leading-relaxed"
              style={{ color: homeTheme.text.secondary }}
            >
              {config.description}
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              onClick={() => navigate('/')}
              className="px-6 py-2.5 rounded-lg font-medium text-sm transition-all duration-200 hover:shadow-lg"
              style={{
                backgroundColor: homeTheme.buttons.primary.background,
                color: homeTheme.buttons.primary.text,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = homeTheme.buttons.primary.hover;
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = homeTheme.buttons.primary.background;
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              Go Home
            </button>
            <button
              onClick={() => navigate(-1)}
              className="px-6 py-2.5 rounded-lg font-medium text-sm transition-all duration-200"
              style={{
                backgroundColor: `${homeTheme.accents.primary}18`,
                color: homeTheme.accents.primary,
                border: `1px solid ${homeTheme.accents.primary}33`,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}30`;
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}18`;
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ErrorPage;
