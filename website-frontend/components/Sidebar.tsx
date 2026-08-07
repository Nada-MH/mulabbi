import React from 'react';
import { LayoutDashboard, AlertTriangle, Map, FileText, Settings, LogOut, Users, Database, ShieldCheck } from 'lucide-react';
import { ViewState } from '../App';
import { UserRole } from '../types';
import { Logo } from './Logo';

interface SidebarProps {
  currentView: ViewState;
  onViewChange: (view: ViewState) => void;
  userRole: UserRole;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentView, onViewChange, userRole, onLogout }) => {
  const mohuItems = [
    { id: ViewState.DASHBOARD, label: 'Dashboard', icon: LayoutDashboard },
    { id: ViewState.ALERTS, label: 'Crowd Alerts', icon: AlertTriangle },
    { id: ViewState.MAP, label: 'Incident Map', icon: Map },
    { id: ViewState.REPORTS, label: 'Reporting', icon: FileText },
  ];

  const adminItems = [
    { id: ViewState.ADMIN_ACCOUNTS, label: 'Account Management', icon: Users },
    { id: ViewState.ADMIN_SECURITY, label: 'Security Authentication Management', icon: ShieldCheck },
    { id: ViewState.ADMIN_RECOVERY, label: 'Recovery Control', icon: Database },
  ];

  const menuItems = userRole === 'ADMIN' ? adminItems : mohuItems;

  return (
    <aside className="w-64 bg-dark-green text-cream flex flex-col shadow-2xl z-20">
      <div className="h-40 flex items-center justify-center border-b border-light-green/20">
        <div className="flex flex-col items-center">
          <div className="mb-2">
            <Logo className="w-16 h-16" color="light" />
          </div>
          <h1 className="font-serif text-3xl font-bold tracking-wider text-cream">MULABBI</h1>
          <span className="text-xs font-sans tracking-[0.2em] text-gold uppercase mt-1">ملبي</span>
        </div>
      </div>

      <div className="px-4 pt-4">
        <div
          className={`text-xs font-bold uppercase tracking-wide text-center py-1 rounded border ${
            userRole === 'ADMIN'
              ? 'bg-purple-900/50 text-purple-200 border-purple-500/30'
              : 'bg-gold/10 text-gold border-gold/20'
          }`}
        >
          {userRole === 'ADMIN' ? 'System Administrator' : 'MoHU Authority'}
        </div>
      </div>

      <nav className="flex-1 py-4 px-3 space-y-2">
        {menuItems.map((item) => {
          const isActive = currentView === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              className={`w-full flex items-center gap-4 px-4 py-3 rounded-lg transition-all duration-200 group ${
                isActive
                  ? 'bg-gold text-white shadow-lg translate-x-1'
                  : 'hover:bg-white/10 text-cream/80 hover:text-white'
              }`}
            >
              <item.icon size={20} className={isActive ? 'text-white' : 'text-gold'} />
              <span className={`text-sm font-medium ${isActive ? 'font-bold' : ''}`}>{item.label}</span>
              {isActive && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-light-green/20 space-y-2">
        {userRole === 'MOHU' && (
          <button className="w-full flex items-center gap-3 px-4 py-2 text-sm text-cream/70 hover:text-white transition-colors">
            <Settings size={18} />
            <span>Settings</span>
          </button>
        )}
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-300 hover:text-red-100 transition-colors"
        >
          <LogOut size={18} />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};
