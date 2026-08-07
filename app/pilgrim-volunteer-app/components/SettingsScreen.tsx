import React from 'react';
import { Bell, Moon, Globe, LogOut, ChevronRight } from 'lucide-react';

interface SettingsScreenProps {
  onLogout: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onLogout, darkMode, onToggleDarkMode }) => {
  // We use the parent's darkMode state now, but keep local notifications state for this mock
  const [notifications, setNotifications] = React.useState(true);

  return (
    <div className={`flex-1 flex flex-col overflow-y-auto pb-20 pt-16 px-6 ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-bgLight text-gray-800'}`}>
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      <div className={`rounded-3xl overflow-hidden shadow-sm border mb-6 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
        
        {/* Notifications */}
        <div className={`flex items-center justify-between p-4 border-b ${darkMode ? 'border-gray-600' : 'border-gray-50'}`}>
          <div className="flex items-center space-x-3">
             <div className="bg-blue-50 p-2 rounded-xl text-blue-600"><Bell size={20} /></div>
             <span className={`font-medium ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>Notifications</span>
          </div>
          <button 
            onClick={() => setNotifications(!notifications)}
            className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 ${notifications ? 'bg-primary' : 'bg-gray-200'}`}
          >
             <div className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${notifications ? 'translate-x-5' : ''}`} />
          </button>
        </div>

        {/* Dark Mode */}
        <div className={`flex items-center justify-between p-4 border-b ${darkMode ? 'border-gray-600' : 'border-gray-50'}`}>
          <div className="flex items-center space-x-3">
             <div className="bg-purple-50 p-2 rounded-xl text-purple-600"><Moon size={20} /></div>
             <span className={`font-medium ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>Dark Mode</span>
          </div>
          <button 
            onClick={onToggleDarkMode}
            className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 ${darkMode ? 'bg-secondary' : 'bg-gray-200'}`}
          >
             <div className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${darkMode ? 'translate-x-5' : ''}`} />
          </button>
        </div>

        {/* Language */}
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center space-x-3">
             <div className="bg-orange-50 p-2 rounded-xl text-orange-600"><Globe size={20} /></div>
             <span className={`font-medium ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>Language</span>
          </div>
          <div className="flex items-center space-x-2 text-gray-400">
            <span className={`text-sm ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>English</span>
            <ChevronRight size={16} />
          </div>
        </div>

      </div>

      <button 
        onClick={onLogout}
        className={`w-full py-4 rounded-2xl font-bold flex items-center justify-center space-x-2 transition-colors ${darkMode ? 'bg-red-900/20 text-red-400 active:bg-red-900/30' : 'bg-red-50 text-red-600 active:bg-red-100'}`}
      >
        <LogOut size={20} />
        <span>Log Out</span>
      </button>

      <div className="mt-auto py-6 text-center">
        <p className="text-xs text-gray-400">Mulabbi v1.0.3</p>
      </div>
    </div>
  );
};