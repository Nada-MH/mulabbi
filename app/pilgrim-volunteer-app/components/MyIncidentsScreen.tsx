import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, RefreshCw, Clock, CheckCircle, AlertCircle, MapPin, Loader2, UserCheck, Navigation, ShieldCheck, XCircle } from 'lucide-react';
import * as api from '../services/apiService';

interface MyIncidentsScreenProps {
    onBack: () => void;
    darkMode?: boolean;
}

interface Incident {
    id: string;
    type: string;
    priority: string;
    status: string;
    title: string;
    description?: string;
    latitude: number;
    longitude: number;
    zone_name?: string;
    assigned_count?: number;
    created_at: string;
    updated_at: string;
    resolved_at?: string;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: any }> = {
    PENDING: { label: 'Pending', color: 'text-amber-600', bg: 'bg-amber-50 border-amber-200', icon: Clock },
    VERIFIED: { label: 'Verified', color: 'text-blue-600', bg: 'bg-blue-50 border-blue-200', icon: ShieldCheck },
    ASSIGNED: { label: 'Volunteer Assigned', color: 'text-indigo-600', bg: 'bg-indigo-50 border-indigo-200', icon: UserCheck },
    EN_ROUTE: { label: 'Help On The Way', color: 'text-orange-600', bg: 'bg-orange-50 border-orange-200', icon: Navigation },
    ASSISTING: { label: 'Being Assisted', color: 'text-primary', bg: 'bg-primary/5 border-primary/20', icon: UserCheck },
    RESOLVED: { label: 'Resolved', color: 'text-green-600', bg: 'bg-green-50 border-green-200', icon: CheckCircle },
    CLOSED: { label: 'Closed', color: 'text-gray-500', bg: 'bg-gray-50 border-gray-200', icon: XCircle },
    FALSE_ALARM: { label: 'False Alarm', color: 'text-gray-400', bg: 'bg-gray-50 border-gray-200', icon: XCircle },
};

const TYPE_EMOJI: Record<string, string> = {
    SOS: '🚨', MEDICAL: '🏥', HAZARD: '⚠️', GENERAL: '📝', NON_URGENT: '🔧',
    LOST_PERSON: '🔍', MISSING_PERSON: '🔍', NAVIGATION: '🧭',
};

export const MyIncidentsScreen: React.FC<MyIncidentsScreenProps> = ({ onBack, darkMode = false }) => {
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [error, setError] = useState('');

    const fetchIncidents = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true); else setLoading(true);
        setError('');
        try {
            const data = await api.getMyIncidents();
            setIncidents(data.incidents || []);
        } catch (err: any) {
            console.error('Failed to load incidents:', err);
            setError(err?.message || 'Unable to load your reports right now.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchIncidents();

        // Listen for real-time status updates
        const socket = api.getSocket();
        const handleStatus = (data: { incidentId: string; status: string }) => {
            setIncidents(prev => prev.map(inc =>
                inc.id === data.incidentId ? { ...inc, status: data.status, updated_at: new Date().toISOString() } : inc
            ));
        };
        socket.on('incident:status', handleStatus);

        return () => { socket.off('incident:status', handleStatus); };
    }, [fetchIncidents]);

    const formatTime = (iso: string) => {
        const d = new Date(iso);
        const now = new Date();
        const diffMs = now.getTime() - d.getTime();
        const diffMin = Math.floor(diffMs / 60000);
        if (diffMin < 1) return 'Just now';
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHr = Math.floor(diffMin / 60);
        if (diffHr < 24) return `${diffHr}h ago`;
        return d.toLocaleDateString();
    };

    const activeIncidents = incidents.filter(i => !['RESOLVED', 'CLOSED', 'FALSE_ALARM'].includes(i.status));
    const pastIncidents = incidents.filter(i => ['RESOLVED', 'CLOSED', 'FALSE_ALARM'].includes(i.status));

    return (
        <div className={`flex-1 flex flex-col h-full ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
            {/* Header */}
            <div className={`p-4 flex items-center justify-between shadow-sm ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
                <div className="flex items-center">
                    <button onClick={onBack} className="p-2 rounded-full hover:bg-gray-100/10">
                        <ChevronLeft size={24} className={darkMode ? 'text-white' : 'text-gray-600'} />
                    </button>
                    <h1 className={`text-lg font-bold ml-2 ${darkMode ? 'text-white' : 'text-gray-800'}`}>My Reports</h1>
                </div>
                <button
                    onClick={() => fetchIncidents(true)}
                    disabled={refreshing}
                    className="p-2 rounded-full hover:bg-gray-100/10"
                >
                    <RefreshCw size={18} className={`${refreshing ? 'animate-spin' : ''} ${darkMode ? 'text-white' : 'text-gray-500'}`} />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {error && (
                    <div className={`rounded-2xl px-4 py-3 text-sm border flex items-center justify-between gap-3 ${darkMode ? 'bg-red-900/20 border-red-800 text-red-300' : 'bg-red-50 border-red-100 text-red-600'}`}>
                        <span>{error}</span>
                        <button onClick={() => fetchIncidents(true)} className="font-bold underline underline-offset-2 whitespace-nowrap">
                            Retry
                        </button>
                    </div>
                )}
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20">
                        <Loader2 size={32} className="text-primary animate-spin mb-3" />
                        <p className="text-gray-400 text-sm">Loading your reports...</p>
                    </div>
                ) : incidents.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                            <AlertCircle size={28} className="text-gray-300" />
                        </div>
                        <p className={`font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>No reports yet</p>
                        <p className="text-gray-400 text-sm mt-1">Incidents you report will appear here</p>
                    </div>
                ) : (
                    <>
                        {/* Active */}
                        {activeIncidents.length > 0 && (
                            <div>
                                <h2 className={`text-xs font-bold uppercase tracking-wider mb-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                    Active ({activeIncidents.length})
                                </h2>
                                <div className="space-y-3">
                                    {activeIncidents.map(inc => {
                                        const cfg = STATUS_CONFIG[inc.status] || STATUS_CONFIG.PENDING;
                                        const StatusIcon = cfg.icon;
                                        const expanded = expandedId === inc.id;
                                        return (
                                            <button
                                                key={inc.id}
                                                onClick={() => setExpandedId(expanded ? null : inc.id)}
                                                className={`w-full text-left rounded-2xl border p-4 transition-all ${darkMode ? 'bg-[#4a4a49] border-gray-600' : cfg.bg
                                                    }`}
                                            >
                                                <div className="flex items-start justify-between">
                                                    <div className="flex items-start space-x-3 flex-1">
                                                        <span className="text-xl">{TYPE_EMOJI[inc.type] || '📋'}</span>
                                                        <div className="flex-1 min-w-0">
                                                            <p className={`font-bold text-sm truncate ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                                                                {inc.title || inc.type}
                                                            </p>
                                                            <div className={`flex items-center space-x-1 mt-1 ${cfg.color}`}>
                                                                <StatusIcon size={14} />
                                                                <span className="text-xs font-bold">{cfg.label}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <span className="text-xs text-gray-400 whitespace-nowrap">{formatTime(inc.created_at)}</span>
                                                </div>

                                                {/* Expanded details */}
                                                {expanded && (
                                                    <div className={`mt-3 pt-3 border-t space-y-2 ${darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                                                        {inc.description && (
                                                            <p className={`text-xs ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{inc.description}</p>
                                                        )}
                                                        <div className="flex items-center space-x-4 text-xs text-gray-400">
                                                            <span className="flex items-center space-x-1">
                                                                <MapPin size={12} />
                                                                <span>{inc.zone_name || `${inc.latitude.toFixed(3)}, ${inc.longitude.toFixed(3)}`}</span>
                                                            </span>
                                                            <span>Priority: <strong className={inc.priority === 'CRITICAL' ? 'text-red-500' : inc.priority === 'HIGH' ? 'text-orange-500' : 'text-gray-500'}>{inc.priority}</strong></span>
                                                        </div>
                                                        {inc.assigned_count != null && inc.assigned_count > 0 && (
                                                            <p className="text-xs text-green-600 font-medium flex items-center space-x-1">
                                                                <UserCheck size={12} />
                                                                <span>{inc.assigned_count} volunteer(s) assigned</span>
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Past */}
                        {pastIncidents.length > 0 && (
                            <div>
                                <h2 className={`text-xs font-bold uppercase tracking-wider mb-2 mt-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                    Resolved ({pastIncidents.length})
                                </h2>
                                <div className="space-y-2">
                                    {pastIncidents.map(inc => {
                                        const cfg = STATUS_CONFIG[inc.status] || STATUS_CONFIG.CLOSED;
                                        return (
                                            <div
                                                key={inc.id}
                                                className={`rounded-xl border p-3 opacity-70 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-200'}`}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center space-x-2">
                                                        <span className="text-sm">{TYPE_EMOJI[inc.type] || '📋'}</span>
                                                        <p className={`font-medium text-sm ${darkMode ? 'text-white' : 'text-gray-700'}`}>
                                                            {inc.title || inc.type}
                                                        </p>
                                                    </div>
                                                    <span className={`text-xs font-bold ${cfg.color}`}>{cfg.label}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};
