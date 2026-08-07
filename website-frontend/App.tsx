
import React, { useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './views/DashboardView';
import { AlertsView } from './views/AlertsView';
import { MapView } from './views/MapView';
import { ReportingView } from './views/ReportingView';
import { AuthView } from './views/AuthView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { portalApi } from './services/portalApi';
import { PortalSessionUser, UserRole } from './types';


// Expanded View Router Type
export enum ViewState {
  // MoHU Views
  DASHBOARD = 'DASHBOARD',
  ALERTS = 'ALERTS',
  MAP = 'MAP',
  REPORTS = 'REPORTS',
  
  // Admin Views - Strictly matched to requirements
  ADMIN_ACCOUNTS = 'ADMIN_ACCOUNTS', // Account Management
  ADMIN_SECURITY = 'ADMIN_SECURITY', // Security Authentication Management
  ADMIN_RECOVERY = 'ADMIN_RECOVERY'  // Recovery Control
}

const App: React.FC = () => {
  const [sessionUser, setSessionUser] = useState<PortalSessionUser | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('MOHU');
  const [currentView, setCurrentView] = useState<ViewState>(ViewState.DASHBOARD);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [passwordResetForm, setPasswordResetForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordResetError, setPasswordResetError] = useState('');
  const [passwordResetSuccess, setPasswordResetSuccess] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    const savedSession = window.sessionStorage.getItem('mulabbi-portal-session');
    if (!savedSession) return;

    try {
      const parsed = JSON.parse(savedSession) as PortalSessionUser;
      setSessionUser(parsed);
      setUserRole(parsed.role);
      setCurrentView(parsed.role === 'ADMIN' ? ViewState.ADMIN_ACCOUNTS : ViewState.DASHBOARD);
    } catch {
      window.sessionStorage.removeItem('mulabbi-portal-session');
    }
  }, []);

  const handleLogin = (user: PortalSessionUser) => {
    setSessionUser(user);
    setUserRole(user.role);
    window.sessionStorage.setItem('mulabbi-portal-session', JSON.stringify(user));
    setCurrentView(user.role === 'ADMIN' ? ViewState.ADMIN_ACCOUNTS : ViewState.DASHBOARD);
    setPasswordResetForm({
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
    setPasswordResetError('');
    setPasswordResetSuccess('');
  };

  const handleLogout = () => {
    setSessionUser(null);
    setUserRole('MOHU');
    setCurrentView(ViewState.DASHBOARD);
    setSelectedIncidentId(null);
    setPasswordResetForm({
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
    setPasswordResetError('');
    setPasswordResetSuccess('');
    window.sessionStorage.removeItem('mulabbi-portal-session');
  };

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionUser) return;

    if (passwordResetForm.newPassword !== passwordResetForm.confirmPassword) {
      setPasswordResetError('New password and confirmation do not match.');
      return;
    }

    try {
      setChangingPassword(true);
      setPasswordResetError('');
      const response = await portalApi.changePassword(
        sessionUser.email,
        passwordResetForm.currentPassword,
        passwordResetForm.newPassword
      );
      const updatedUser = { ...sessionUser, mustResetPassword: false };
      setSessionUser(updatedUser);
      window.sessionStorage.setItem('mulabbi-portal-session', JSON.stringify(updatedUser));
      setPasswordResetSuccess(response.message);
      setPasswordResetForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
    } catch (err: any) {
      setPasswordResetError(err?.message || 'Could not update the local portal password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleNavigateToMap = (incidentId?: string) => {
    setCurrentView(ViewState.MAP);
    if (incidentId) {
      setSelectedIncidentId(incidentId);
    }
  };

  const renderView = () => {
    // Admin Views
    if (userRole === 'ADMIN') {
      return <AdminDashboardView currentView={currentView} />;
    }

    // MoHU Staff Views
    switch (currentView) {
      case ViewState.DASHBOARD:
        return <DashboardView onNavigateToMap={handleNavigateToMap} />;
      case ViewState.ALERTS:
        return <AlertsView onNavigateToMap={handleNavigateToMap} />;
      case ViewState.MAP:
        return <MapView initialSelectedId={selectedIncidentId} />;
      case ViewState.REPORTS:
        return <ReportingView />;
      default:
        return <DashboardView onNavigateToMap={handleNavigateToMap} />;
    }
  };

  const getPageTitle = () => {
    if (userRole === 'ADMIN') {
      switch (currentView) {
        case ViewState.ADMIN_ACCOUNTS: return "Account Management";
        case ViewState.ADMIN_SECURITY: return "Security Authentication Management";
        case ViewState.ADMIN_RECOVERY: return "Recovery Control";
        default: return "System Administration";
      }
    }
    
    switch (currentView) {
      case ViewState.DASHBOARD: return "Central Operations Dashboard";
      case ViewState.ALERTS: return "High-Priority Crowd Alerts";
      case ViewState.MAP: return "Real-Time Incident Map";
      case ViewState.REPORTS: return "Incident Logging & Reporting";
      default: return "Dashboard";
    }
  };

  if (!sessionUser) {
    return <AuthView onLogin={handleLogin} />;
  }

  return (
    <div className="flex h-screen bg-cream font-sans overflow-hidden">
      {/* Sidebar */}
      <Sidebar 
        currentView={currentView} 
        onViewChange={setCurrentView} 
        userRole={userRole}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header title={getPageTitle()} user={sessionUser} />
        
        <main className="flex-1 overflow-y-auto p-6 relative">
          {renderView()}
        </main>
      </div>

      {sessionUser?.mustResetPassword && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 bg-gray-50">
              <h2 className="text-xl font-bold text-charcoal">Update Local Portal Password</h2>
              <p className="text-sm text-gray-500 mt-1">
                This account is using temporary credentials. Set a permanent password before continuing.
              </p>
            </div>

            <form onSubmit={handleForcedPasswordChange} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={passwordResetForm.currentPassword}
                  onChange={(e) => setPasswordResetForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                  className="w-full px-3 py-3 bg-white border border-gray-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">New Password</label>
                <input
                  type="password"
                  required
                  value={passwordResetForm.newPassword}
                  onChange={(e) => setPasswordResetForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                  className="w-full px-3 py-3 bg-white border border-gray-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  value={passwordResetForm.confirmPassword}
                  onChange={(e) => setPasswordResetForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  className="w-full px-3 py-3 bg-white border border-gray-300 rounded-xl"
                />
              </div>

              {passwordResetError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {passwordResetError}
                </div>
              )}
              {passwordResetSuccess && (
                <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                  {passwordResetSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={changingPassword}
                className="w-full py-3 rounded-xl bg-charcoal text-white font-bold hover:bg-black disabled:opacity-60"
              >
                {changingPassword ? 'Updating Password...' : 'Save New Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
