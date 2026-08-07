import React from 'react';
import { NavItem } from '../types';

interface BottomNavigationProps {
  items: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({ items, activeTab, onTabChange }) => {
  return (
    <div className={`border-t h-16 flex items-center justify-around px-2 absolute bottom-0 left-0 right-0 w-full z-[2000] shadow-[0_-5px_20px_rgba(0,0,0,0.1)] bg-white`}>
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onTabChange(item.id)}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${isActive ? 'text-secondary' : 'text-gray-500'
              }`}
          >
            <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
            <span className="text-xs font-medium">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
