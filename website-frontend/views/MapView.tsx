import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Navigation, Siren, User, X } from 'lucide-react';
import { MapVisualization } from '../components/MapVisualization';
import { Incident, Resource } from '../types';
import { portalApi } from '../services/portalApi';

interface MapViewProps {
  initialSelectedId?: string | null;
}

export const MapView: React.FC<MapViewProps> = ({ initialSelectedId }) => {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [activeIncidentId, setActiveIncidentId] = useState<string | null>(initialSelectedId || null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(Boolean(initialSelectedId));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchTargetId, setDispatchTargetId] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadMap = async () => {
      try {
        const response = await portalApi.getMapData();
        if (!isMounted) return;
        setIncidents(response.incidents);
        setResources(response.resources);
        setError('');
      } catch (err: any) {
        if (!isMounted) return;
        setError(err?.message || 'Could not load the live incident map.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadMap();
    const interval = window.setInterval(() => void loadMap(), 30000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!initialSelectedId) return;
    setActiveIncidentId(initialSelectedId);
    setIsSidebarOpen(true);
  }, [initialSelectedId]);

  const activeIncident = useMemo(
    () => incidents.find((incident) => incident.id === activeIncidentId) || null,
    [activeIncidentId, incidents]
  );

  const nearbyResources = useMemo(() => {
    if (!activeIncident) return [];
    return [...resources]
      .map((resource) => {
        const deltaX = resource.location.x - activeIncident.location.x;
        const deltaY = resource.location.y - activeIncident.location.y;
        const distance = Math.sqrt(deltaX ** 2 + deltaY ** 2);
        return {
          ...resource,
          distance,
        };
      })
      .sort((left, right) => left.distance - right.distance)
      .slice(0, 3);
  }, [activeIncident, resources]);

  const dispatchBlockedReason = useMemo(() => {
    if (!activeIncident) return '';
    if (activeIncident.status === 'Assigned') return 'A unit is already assigned to this incident.';
    if (activeIncident.status === 'Resolved') return 'Resolved incidents cannot be dispatched again.';
    return '';
  }, [activeIncident]);

  const handleMarkerClick = (id: string, type: 'incident' | 'resource') => {
    if (type === 'incident') {
      setActiveIncidentId(id);
      setIsSidebarOpen(true);
    }
  };

  const handleDispatch = async (volunteerId?: string) => {
    if (!activeIncident) return;

    try {
      setDispatching(true);
      setDispatchTargetId(volunteerId || null);
      setDispatchMessage('');
      setError('');
      const response = await portalApi.dispatchIncident(activeIncident.id, volunteerId);
      setDispatchMessage(response.message);
      const refreshed = await portalApi.getMapData();
      setIncidents(refreshed.incidents);
      setResources(refreshed.resources);
    } catch (err: any) {
      setError(err?.message || 'Could not dispatch a nearby unit.');
    } finally {
      setDispatching(false);
      setDispatchTargetId(null);
    }
  };

  if (loading) {
    return <div className="h-full flex items-center justify-center text-gray-500">Loading real-time map...</div>;
  }

  return (
    <div className="h-full relative flex rounded-xl overflow-hidden border border-gray-200 shadow-sm bg-white">
      {error && (
        <div className="absolute top-4 left-4 right-4 z-30 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {dispatchMessage && (
        <div className="absolute top-4 left-4 right-4 z-30 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {dispatchMessage}
        </div>
      )}

      <div className="flex-1 relative z-0">
        <MapVisualization incidents={incidents} resources={resources} activeId={activeIncidentId} onMarkerClick={handleMarkerClick} />

        <div className="absolute top-4 right-4 z-10 rounded-xl bg-white/95 border border-gray-200 shadow px-3 py-2 text-xs text-gray-600">
          <div className="font-bold text-charcoal">Live Map</div>
          <div>{incidents.length} incidents | {resources.length} active units</div>
        </div>
      </div>

      <div
        className={`absolute top-0 right-0 h-full w-96 bg-white shadow-2xl transform transition-transform duration-300 z-20 flex flex-col border-l border-gray-100 ${
          isSidebarOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {activeIncident ? (
          <>
            <div className="p-6 bg-charcoal text-cream flex justify-between items-start">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wide ${
                    activeIncident.severity === 'Critical' ? 'bg-red-500 text-white' : 'bg-gold text-white'
                  }`}>
                    {activeIncident.severity} Severity
                  </span>
                  <span className="text-gray-400 text-xs font-mono">{activeIncident.reference || activeIncident.id}</span>
                </div>
                <h3 className="text-xl font-serif font-bold">{activeIncident.title}</h3>
                <p className="text-sm text-gray-400 mt-1">{activeIncident.locationName}</p>
              </div>
              <button onClick={() => setIsSidebarOpen(false)} className="text-gray-400 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {activeIncident.pilgrim && (
                <div className="bg-cream rounded-lg p-4 border border-gold/20">
                  <h4 className="font-bold text-charcoal flex items-center gap-2 mb-3">
                    <User size={16} className="text-gold" />
                    Pilgrim Triage Card
                  </h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500 text-xs">Name</p>
                      <p className="font-semibold text-charcoal">{activeIncident.pilgrim.name}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs">Origin / Base</p>
                      <p className="font-semibold text-charcoal">{activeIncident.pilgrim.nationality}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs">Vitals</p>
                      <p className="font-semibold text-red-600 flex items-center gap-1">
                        <Activity size={12} /> {activeIncident.pilgrim.vitals?.heartRate || '--'} BPM
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs">Medical History</p>
                      <p className="font-semibold text-charcoal truncate">
                        {activeIncident.pilgrim.medicalHistory.length > 0 ? activeIncident.pilgrim.medicalHistory.join(', ') : 'No history recorded'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-sm font-bold text-gray-900 mb-2">Description</h4>
                <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded border border-gray-100">
                  {activeIncident.description}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-bold text-gray-900">Nearby Resources</h4>
                  <span className="text-xs text-green-600 font-medium bg-green-50 px-2 py-1 rounded-full">
                    Live roster
                  </span>
                </div>

                <div className="space-y-3">
                  {nearbyResources.length === 0 && (
                    <div className="p-3 border border-gray-200 rounded-lg text-sm text-gray-500">
                      No nearby resources are available right now.
                    </div>
                  )}
                  {nearbyResources.map((resource) => (
                    <div key={resource.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:border-gold transition-colors group bg-white">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs ${
                          resource.type === 'Ambulance' ? 'bg-blue-600' : 'bg-green-600'
                        }`}>
                          {resource.type[0]}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-charcoal">{resource.name}</p>
                          <p className="text-xs text-gray-500 flex items-center gap-1">
                            <Navigation size={10} /> {resource.specialty || resource.type} | {resource.status} | {resource.distance.toFixed(1)} map units away
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDispatch(resource.id)}
                        disabled={dispatching || resource.status !== 'Available'}
                        className="px-3 py-2 text-xs font-bold rounded-lg text-gold-hover hover:bg-gold/10 transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
                      >
                        {dispatching && dispatchTargetId === resource.id ? 'Sending...' : resource.status === 'Available' ? 'Assign' : 'Busy'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50">
              <button
                onClick={() => void handleDispatch()}
                disabled={dispatching || Boolean(dispatchBlockedReason)}
                className="w-full py-3 bg-dark-green text-white font-bold rounded shadow-lg hover:bg-green-900 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Siren size={18} />
                {dispatching && !dispatchTargetId ? 'Dispatching...' : 'Dispatch Recommended Unit'}
              </button>
              {dispatchBlockedReason && (
                <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {dispatchBlockedReason}
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400 p-8 text-center">
            Select an incident on the map to view live details.
          </div>
        )}
      </div>
    </div>
  );
};
