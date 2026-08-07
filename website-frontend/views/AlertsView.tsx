import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Clock, MapPin, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { Alert } from '../types';
import { portalApi } from '../services/portalApi';

interface AlertsViewProps {
  onNavigateToMap: (id?: string) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ onNavigateToMap }) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [criticalCount, setCriticalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadAlerts = async () => {
      try {
        const response = await portalApi.getAlerts();
        if (!isMounted) return;
        setAlerts(response.alerts);
        setCriticalCount(response.criticalCount);
        setError('');
      } catch (err: any) {
        if (!isMounted) return;
        setError(err?.message || 'Could not load crowd alerts.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadAlerts();
    const interval = window.setInterval(() => void loadAlerts(), 30000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, []);

  const handleBroadcast = async (alertId: string) => {
    try {
      setBusyAlertId(alertId);
      const response = await portalApi.broadcastAlert(alertId);
      setBroadcastMessage(response.message);
      window.setTimeout(() => setBroadcastMessage(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'Could not broadcast this warning.');
    } finally {
      setBusyAlertId(null);
    }
  };

  if (loading) {
    return <div className="h-full flex items-center justify-center text-gray-500">Loading crowd alerts...</div>;
  }

  if (error && alerts.length === 0) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-6">
      <div className="bg-red-50 border-l-4 border-red-500 p-6 rounded-r-xl flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-red-100 rounded-full text-red-600">
            <AlertTriangle size={24} />
          </div>
          <div>
            <h3 className="text-xl font-bold text-red-900 font-serif">High Priority Warnings Active</h3>
            <p className="text-red-700 text-sm mt-1">
              {criticalCount} critical crowd alerts require immediate attention.
            </p>
          </div>
        </div>
        <button
          onClick={() => alerts[0] && void handleBroadcast(alerts[0].id)}
          disabled={!alerts[0] || busyAlertId === alerts[0]?.id}
          className="px-6 py-2 bg-red-600 text-white font-bold rounded shadow hover:bg-red-700 transition-colors disabled:opacity-60"
        >
          {busyAlertId === alerts[0]?.id ? 'Broadcasting...' : 'Broadcast Warning'}
        </button>
      </div>

      {broadcastMessage && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {broadcastMessage}
        </div>
      )}

      {error && alerts.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {alerts.length === 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 text-sm text-gray-500">
            No crowd alerts are active at the moment.
          </div>
        )}

        {alerts.map((alert) => (
          <div
            key={alert.id}
            className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-lg hover:border-gold transition-all group flex flex-col"
          >
            <div className="p-5 flex justify-between items-start border-b border-gray-50">
              <div className="flex flex-col">
                <span className="text-xs text-gray-400 font-mono mb-1">{alert.id}</span>
                <h4 className="text-lg font-bold text-charcoal group-hover:text-gold transition-colors">{alert.zone}</h4>
              </div>
              <div className={`flex items-center justify-center w-12 h-12 rounded-lg font-bold text-lg border-2 ${
                alert.riskScore > 80 ? 'bg-red-50 text-red-600 border-red-100' : 'bg-yellow-50 text-yellow-600 border-yellow-100'
              }`}>
                {alert.riskScore}
              </div>
            </div>

            <div className="p-5 flex-1 space-y-4">
              <div className="flex items-center gap-3 text-sm text-gray-600">
                <MapPin size={16} className="text-gray-400" />
                <span>{alert.zone}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-gray-600">
                <Clock size={16} className="text-gray-400" />
                <span>Detected at {alert.time}</span>
              </div>
              <div className="flex items-center gap-3 text-sm font-medium">
                {alert.trend === 'Up' ? (
                  <TrendingUp size={16} className="text-red-500" />
                ) : alert.trend === 'Down' ? (
                  <TrendingDown size={16} className="text-green-500" />
                ) : (
                  <Minus size={16} className="text-gray-400" />
                )}
                <span className={alert.trend === 'Up' ? 'text-red-600' : alert.trend === 'Down' ? 'text-green-600' : 'text-gray-500'}>
                  Trend: {alert.trend}
                </span>
              </div>

              <div className="pt-2">
                <p className="text-sm text-charcoal bg-gray-50 p-3 rounded border border-gray-100">
                  {alert.message}
                </p>
              </div>
            </div>

            <div className="p-4 bg-gray-50 flex items-center justify-between gap-3 group-hover:bg-gold/10 transition-colors">
              <button
                onClick={() => onNavigateToMap(alert.primaryIncidentId)}
                className="flex items-center gap-2 text-sm font-semibold text-charcoal group-hover:text-gold-hover"
              >
                <span>Locate on Map</span>
                <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
              </button>
              <button
                onClick={() => void handleBroadcast(alert.id)}
                disabled={busyAlertId === alert.id}
                className="px-3 py-2 text-xs font-bold rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busyAlertId === alert.id ? 'Sending...' : 'Broadcast'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
