import React from 'react';
import { Bell, Search, User } from 'lucide-react';
import { PortalSessionUser } from '../types';

interface HeaderProps {
  title: string;
  user: PortalSessionUser;
}

export const Header: React.FC<HeaderProps> = ({ title, user }) => {
  return (
    <header className="h-20 bg-white border-b border-gray-100 px-8 flex items-center justify-between shadow-sm z-10">
      <div>
        <h2 className="text-2xl font-serif font-bold text-charcoal">{title}</h2>
        <p className="text-xs text-gray-400 font-sans mt-1">Ministry of Hajj and Umrah • Operations Center</p>
      </div>

      <div className="flex items-center gap-6">
        <div className="hidden md:flex items-center bg-gray-50 border border-gray-200 rounded-full px-4 py-2 w-64 focus-within:ring-2 focus-within:ring-gold/20 transition-all">
          <Search size={16} className="text-gray-400" />
          <input
            type="text"
            placeholder="Search incidents, IDs..."
            className="bg-transparent border-none outline-none text-sm ml-2 w-full text-charcoal placeholder-gray-400"
          />
        </div>

        <button className="relative p-2 text-gray-500 hover:text-gold transition-colors">
          <Bell size={20} />
          <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border border-white"></span>
        </button>

        <div className="flex items-center gap-3 pl-6 border-l border-gray-100">
          <div className="text-right hidden md:block">
            <p className="text-sm font-bold text-charcoal">{user.fullName}</p>
            <p className="text-xs text-gold font-medium">{user.displayRole}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-dark-green flex items-center justify-center text-gold border-2 border-gold shadow-md">
            <User size={20} />
          </div>
        </div>
      </div>
    </header>
  );
};
