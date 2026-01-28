import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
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
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Router>
          <Routes>
            <Route path="/" element={<Homepage />} />
            <Route path="/universities" element={<UniversitiesPage />} />
            <Route path="/trials" element={<TrialsPage />} />
            <Route path="/university" element={<TrialsPage />} /> {/* Placeholder for user's university page */}
            <Route path="/university/:url_slug/:gamename/trials" element={<TrialSignupPage />} />
            <Route path="/auth/verify-email" element={<VerifyEmail />} />
            <Route path="/auth/success" element={<AuthSuccess />} />
            <Route path="/unauthorized" element={<Unauthorized />} />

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
          </Routes>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
