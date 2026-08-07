import React, { useState, useEffect, useCallback } from 'react';
import {
    ChevronLeft, RefreshCw, AlertCircle, MapPin, Loader2, ShieldCheck,
    XCircle, CheckCircle, Clock, Navigation, UserCheck, Plus, Filter,
    MessageCircle, ArrowRight, AlertTriangle, Locate
} from 'lucide-react';
import * as api from '../services/apiService';
import { normalizeText, validateRequiredText } from '../utils/validation';

interface IncidentFeedScreenProps {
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
    pilgrim_name?: string;
    assigned_count?: number;
    created_at: string;
    updated_at: string;
}

const PRIORITY_COLORS: Record<string, string> = {
    CRITICAL: 'bg-red-500', HIGH: 'bg-orange-500', MEDIUM: 'bg-amber-400', LOW: 'bg-green-500',
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
    PENDING: { label: 'Pending', color: 'text-amber-600' },
    VERIFIED: { label: 'Verified', color: 'text-blue-600' },
    FALSE_ALARM: { label: 'False Alarm', color: 'text-gray-400' },
    ASSIGNED: { label: 'Assigned', color: 'text-indigo-600' },
    EN_ROUTE: { label: 'En Route', color: 'text-orange-600' },
    ASSISTING: { label: 'Assisting', color: 'text-primary' },
    RESOLVED: { label: 'Resolved', color: 'text-green-600' },
    CLOSED: { label: 'Closed', color: 'text-gray-500' },
};

const TYPE_EMOJI: Record<string, string> = {
    SOS: '🚨', MEDICAL: '🏥', HAZARD: '⚠️', GENERAL: '📝', NON_URGENT: '🔧',
    LOST_PERSON: '🔍', MISSING_PERSON: '🔍', NAVIGATION: '🧭',
};

const REPORT_TYPES = [
    { id: 'HAZARD', label: 'Crowd Hazard', emoji: '⚠️' },
    { id: 'MEDICAL', label: 'Medical', emoji: '🏥' },
    { id: 'GENERAL', label: 'General', emoji: '📝' },
    { id: 'SOS', label: 'Emergency', emoji: '🚨' },
];

export const IncidentFeedScreen: React.FC<IncidentFeedScreenProps> = ({ onBack, darkMode = false }) => {
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<string>('ALL');
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [feedError, setFeedError] = useState('');

    // Report form
    const [showReportForm, setShowReportForm] = useState(false);
    const [reportType, setReportType] = useState('HAZARD');
    const [reportTitle, setReportTitle] = useState('');
    const [reportDesc, setReportDesc] = useState('');
    const [reportSubmitting, setReportSubmitting] = useState(false);
    const [reportLocation, setReportLocation] = useState<{ lat: number; lng: number } | null>(null);
    const [reportError, setReportError] = useState('');
    const [reportFieldErrors, setReportFieldErrors] = useState<Record<string, string>>({});

    const fetchFeed = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true); else setLoading(true);
        setFeedError('');
        try {
            const params: any = { limit: 50 };
            if (filter !== 'ALL') params.status = filter;
            const data = await api.getIncidentFeed(params);
            setIncidents(data.incidents || []);
        } catch (err: any) {
            console.error('Failed to load feed:', err);
            setFeedError(err?.message || 'Unable to load the incident feed right now.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [filter]);

    useEffect(() => {
        fetchFeed();
    }, [fetchFeed]);

    // Listen for real-time new incidents
    useEffect(() => {
        const socket = api.getSocket();
        const handleNew = (data: any) => {
            setIncidents(prev => [data, ...prev]);
        };
        const handleStatus = (data: { incidentId: string; status: string }) => {
            setIncidents(prev => prev.map(inc =>
                inc.id === data.incidentId ? { ...inc, status: data.status, updated_at: new Date().toISOString() } : inc
            ));
        };
        socket.on('incident:new', handleNew);
        socket.on('incident:status', handleStatus);
        return () => { socket.off('incident:new', handleNew); socket.off('incident:status', handleStatus); };
    }, []);

    const handleVerify = async (id: string) => {
        setUpdatingId(id);
        setFeedError('');
        try {
            await api.updateIncidentStatus(id, 'VERIFIED');
            setIncidents(prev => prev.map(inc =>
                inc.id === id ? { ...inc, status: 'VERIFIED', updated_at: new Date().toISOString() } : inc
            ));
        } catch (err: any) {
            console.error('Verify failed:', err);
            setFeedError(err?.message || 'Unable to verify this incident right now.');
        } finally {
            setUpdatingId(null);
        }
    };

    const handleFalseAlarm = async (id: string) => {
        setUpdatingId(id);
        setFeedError('');
        try {
            await api.updateIncidentStatus(id, 'FALSE_ALARM');
            setIncidents(prev => prev.map(inc =>
                inc.id === id ? { ...inc, status: 'FALSE_ALARM', updated_at: new Date().toISOString() } : inc
            ));
        } catch (err: any) {
            console.error('False alarm failed:', err);
            setFeedError(err?.message || 'Unable to mark this incident as a false alarm right now.');
        } finally {
            setUpdatingId(null);
        }
    };

    const handleResolve = async (id: string) => {
        setUpdatingId(id);
        setFeedError('');
        try {
            await api.updateIncidentStatus(id, 'RESOLVED');
            setIncidents(prev => prev.map(inc =>
                inc.id === id ? { ...inc, status: 'RESOLVED', updated_at: new Date().toISOString() } : inc
            ));
        } catch (err: any) {
            console.error('Resolve failed:', err);
            setFeedError(err?.message || 'Unable to resolve this incident right now.');
        } finally {
            setUpdatingId(null);
        }
    };

    const submitReport = async () => {
        const nextErrors: Record<string, string> = {};
        if (reportTitle && normalizeText(reportTitle).length > 80) {
            nextErrors.reportTitle = 'Title must be 80 characters or fewer.';
        }

        const descriptionError = validateRequiredText(reportDesc, 'Description', { min: 10, max: 400 });
        if (descriptionError) {
            nextErrors.reportDesc = descriptionError;
        }

        setReportFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            setReportError('Please correct the highlighted report fields.');
            return;
        }

        if (!reportLocation) {
            // Try to get location
            navigator.geolocation?.getCurrentPosition(
                (pos) => setReportLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                () => setReportLocation({ lat: 21.4225, lng: 39.8262 })
            );
            setReportError('Location is still loading. Please try again in a moment.');
            return;
        }

        setReportSubmitting(true);
        setReportError('');
        try {
            await api.createVolunteerIncident({
                type: reportType,
                title: normalizeText(reportTitle) || undefined,
                description: normalizeText(reportDesc) || undefined,
                latitude: reportLocation.lat,
                longitude: reportLocation.lng,
            });
            setShowReportForm(false);
            setReportTitle('');
            setReportDesc('');
            setReportFieldErrors({});
            fetchFeed(true);
        } catch (err) {
            console.error('Failed to report:', err);
            setReportError('Unable to submit the incident right now.');
        } finally {
            setReportSubmitting(false);
        }
    };

    // Auto-detect location for volunteer report
    useEffect(() => {
        if (showReportForm && !reportLocation) {
            navigator.geolocation?.getCurrentPosition(
                (pos) => setReportLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                () => setReportLocation({ lat: 21.4225, lng: 39.8262 }),
                { enableHighAccuracy: true, timeout: 10000 }
            );
        }
    }, [showReportForm]);

    const formatTime = (iso: string) => {
        const d = new Date(iso);
        const now = new Date();
        const diffMin = Math.floor((now.getTime() - d.getTime()) / 60000);
        if (diffMin < 1) return 'Just now';
        if (diffMin < 60) return `${diffMin}m ago`;
        return `${Math.floor(diffMin / 60)}h ago`;
    };

    const filters = ['ALL', 'PENDING', 'VERIFIED', 'ASSIGNED', 'EN_ROUTE', 'RESOLVED'];

    return (
        <div className={`flex-1 flex flex-col h-full ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
            {/* Header */}
            <div className={`p-4 flex items-center justify-between shadow-sm ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
                <div className="flex items-center">
                    <button onClick={onBack} className="p-2 rounded-full hover:bg-gray-100/10">
                        <ChevronLeft size={24} className={darkMode ? 'text-white' : 'text-gray-600'} />
                    </button>
                    <h1 className={`text-lg font-bold ml-2 ${darkMode ? 'text-white' : 'text-gray-800'}`}>Incident Feed</h1>
                </div>
                <div className="flex items-center space-x-2">
                    <button
                        onClick={() => {
                            setShowReportForm(!showReportForm);
                            if (showReportForm) {
                                setReportError('');
                                setReportFieldErrors({});
                            }
                        }}
                        className="p-2 rounded-full bg-primary text-white hover:bg-primary/80"
                    >
                        <Plus size={18} />
                    </button>
                    <button onClick={() => fetchFeed(true)} disabled={refreshing} className="p-2 rounded-full hover:bg-gray-100/10">
                        <RefreshCw size={18} className={`${refreshing ? 'animate-spin' : ''} ${darkMode ? 'text-white' : 'text-gray-500'}`} />
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="flex space-x-2 p-3 overflow-x-auto">
                {filters.map(f => (
                    <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${filter === f
                                ? 'bg-primary text-white shadow-md'
                                : darkMode ? 'bg-[#4a4a49] text-gray-300' : 'bg-white text-gray-500 border border-gray-200'
                            }`}
                    >
                        {f === 'ALL' ? 'All' : STATUS_LABELS[f]?.label || f}
                    </button>
                ))}
            </div>

            {/* Volunteer Report Form */}
            {showReportForm && (
                <div className={`mx-4 mb-3 rounded-2xl border p-4 space-y-3 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-200'}`}>
                    <h3 className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                        <AlertTriangle size={14} className="inline mr-1 text-amber-500" /> Log New Incident
                    </h3>

                    <div className="grid grid-cols-4 gap-2">
                        {REPORT_TYPES.map(t => (
                            <button
                                key={t.id}
                                onClick={() => setReportType(t.id)}
                                className={`py-2 rounded-lg text-center text-xs font-bold transition-all ${reportType === t.id
                                        ? 'bg-primary text-white'
                                        : darkMode ? 'bg-[#3d3d3c] text-gray-300' : 'bg-gray-50 text-gray-500'
                                    }`}
                            >
                                <span className="block text-base mb-0.5">{t.emoji}</span>
                                {t.label}
                            </button>
                        ))}
                    </div>

                    <input
                        type="text"
                        placeholder="Title (optional)"
                        value={reportTitle}
                        onChange={(e) => {
                            setReportTitle(e.target.value);
                            setReportFieldErrors((prev) => {
                                if (!prev.reportTitle) return prev;
                                const next = { ...prev };
                                delete next.reportTitle;
                                return next;
                            });
                            setReportError('');
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-sm border outline-none ${reportFieldErrors.reportTitle ? 'border-red-300 bg-red-50 text-red-700' : darkMode ? 'bg-[#3d3d3c] border-gray-600 text-white' : 'bg-gray-50 border-gray-200'
                            }`}
                    />
                    {reportFieldErrors.reportTitle && <p className="text-xs text-red-500">{reportFieldErrors.reportTitle}</p>}

                    <textarea
                        placeholder="Description..."
                        rows={2}
                        value={reportDesc}
                        onChange={(e) => {
                            setReportDesc(e.target.value);
                            setReportFieldErrors((prev) => {
                                if (!prev.reportDesc) return prev;
                                const next = { ...prev };
                                delete next.reportDesc;
                                return next;
                            });
                            setReportError('');
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-sm border outline-none resize-none ${reportFieldErrors.reportDesc ? 'border-red-300 bg-red-50 text-red-700' : darkMode ? 'bg-[#3d3d3c] border-gray-600 text-white' : 'bg-gray-50 border-gray-200'
                            }`}
                    />
                    {reportFieldErrors.reportDesc && <p className="text-xs text-red-500">{reportFieldErrors.reportDesc}</p>}

                    <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-1 text-xs text-gray-400">
                            <Locate size={12} />
                            <span>{reportLocation ? `${reportLocation.lat.toFixed(3)}, ${reportLocation.lng.toFixed(3)}` : 'Detecting...'}</span>
                        </div>
                        <div className="flex space-x-2">
                            <button onClick={() => { setShowReportForm(false); setReportError(''); setReportFieldErrors({}); }} className="px-3 py-1.5 rounded-lg text-xs font-bold text-gray-400">
                                Cancel
                            </button>
                            <button
                                onClick={submitReport}
                                disabled={reportSubmitting}
                                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-primary text-white active:scale-95"
                            >
                                {reportSubmitting ? 'Submitting...' : 'Submit'}
                            </button>
                        </div>
                    </div>
                    {reportError && (
                        <div className={`rounded-xl p-3 text-sm ${darkMode ? 'bg-red-900/20 text-red-300 border border-red-800' : 'bg-red-50 text-red-600 border border-red-100'}`}>
                            {reportError}
                        </div>
                    )}
                </div>
            )}

            {/* Feed */}
            <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
                {feedError && (
                    <div className={`rounded-2xl px-4 py-3 text-sm border flex items-center justify-between gap-3 ${darkMode ? 'bg-red-900/20 border-red-800 text-red-300' : 'bg-red-50 border-red-100 text-red-600'}`}>
                        <span>{feedError}</span>
                        <button onClick={() => fetchFeed(true)} className="font-bold underline underline-offset-2 whitespace-nowrap">
                            Retry
                        </button>
                    </div>
                )}
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20">
                        <Loader2 size={32} className="text-primary animate-spin mb-3" />
                        <p className="text-gray-400 text-sm">Loading incident feed...</p>
                    </div>
                ) : incidents.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                        <ShieldCheck size={40} className="text-green-400 mb-3" />
                        <p className={`font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>All clear!</p>
                        <p className="text-gray-400 text-sm mt-1">No incidents matching this filter</p>
                    </div>
                ) : (
                    incidents.map(inc => {
                        const statusCfg = STATUS_LABELS[inc.status] || STATUS_LABELS.PENDING;
                        const expanded = expandedId === inc.id;
                        const isUpdating = updatingId === inc.id;
                        const isPending = inc.status === 'PENDING';
                        const isActive = ['PENDING', 'VERIFIED', 'ASSIGNED', 'EN_ROUTE', 'ASSISTING'].includes(inc.status);

                        return (
                            <button
                                key={inc.id}
                                onClick={() => setExpandedId(expanded ? null : inc.id)}
                                className={`w-full text-left rounded-2xl border p-4 transition-all ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-200'
                                    } ${isPending ? (darkMode ? 'border-amber-600/40' : 'border-amber-300') : ''}`}
                            >
                                {/* Header row */}
                                <div className="flex items-start justify-between">
                                    <div className="flex items-start space-x-3 flex-1">
                                        <div className="flex flex-col items-center">
                                            <span className="text-lg">{TYPE_EMOJI[inc.type] || '📋'}</span>
                                            <div className={`w-2 h-2 rounded-full mt-1 ${PRIORITY_COLORS[inc.priority] || 'bg-gray-400'}`} title={inc.priority} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={`font-bold text-sm truncate ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                                                {inc.title || inc.type}
                                            </p>
                                            <div className="flex items-center space-x-2 mt-0.5">
                                                <span className={`text-xs font-bold ${statusCfg.color}`}>{statusCfg.label}</span>
                                                {inc.pilgrim_name && inc.pilgrim_name !== 'Volunteer Report' && (
                                                    <span className="text-xs text-gray-400">by {inc.pilgrim_name}</span>
                                                )}
                                                {inc.pilgrim_name === 'Volunteer Report' && (
                                                    <span className="text-xs text-blue-400 font-medium">Volunteer</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="text-xs text-gray-400 whitespace-nowrap">{formatTime(inc.created_at)}</span>
                                </div>

                                {/* Expanded details */}
                                {expanded && (
                                    <div className={`mt-3 pt-3 border-t space-y-3 ${darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                                        {inc.description && (
                                            <p className={`text-xs ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{inc.description}</p>
                                        )}
                                        <div className="flex items-center space-x-4 text-xs text-gray-400">
                                            <span className="flex items-center space-x-1">
                                                <MapPin size={12} />
                                                <span>{inc.zone_name || `${inc.latitude?.toFixed(3)}, ${inc.longitude?.toFixed(3)}`}</span>
                                            </span>
                                            <span>Priority: <strong className={
                                                inc.priority === 'CRITICAL' ? 'text-red-500' :
                                                    inc.priority === 'HIGH' ? 'text-orange-500' : 'text-gray-500'
                                            }>{inc.priority}</strong></span>
                                        </div>

                                        {/* Action buttons */}
                                        {isActive && (
                                            <div className="flex space-x-2 pt-1">
                                                {isPending && (
                                                    <>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleVerify(inc.id); }}
                                                            disabled={isUpdating}
                                                            className="flex-1 flex items-center justify-center space-x-1 py-2 rounded-xl bg-blue-500 text-white text-xs font-bold active:scale-95 transition-all"
                                                        >
                                                            {isUpdating ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                                                            <span>Verify</span>
                                                        </button>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleFalseAlarm(inc.id); }}
                                                            disabled={isUpdating}
                                                            className="flex-1 flex items-center justify-center space-x-1 py-2 rounded-xl bg-gray-200 text-gray-600 text-xs font-bold active:scale-95 transition-all"
                                                        >
                                                            <XCircle size={14} />
                                                            <span>False Alarm</span>
                                                        </button>
                                                    </>
                                                )}
                                                {['VERIFIED', 'ASSIGNED', 'EN_ROUTE', 'ASSISTING'].includes(inc.status) && (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleResolve(inc.id); }}
                                                        disabled={isUpdating}
                                                        className="flex-1 flex items-center justify-center space-x-1 py-2 rounded-xl bg-green-500 text-white text-xs font-bold active:scale-95 transition-all"
                                                    >
                                                        {isUpdating ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                                                        <span>Mark Resolved</span>
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </button>
                        );
                    })
                )}
            </div>
        </div>
    );
};
