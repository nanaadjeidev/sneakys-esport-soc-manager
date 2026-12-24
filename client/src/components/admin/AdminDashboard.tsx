import { useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import AdminSidebar from './shared/AdminSidebar';
import AdminOverview from './AdminOverview';
import UniversitiesManager from './UniversitiesManager';
import UsersManager from './UsersManager';
import TeamsManager from './TeamsManager';
import CommitteeManager from './CommitteeManager';
import AuditLogs from './AuditLogs';
import ReportsManager from './ReportsManager';
import ServerLogs from './ServerLogs';
import ServerStats from './ServerStats';
import BackupsManager from './BackupsManager';
import TemplatesManager from './TemplatesManager';
import SupportServerManager from './SupportServerManager';
import ScrimsManager from './ScrimsManager';
import ReverificationManager from './ReverificationManager';
import ChangelogManager from './ChangelogManager';
import HelpContentManager from './HelpContentManager';
import CharactersManager from './CharactersManager';
import homeTheme from '../../config/homeTheme';

const AdminDashboard = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: homeTheme.background.primary }}
    >
      {/* Mobile hamburger button */}
      <button
        className="md:hidden fixed top-4 left-4 z-30 p-2 rounded-lg"
        style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}
        onClick={() => setSidebarOpen(true)}
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Sidebar */}
      <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content */}
      <div className="flex-1 ml-0 md:ml-64 p-4 sm:p-6 lg:p-8 pt-16 md:pt-4 overflow-y-auto">
        <Routes>
          <Route path="/" element={<AdminOverview />} />
          <Route path="/universities" element={<UniversitiesManager />} />
          <Route path="/users" element={<UsersManager />} />
          <Route path="/teams" element={<TeamsManager />} />
          <Route path="/committee" element={<CommitteeManager />} />
          <Route path="/reports" element={<ReportsManager />} />
          <Route path="/templates" element={<TemplatesManager />} />
          <Route path="/audit-logs" element={<AuditLogs />} />
          <Route path="/server-logs" element={<ServerLogs />} />
          <Route path="/server-stats" element={<ServerStats />} />
          <Route path="/backups" element={<BackupsManager />} />
          <Route path="/support-server" element={<SupportServerManager />} />
          <Route path="/scrims" element={<ScrimsManager />} />
          <Route path="/reverification" element={<ReverificationManager />} />
          <Route path="/changelog" element={<ChangelogManager />} />
          <Route path="/help-content" element={<HelpContentManager />} />
          <Route path="/characters" element={<CharactersManager />} />
        </Routes>
      </div>
    </div>
  );
};

export default AdminDashboard;
