import { Routes, Route } from 'react-router-dom';
import AdminSidebar from './shared/AdminSidebar';
import AdminOverview from './AdminOverview';
import UniversitiesManager from './UniversitiesManager';
import UsersManager from './UsersManager';
import TeamsManager from './TeamsManager';
import CommitteeManager from './CommitteeManager';
import AuditLogs from './AuditLogs';
import homeTheme from '../../config/homeTheme';

const AdminDashboard = () => {
  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: homeTheme.background.primary }}
    >
      {/* Sidebar */}
      <AdminSidebar />

      {/* Main Content */}
      <div className="flex-1 ml-64 p-4 sm:p-6 lg:p-8 overflow-y-auto">
        <Routes>
          <Route path="/" element={<AdminOverview />} />
          <Route path="/universities" element={<UniversitiesManager />} />
          <Route path="/users" element={<UsersManager />} />
          <Route path="/teams" element={<TeamsManager />} />
          <Route path="/committee" element={<CommitteeManager />} />
          <Route path="/audit-logs" element={<AuditLogs />} />
        </Routes>
      </div>
    </div>
  );
};

export default AdminDashboard;
