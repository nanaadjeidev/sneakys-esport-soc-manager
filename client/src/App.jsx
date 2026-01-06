import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Homepage from './components/Homepage';
import UniversitiesPage from './components/UniversitiesPage';
import TrialsPage from './components/TrialsPage';
import AuthSuccess from './components/AuthSuccess';
import VerifyEmail from './components/VerifyEmail';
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
            <Route path="/auth/verify-email" element={<VerifyEmail />} />
            <Route path="/auth/success" element={<AuthSuccess />} />
          </Routes>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
