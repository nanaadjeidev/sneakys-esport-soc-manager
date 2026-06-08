import React from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import Homepage from './components/Homepage';
import UniversitiesPage from './components/UniversitiesPage';
import TrialsPage from './components/TrialsPage';
import TrialSignupPage from './components/TrialSignupPage';
import AuthSuccess from './components/AuthSuccess';
import VerifyEmail from './components/VerifyEmail';
import Unauthorized from './components/Unauthorized';
import { ProtectedRoute } from './components/ProtectedRoute';
import AdminDashboard from './components/admin/AdminDashboard';
import CommitteeDashboard from './components/committee/CommitteeDashboard';
import PreTrialPage from './components/committee/PreTrialPage';
import { TemplateBoardPage } from './components/templates';
import UniversityProfilePage from './pages/UniversityProfilePage';
import UniversityPreviewPage from './pages/UniversityPreviewPage';
import UserProfilePage from './pages/UserProfilePage';
import ScrimsPage from './pages/ScrimsPage';
import ScrimDashboardPage from './pages/ScrimDashboardPage';
import TeamPage from './pages/TeamPage';
import DashboardPage from './pages/DashboardPage';
import AboutPage from './pages/AboutPage';
import AuthError from './components/AuthError';
import SettingsPage from './pages/SettingsPage';
import WelfareRequestPage from './pages/WelfareRequestPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import ErrorPage from './pages/ErrorPage';
import LoginPage from './pages/LoginPage';
import HelpPage from './pages/HelpPage';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { DialogProvider } from './contexts/DialogContext';
import { DemoTrialProvider } from './contexts/DemoTrialContext';
import DemoWalkthrough from './components/DemoWalkthrough';
import ErrorBoundary from './components/ErrorBoundary';
import ReverificationBanner from './components/ReverificationBanner';
import CookieNotice from './components/CookieNotice';

/** Inner layout that can read from the DemoTrialProvider above it. */
function DemoLayoutContent() {
  return (
    <>
      <Outlet />
      {/* Always mounted so the completion screen can show in both walkthrough and free-play modes */}
      <DemoWalkthrough />
    </>
  );
}

/**
 * Layout component that wraps both demo trial routes in a single shared
 * DemoTrialProvider so walkthrough state persists across navigation.
 */
function DemoLayout() {
  return (
    <DemoTrialProvider>
      <DemoLayoutContent />
    </DemoTrialProvider>
  );
}

/**
 * Main App component.
 * Wrapped with ErrorBoundary as the outermost element to catch all rendering errors.
 */
const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <DialogProvider>
            <Router>
              <ReverificationBanner />
              <CookieNotice />
              <Routes>
                <Route path="/" element={<Homepage />} />
                <Route path="/universities" element={<UniversitiesPage />} />
                <Route path="/trials" element={<TrialsPage />} />
                <Route path="/university/:slug/articles/:article_slug" element={<UniversityProfilePage />} />
                <Route path="/university/:slug/articles" element={<UniversityProfilePage />} />
                <Route path="/university/:slug/events" element={<UniversityProfilePage />} />
                <Route path="/university/:slug/teams" element={<UniversityProfilePage />} />
                <Route path="/university/:slug/members" element={<UniversityProfilePage />} />
                <Route path="/university/:slug/members-only" element={<UniversityProfilePage />} />
                <Route path="/university/:slug/committee" element={<UniversityProfilePage />} />
                <Route path="/university-preview/:uni_id" element={<UniversityPreviewPage />} />
                <Route path="/university/:url_slug/:gamename/trials" element={<TrialSignupPage />} />
                <Route path="/university/:slug/welfare-request" element={<WelfareRequestPage />} />
                <Route path="/university/:slug" element={<UniversityProfilePage />} />
                <Route path="/templates" element={<TemplateBoardPage />} />
                <Route path="/user/:username" element={<UserProfilePage />} />
                <Route path="/scrims" element={<ScrimsPage />} />
                <Route path="/scrims/match/:matchId" element={<ScrimDashboardPage />} />
                <Route path="/team/:team_id" element={<TeamPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/auth/verify-email" element={<VerifyEmail />} />
                <Route path="/auth/success" element={<AuthSuccess />} />
                <Route path="/auth/error" element={<AuthError />} />
                <Route path="/unauthorized" element={<Unauthorized />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/privacy" element={<PrivacyPolicyPage />} />
                <Route path="/help" element={<HelpPage />} />

                {/* Admin Routes - Protected */}
                <Route
                  path="/admin/*"
                  element={
                    <ProtectedRoute requireAdmin={true}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />

                {/* Committee Routes - Protected */}
                <Route
                  path="/committee"
                  element={
                    <ProtectedRoute>
                      <CommitteeDashboard />
                    </ProtectedRoute>
                  }
                />

                {/* Demo routes - no auth required, shared provider for persistent walkthrough state */}
                <Route element={<DemoLayout />}>
                  <Route
                    path="/committee/demo/trials/:trial_session_id/pre-trial"
                    element={<PreTrialPage />}
                  />
                  <Route
                    path="/committee/demo/trials/:trial_session_id/organise"
                    element={<TrialsPage />}
                  />
                </Route>

                {/* Pre-Trial Setup Page - Protected */}
                <Route
                  path="/committee/:uni_id/trials/:trial_session_id/pre-trial"
                  element={
                    <ProtectedRoute>
                      <PreTrialPage />
                    </ProtectedRoute>
                  }
                />

                {/* Trials Organisation Page - Protected */}
                <Route
                  path="/committee/:uni_id/trials/:trial_session_id/organise"
                  element={
                    <ProtectedRoute>
                      <TrialsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Explicit error routes (e.g. navigated to from auth context or API handlers) */}
                <Route path="/error/:code" element={<ErrorPage />} />

                {/* 404 catch-all - must be last */}
                <Route path="*" element={<ErrorPage code={404} />} />
              </Routes>
            </Router>
          </DialogProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
