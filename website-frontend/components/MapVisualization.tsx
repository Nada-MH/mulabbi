import React from 'react';
import { Coordinates, Incident, Resource } from '../types';
import { MapPin, Navigation, Siren } from 'lucide-react';

interface MapVisualizationProps {
  incidents: Incident[];
  resources?: Resource[];
  activeId?: string | null;
  onMarkerClick?: (id: string, type: 'incident' | 'resource') => void;
  showHeatmap?: boolean;
}

export const MapVisualization: React.FC<MapVisualizationProps> = ({
  incidents,
  resources = [],
  activeId,
  onMarkerClick,
  showHeatmap = false
}) => {
  return (
    <div className="relative w-full h-full bg-[#e6e2d3] rounded-xl overflow-hidden shadow-inner group border border-stone-200">
      {/* Abstract Map Background */}
      <div className="absolute inset-0 opacity-20 pointer-events-none">
        {/* Simplified Geometric Map Patterns mimicking Holy Site layouts */}
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#245730" strokeWidth="0.5"/>
            </pattern>
            <rect width="100%" height="100%" fill="url(#grid)" />
            
            {/* Roads/Paths */}
            <path d="M 0 30 Q 50 10 100 30" stroke="#3D3D3C" strokeWidth="20" fill="none" strokeLinecap="round" opacity="0.1"/>
            <path d="M 30 0 Q 50 50 30 100" stroke="#3D3D3C" strokeWidth="15" fill="none" strokeLinecap="round" opacity="0.1"/>
            <circle cx="50%" cy="50%" r="150" stroke="#BE924F" strokeWidth="2" fill="none" strokeDasharray="5,5" />
            <circle cx="50%" cy="50%" r="50" fill="#fff" opacity="0.5" />
        </svg>
      </div>

      {/* Heatmap Overlay */}
      {showHeatmap && (
        <div className="absolute inset-0 opacity-30 pointer-events-none mix-blend-multiply" 
             style={{
               background: 'radial-gradient(circle at 45% 30%, rgba(255,0,0,0.4), transparent 30%), radial-gradient(circle at 62% 55%, rgba(255,0,0,0.6), transparent 25%)'
             }} 
        />
      )}

      {/* Resource Markers */}
      {resources.map((res) => (
        <button
          key={res.id}
          onClick={(e) => { e.stopPropagation(); onMarkerClick?.(res.id, 'resource'); }}
          className="absolute transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300 hover:scale-125 hover:z-20"
          style={{ left: `${res.location.x}%`, top: `${res.location.y}%` }}
        >
          <div className="relative group">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-lg border-2 border-white
              ${res.type === 'Ambulance' ? 'bg-blue-600' : 'bg-green-600'} text-white`}>
              <Navigation size={14} className="transform rotate-45" />
            </div>
            {/* Tooltip */}
            <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-charcoal text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30">
              {res.name}
            </div>
          </div>
        </button>
      ))}

      {/* Incident Markers */}
      {incidents.map((inc) => {
        const isActive = activeId === inc.id;
        return (
          <button
            key={inc.id}
            onClick={(e) => { e.stopPropagation(); onMarkerClick?.(inc.id, 'incident'); }}
            className={`absolute transform -translate-x-1/2 -translate-y-1/2 transition-all duration-500
              ${isActive ? 'z-30 scale-125' : 'z-10 hover:scale-110'}
            `}
            style={{ left: `${inc.location.x}%`, top: `${inc.location.y}%` }}
          >
            <div className="relative">
              {/* Pulse Effect for High Severity */}
              {(inc.severity === 'Critical' || inc.severity === 'High') && (
                <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${isActive ? 'bg-gold' : 'bg-red-500'}`}></span>
              )}
              
              {/* Icon Container */}
              <div className={`w-10 h-10 rounded-full flex items-center justify-center shadow-xl border-2 
                ${isActive ? 'bg-charcoal border-gold text-gold' : 
                  inc.severity === 'Critical' ? 'bg-red-600 border-white text-white' : 
                  'bg-white border-charcoal text-charcoal'}
              `}>
                {inc.type === 'SOS' || inc.severity === 'Critical' ? <Siren size={18} /> : <MapPin size={18} />}
              </div>

              {/* Selection Indicator Ring */}
              {isActive && (
                <div className="absolute -inset-4 border-2 border-dashed border-charcoal rounded-full animate-spin-slow opacity-50 pointer-events-none"></div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};