import React, { ErrorInfo, ReactNode } from 'react';
import { PLATFORM_NAME } from '../config/platformConfig';
import homeTheme from '../config/homeTheme';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * ErrorBoundary component that catches JavaScript errors anywhere in its child
 * component tree, logs those errors to the server, and displays a fallback UI.
 */
class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(_: Error): State {
    // Update state so the next render will show the fallback UI.
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Fire-and-forget POST to /api/admin/server-logs
    fetch('/api/admin/server-logs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        level: 'error',
        message: error.message,
        stack: errorInfo.componentStack ?? '',
      }),
      credentials: 'include'
    }).catch(e => {
      // Silent catch as per requirements
      console.error('ErrorBoundary log failed:', e);
    });
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div 
          className="min-h-screen flex flex-col items-center justify-center px-4"
          style={{ backgroundColor: homeTheme.background.primary }}
        >
          <div className="max-w-md w-full text-center space-y-8 p-8 rounded-2xl bg-slate-800/30 border border-slate-700/50 backdrop-blur-sm shadow-2xl">
            {/* Header */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold tracking-widest uppercase text-slate-500">
                {PLATFORM_NAME}
              </h3>
            </div>

            {/* Warning Icon - SVG triangle per CLAUDE.md */}
            <div className="flex justify-center text-rose-500">
              <svg className="w-20 h-20" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>

            {/* Error Message */}
            <div className="space-y-3">
              <h2 className="text-3xl font-bold text-white tracking-tight">
                Something went wrong.
              </h2>
              <p className="text-slate-400 text-base leading-relaxed">
                We're sorry for the interruption. An error occurred while loading this page.
              </p>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-3 pt-4">
              <button
                onClick={() => window.location.reload()}
                className="w-full px-6 py-3 rounded-xl font-semibold text-white transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-indigo-500/25"
                style={{ backgroundColor: homeTheme.buttons.primary.background }}
              >
                Reload page
              </button>
              <a
                href="/"
                className="w-full px-6 py-3 rounded-xl font-semibold transition-all duration-200 border border-slate-700 text-slate-300 hover:bg-slate-800/50 text-center"
              >
                Go to homepage
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
