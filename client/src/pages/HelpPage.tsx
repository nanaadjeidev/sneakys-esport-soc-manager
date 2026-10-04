import { Link } from 'react-router-dom';
import HelpCenter from '../components/help/HelpCenter';
import { ThemeToggle } from '../components/ThemeToggle';

const HelpPage = () => (
  <div className="h-screen flex flex-col bg-white dark:bg-[#0f1117]">
    {/* Header */}
    <header className="shrink-0 border-b border-gray-200 dark:border-white/5 px-4 sm:px-6 py-4 flex items-center gap-4 bg-white/80 dark:bg-gray-900/80 backdrop-blur">
      <Link
        to="/"
        className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
        </svg>
        Back to home
      </Link>
      <span className="text-gray-300 dark:text-gray-600">|</span>
      <div className="flex items-center gap-2">
        <svg className="w-5 h-5 text-indigo-500 dark:text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h1 className="text-gray-900 dark:text-white font-semibold text-base">Help Centre</h1>
      </div>
      <div className="ml-auto">
        <ThemeToggle />
      </div>
    </header>

    {/* Main content */}
    <div className="flex-1 overflow-hidden">
      <HelpCenter />
    </div>
  </div>
);

export default HelpPage;
