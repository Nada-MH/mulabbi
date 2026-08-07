import React, { useState } from 'react';
import { CrowdData, Zone } from '../types/crowd';
import { getRiskColor } from '../utils/crowdRisk';
import { Clock, DoorOpen, ChevronRight, Layers } from 'lucide-react';

interface CrowdVisualizerProps {
    data: CrowdData[];
    zones: Zone[];
    onZoneClick: (zoneId: string) => void;
    darkMode?: boolean;
}

const CrowdVisualizer: React.FC<CrowdVisualizerProps> = ({ data, zones, onZoneClick, darkMode }) => {
    const [activeTab, setActiveTab] = useState<'MATAF' | 'MASAA'>('MATAF');

    // Filter data based on active tab
    const filteredData = data.filter(d => {
        const zone = zones.find(z => z.id === d.zoneId);
        return zone?.type === activeTab;
    });

    const sortedData = filteredData.sort((a, b) => {
        const zoneA = zones.find(z => z.id === a.zoneId);
        const zoneB = zones.find(z => z.id === b.zoneId);
        const order = ['3', '2', '1', 'G'];
        return order.indexOf(zoneA?.label || '') - order.indexOf(zoneB?.label || '');
    });

    return (
        <div className="w-full">
            {/* Slicer / Tabs */}
            <div className="flex justify-center mb-4">
                <div className={`flex p-0.5 rounded-full ${darkMode ? 'bg-gray-700' : 'bg-gray-200'} relative`}>
                    <button
                        onClick={() => setActiveTab('MATAF')}
                        className={`px-5 py-1.5 rounded-full text-xs font-bold transition-all duration-300 z-10 ${activeTab === 'MATAF' ? 'bg-[#be924f] text-white shadow-sm' : (darkMode ? 'text-gray-400' : 'text-gray-600')}`}
                    >
                        المطاف (Mataf)
                    </button>
                    <button
                        onClick={() => setActiveTab('MASAA')}
                        className={`px-5 py-1.5 rounded-full text-xs font-bold transition-all duration-300 z-10 ${activeTab === 'MASAA' ? 'bg-[#be924f] text-white shadow-sm' : (darkMode ? 'text-gray-400' : 'text-gray-600')}`}
                    >
                        المسعى (Masaa)
                    </button>
                </div>
            </div>

            {/* Visual Layered View - COMPACT */}
            <div className="relative min-h-[300px] flex flex-col items-center justify-center gap-2 py-2">

                {/* Connecting Lines (Decorative) */}
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-gray-300 to-transparent opacity-20 -translate-x-1/2 pointer-events-none"></div>

                {sortedData.map((item, index) => {
                    const zone = zones.find(z => z.id === item.zoneId);
                    const color = getRiskColor(item.riskLevel);

                    return (
                        <div
                            key={item.zoneId}
                            onClick={() => onZoneClick(item.zoneId)}
                            className={`relative w-full max-w-sm transition-all duration-300 hover:scale-[1.02] cursor-pointer group animate-in slide-in-from-bottom-${(index + 1) * 2}`}
                        >
                            {/* Card Content - Compact */}
                            <div
                                className={`flex items-stretch rounded-lg overflow-hidden shadow-sm border backdrop-blur-sm transition-colors ${darkMode ? 'bg-gray-800/90 border-gray-700' : 'bg-white/95 border-gray-200'}`}
                                style={{ borderColor: color, borderWidth: '1px' }}
                            >
                                {/* Left Impact Bar / Icon - Smaller */}
                                <div
                                    className="w-10 flex flex-col items-center justify-center text-white font-bold text-base"
                                    style={{ backgroundColor: color }}
                                >
                                    {zone?.label}
                                </div>

                                {/* Main Info */}
                                <div className="flex-1 p-2 flex flex-col justify-between">
                                    <div className="flex justify-between items-start">
                                        <div className="overflow-hidden">
                                            <h3 className={`font-bold text-sm leading-tight truncate ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                                                {zone?.nameAr}
                                            </h3>
                                            <p className={`text-[9px] ${darkMode ? 'text-gray-400' : 'text-gray-500'} font-medium truncate`}>
                                                {zone?.nameEn}
                                            </p>
                                        </div>
                                        <div className="text-right flex-shrink-0 ml-2">
                                            <div className="text-[10px] font-bold px-1.5 py-0.5 rounded text-white shadow-sm" style={{ backgroundColor: color }}>
                                                {Math.round(item.density)}%
                                            </div>
                                        </div>
                                    </div>

                                    {/* Stats Row - Compact */}
                                    <div className={`flex items-center gap-2 mt-1.5 text-[9px] ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                                        {item.estimatedTime && (
                                            <div className="flex items-center gap-1 opacity-90">
                                                <Clock size={10} className={darkMode ? "text-gray-400" : "text-gray-500"} />
                                                <span>{item.estimatedTime} min</span>
                                            </div>
                                        )}
                                        {item.accessGates && (
                                            <div className="flex items-center gap-1 opacity-90">
                                                <DoorOpen size={10} className={darkMode ? "text-gray-400" : "text-gray-500"} />
                                                <span className="truncate max-w-[100px]">Gt: {item.accessGates.join(', ')}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Action Icon - Minimal */}
                                <div className={`w-6 flex items-center justify-center ${darkMode ? 'bg-gray-700/50' : 'bg-gray-50'}`}>
                                    <ChevronRight size={14} className="text-gray-400 group-hover:text-gray-600 transition-colors" />
                                </div>
                            </div>
                        </div>
                    );
                })}

                {filteredData.length === 0 && (
                    <div className="text-center opacity-50 py-10 text-xs">No data available.</div>
                )}
            </div>
        </div>
    );
};

export default CrowdVisualizer;
