import React, { useEffect, useState } from 'react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';
import { AlertCircle, Activity, Clock, Users } from 'lucide-react';
import { MapVisualization } from '../components/MapVisualization';
import { DashboardResponse } from '../types';
import { portalApi } from '../services/portalApi';

interface DashboardViewProps {
  onNavigateToMap: (id?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigateToMap }) => {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const loadDashboard = async () => {
      try {
        const response = await portalApi.getDashboard();
        if (!isMounted) return;
        setData(response);
        setError('');
      } catch (err: any) {
        if (!isMounted) return;
        setError(err?.message || 'Could not load the operations dashboard.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadDashboard();
    const interval = window.setInterval(() => void loadDashboard(), 30000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, []);

  if (loading) {
    return <div className="h-full flex items-center justify-center text-gray-500">Loading operational dashboard...</div>;
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
        {error || 'Could not load the operations dashboard.'}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-6 h-full">
      <div className="col-span-12 lg:col-span-8 flex flex-col gap-6">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Crowd Level</p>
                <h3 className="text-2xl font-bold text-charcoal mt-1">{data.summary.crowdLevel}</h3>
              </div>
              <div className="bg-red-100 p-2 rounded-lg text-red-600"><Users size={18} /></div>
            </div>
            <div className="mt-4 h-10 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.crowdTrend}>
                  <Line type="monotone" dataKey="load" stroke="#DC2626" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Active Incidents</p>
                <h3 className="text-2xl font-bold text-charcoal mt-1">{data.summary.activeIncidents}</h3>
              </div>
              <div className="bg-gold/20 p-2 rounded-lg text-gold-hover"><AlertCircle size={18} /></div>
            </div>
            <p className="text-xs text-green-600 mt-4 flex items-center gap-1">
              <Activity size={12} /> {data.alerts.length} live alerts monitored
            </p>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Avg Response</p>
                <h3 className="text-2xl font-bold text-charcoal mt-1">{data.summary.avgResponse}</h3>
              </div>
              <div className="bg-blue-100 p-2 rounded-lg text-blue-600"><Clock size={18} /></div>
            </div>
            <p className="text-xs text-gray-400 mt-4">Volunteer dispatch acceptance window</p>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Resources</p>
                <h3 className="text-2xl font-bold text-charcoal mt-1">{data.summary.resourceUtilization}</h3>
              </div>
              <div className="bg-green-100 p-2 rounded-lg text-green-700"><Activity size={18} /></div>
            </div>
            <p className="text-xs text-gray-400 mt-4">{data.summary.activeVolunteers} active volunteer units</p>
          </div>
        </div>

        <div className="flex-1 bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-serif font-bold text-lg text-charcoal">Real-Time Operational Map</h3>
            <div className="flex gap-2">
              <span className="flex items-center gap-2 text-xs px-3 py-1 bg-red-100 text-red-700 rounded-full font-medium">
                <span className="w-2 h-2 bg-red-600 rounded-full animate-pulse"></span>
                Heatmap Active
              </span>
            </div>
          </div>
          <div className="flex-1 rounded-lg overflow-hidden border border-gray-200">
            <MapVisualization incidents={data.incidents} resources={data.resources} showHeatmap={true} />
          </div>
        </div>
      </div>

      <div className="col-span-12 lg:col-span-4 flex flex-col bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 bg-gray-50">
          <h3 className="font-serif font-bold text-lg text-charcoal flex items-center gap-2">
            <AlertCircle size={20} className="text-gold" />
            Live Alert Feed
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {data.alerts.length === 0 && (
            <div className="p-4 text-sm text-gray-500">No active crowd alerts right now.</div>
          )}
          {data.alerts.map((alert) => (
            <button
              key={alert.id}
              type="button"
              onClick={() => onNavigateToMap(alert.primaryIncidentId)}
              className="w-full text-left p-3 hover:bg-cream rounded-lg border border-transparent hover:border-gold/20 transition-all cursor-pointer group"
            >
              <div className="flex justify-between items-start mb-1">
                <span className={`text-xs font-bold px-2 py-0.5 rounded ${alert.riskScore > 80 ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>
                  Risk: {alert.riskScore}%
                </span>
                <span className="text-xs text-gray-400 font-mono">{alert.time}</span>
              </div>
              <h4 className="text-sm font-bold text-charcoal group-hover:text-gold transition-colors">{alert.zone}</h4>
              <p className="text-xs text-gray-500 mt-1">{alert.message}</p>
            </button>
          ))}
        </div>
        <div className="p-3 border-t border-gray-100">
          <button
            onClick={() => onNavigateToMap()}
            className="w-full py-2 bg-charcoal text-cream text-sm font-bold rounded hover:bg-black transition-colors"
          >
            View All Alerts on Map
          </button>
        </div>
      </div>
    </div>
  );
};
