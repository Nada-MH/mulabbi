import React, { Component, ReactNode, useEffect, useState } from 'react';
import { PilgrimHomeScreen } from './components/PilgrimHomeScreen';
import { VolunteerHomeScreen } from './components/VolunteerHomeScreen';
import { AuthScreen } from './components/AuthScreen';
import { UserRole } from './types';
import * as api from './services/apiService';

class ScreenErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  declare state: { hasError: boolean };
  declare props: { children: ReactNode };

  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Screen render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full bg-white flex items-center justify-center p-8">
          <div className="text-center max-w-xs">
            <div className="w-14 h-14 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-4 text-2xl font-bold">!</div>
            <h2 className="text-lg font-bold text-gray-800 mb-2">Screen failed to load</h2>
            <p className="text-sm text-gray-500">A runtime error interrupted this screen. Refresh the page and try again.</p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentRole, setCurrentRole] = useState<UserRole | null>(null);
  const [userData, setUserData] = useState<any>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Check for existing auth on mount
  useEffect(() => {
    const checkAuth = async () => {
      if (api.isAuthenticated()) {
        try {
          const data = await api.getProfile();
          const user = data.user;
          setUserData(user);
          setCurrentRole(user.role === 'PILGRIM' ? UserRole.PILGRIM : UserRole.VOLUNTEER);
          setIsAuthenticated(true);
        } catch (err) {
          // Token expired or invalid — clear it
          api.logout();
        }
      }
      setIsCheckingAuth(false);
    };
    checkAuth();
  }, []);

  // Toggle Dark Mode Handler
  const toggleDarkMode = () => {
    setDarkMode(prev => !prev);
  };

  const handleLogin = (role: UserRole, user?: any) => {
    setCurrentRole(role);
    setUserData(user || null);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    api.logout();
    setIsAuthenticated(false);
    setCurrentRole(null);
    setUserData(null);
  };

  const handleUserDataUpdated = (nextUser: any) => {
    setUserData(nextUser);
  };

  // Show loading while checking auth
  if (isCheckingAuth) {
    return (
      <div className="w-full h-full sm:max-w-[414px] sm:max-h-[896px] sm:rounded-[3rem] sm:border-[8px] sm:border-gray-900 shadow-2xl overflow-hidden relative font-sans bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-500 font-medium">Loading Mulabbi...</p>
        </div>
      </div>
    );
  }

  return (
    // This container simulates a mobile device frame
    <div className={`w-full h-full sm:max-w-[414px] sm:max-h-[896px] sm:rounded-[3rem] sm:border-[8px] sm:border-gray-900 shadow-2xl overflow-hidden relative font-sans transition-colors duration-300 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>

      {/* Device Notch Simulation (Desktop only) */}
      <div className="hidden sm:block absolute top-0 left-1/2 transform -translate-x-1/2 w-40 h-7 bg-gray-900 rounded-b-2xl z-50"></div>

      {!isAuthenticated ? (
        <AuthScreen onLogin={handleLogin} />
      ) : (
        <ScreenErrorBoundary>
          {currentRole === UserRole.PILGRIM ? (
            <PilgrimHomeScreen onLogout={handleLogout} darkMode={darkMode} onToggleDarkMode={toggleDarkMode} userData={userData} onUserDataUpdated={handleUserDataUpdated} />
          ) : (
            <VolunteerHomeScreen onLogout={handleLogout} darkMode={darkMode} onToggleDarkMode={toggleDarkMode} userData={userData} onUserDataUpdated={handleUserDataUpdated} />
          )}
        </ScreenErrorBoundary>
      )}
    </div>
  );
};

export default App;
