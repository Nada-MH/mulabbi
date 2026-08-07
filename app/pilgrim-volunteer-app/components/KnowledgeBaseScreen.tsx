import React, { useState } from 'react';
import { ChevronLeft, Search, FileText, Clock, ChevronRight, AlertTriangle, Shield, Heart } from 'lucide-react';
import { normalizeText } from '../utils/validation';

interface KnowledgeBaseScreenProps {
  onBack: () => void;
}

const KNOWLEDGE_SEARCH_MAX = 80;

export const KnowledgeBaseScreen: React.FC<KnowledgeBaseScreenProps> = ({ onBack }) => {
  const [activeTab, setActiveTab] = useState<'protocols' | 'history'>('protocols');
  const [searchQuery, setSearchQuery] = useState('');

  const protocols = [
    { id: 1, title: 'Heat Stroke Response', category: 'Medical', icon: Heart, color: 'text-red-500 bg-red-50' },
    { id: 2, title: 'Crowd Crush Prevention', category: 'Safety', icon: Shield, color: 'text-blue-500 bg-blue-50' },
    { id: 3, title: 'Lost Pilgrim Procedure', category: 'General', icon: FileText, color: 'text-orange-500 bg-orange-50' },
    { id: 4, title: 'Emergency Evacuation', category: 'Safety', icon: AlertTriangle, color: 'text-yellow-500 bg-yellow-50' },
  ];

  const history = [
    { id: 101, title: 'Dehydration Case at Gate 4', time: '2 hours ago', status: 'Resolved' },
    { id: 102, title: 'Wheelchair Request', time: '5 hours ago', status: 'Resolved' },
    { id: 103, title: 'Lost Child Reunited', time: 'Yesterday', status: 'Closed' },
  ];

  const normalizedQuery = normalizeText(searchQuery).toLowerCase();
  const filteredProtocols = normalizedQuery
    ? protocols.filter((item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery)
      )
    : protocols;

  const filteredHistory = normalizedQuery
    ? history.filter((item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.status.toLowerCase().includes(normalizedQuery) ||
        item.time.toLowerCase().includes(normalizedQuery)
      )
    : history;

  return (
    <div className="flex flex-col h-full bg-bgLight animate-in slide-in-from-right duration-300">
      <div className="bg-white p-4 pt-12 shadow-sm z-10">
         <div className="flex items-center mb-4">
            <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-gray-100 text-gray-600">
                <ChevronLeft size={24} />
            </button>
            <h1 className="font-bold text-xl text-gray-800 ml-2">Resources</h1>
         </div>
         
         {/* Search */}
         <div className="relative mb-6">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
            <input 
              type="text" 
              placeholder="Search protocols & reports..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              maxLength={KNOWLEDGE_SEARCH_MAX}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-10 pr-4 outline-none focus:ring-2 focus:ring-secondary/20"
            />
         </div>

         {/* Tabs */}
         <div className="flex bg-gray-100 p-1 rounded-xl">
            <button 
              onClick={() => setActiveTab('protocols')}
              className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'protocols' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500'}`}
            >
              Protocols
            </button>
            <button 
              onClick={() => setActiveTab('history')}
              className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'history' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500'}`}
            >
              Incident History
            </button>
         </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'protocols' ? (
            <div className="space-y-3">
               {filteredProtocols.length === 0 && (
                   <div className="bg-white p-4 rounded-2xl border border-gray-100 text-sm text-gray-500 shadow-sm">
                      No protocol matches "{normalizeText(searchQuery)}".
                   </div>
               )}
               {filteredProtocols.map((item) => (
                   <button key={item.id} className="w-full bg-white p-4 rounded-2xl border border-gray-100 flex items-center justify-between active:scale-[0.98] transition-transform shadow-sm">
                      <div className="flex items-center space-x-4">
                         <div className={`w-12 h-12 rounded-full flex items-center justify-center ${item.color}`}>
                            <item.icon size={20} />
                         </div>
                         <div className="text-left">
                            <h3 className="font-bold text-gray-800">{item.title}</h3>
                            <span className="text-xs text-gray-500 font-medium bg-gray-50 px-2 py-0.5 rounded-md">{item.category}</span>
                         </div>
                      </div>
                      <ChevronRight size={20} className="text-gray-300" />
                   </button>
               ))}
            </div>
        ) : (
            <div className="space-y-3">
               {filteredHistory.length === 0 && (
                   <div className="bg-white p-4 rounded-2xl border border-gray-100 text-sm text-gray-500 shadow-sm">
                      No incident history matches "{normalizeText(searchQuery)}".
                   </div>
               )}
               {filteredHistory.map((item) => (
                   <div key={item.id} className="w-full bg-white p-4 rounded-2xl border border-gray-100 flex items-center justify-between shadow-sm">
                      <div className="flex items-center space-x-4">
                         <div className="w-12 h-12 rounded-full flex items-center justify-center bg-gray-50 text-gray-500">
                            <Clock size={20} />
                         </div>
                         <div className="text-left">
                            <h3 className="font-bold text-gray-800">{item.title}</h3>
                            <p className="text-xs text-gray-400">{item.time}</p>
                         </div>
                      </div>
                      <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-1 rounded-md">{item.status}</span>
                   </div>
               ))}
            </div>
        )}
      </div>
    </div>
  );
};
