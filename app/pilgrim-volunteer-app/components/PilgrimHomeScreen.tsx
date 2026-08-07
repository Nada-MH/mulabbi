import React, { Suspense, useEffect, useState } from 'react';
import { AlertCircle, Calendar, CheckCircle, ChevronRight, Home, Loader2, MapPin, MessageCircle, Mic, Siren, User, Heart, ShieldCheck, Users } from 'lucide-react';
import { BottomNavigation } from './BottomNavigation';
import { UserRole, Alert } from '../types';
import * as api from '../services/apiService';

const ProfileScreen = React.lazy(() => import('./ProfileScreen').then((m) => ({ default: m.ProfileScreen })));
const SmartVisitPlannerScreen = React.lazy(() => import('./SmartVisitPlannerScreen').then((m) => ({ default: m.SmartVisitPlannerScreen })));
const PilgrimMapScreen = React.lazy(() => import('./PilgrimMapScreen').then((m) => ({ default: m.PilgrimMapScreen })));
const PilgrimSupportChat = React.lazy(() => import('./PilgrimSupportChat').then((m) => ({ default: m.PilgrimSupportChat })));
const ReportIssueScreen = React.lazy(() => import('./ReportIssueScreen').then((m) => ({ default: m.ReportIssueScreen })));
const MyIncidentsScreen = React.lazy(() => import('./MyIncidentsScreen').then((m) => ({ default: m.MyIncidentsScreen })));
const PilgrimChatScreen = React.lazy(() => import('./PilgrimChatScreen').then((m) => ({ default: m.PilgrimChatScreen })));
const HealthMonitorScreen = React.lazy(() => import('./HealthMonitorScreen').then((m) => ({ default: m.HealthMonitorScreen })));

interface PilgrimHomeScreenProps {
  onLogout: () => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  userData?: any;
  onUserDataUpdated?: (user: any) => void;
}

const LazyScreenLoader: React.FC = () => (
  <div className="flex items-center justify-center h-full p-8">
    <div className="text-center">
      <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
      <p className="text-sm text-gray-500 font-medium">Loading screen...</p>
    </div>
  </div>
);

const CROWD_PRIORITY: Record<string, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

const CROWD_HOME_ORDER = [
  'mataf_ground',
  'safa_hill',
  'marwa_hill',
  'masaa_ground',
  'king_fahd_gate',
  'king_abdulaziz_gate',
  'mataf_first',
  'masaa_first',
];

const getCrowdTone = (risk: string, darkMode: boolean) => {
  if (risk === 'CRITICAL' || risk === 'EXTREME') return darkMode ? 'bg-red-900/30 border-red-700 text-red-300' : 'bg-red-50 border-red-100 text-red-700';
  if (risk === 'HIGH') return darkMode ? 'bg-amber-900/30 border-amber-700 text-amber-300' : 'bg-amber-50 border-amber-100 text-amber-700';
  if (risk === 'MEDIUM') return darkMode ? 'bg-blue-900/30 border-blue-700 text-blue-300' : 'bg-blue-50 border-blue-100 text-blue-700';
  return darkMode ? 'bg-green-900/30 border-green-700 text-green-300' : 'bg-green-50 border-green-100 text-green-700';
};

const getCrowdLabel = (risk: string) => {
  if (risk === 'CRITICAL') return 'Very Busy';
  if (risk === 'HIGH') return 'Busy';
  if (risk === 'MEDIUM') return 'Moderate';
  return 'Comfortable';
};

const getCrowdAreaName = (zoneId: string, zoneName?: string) => {
  if (zoneId === 'mataf_ground') return 'Kaaba / Mataf';
  if (zoneId === 'mataf_first') return 'Mataf First Floor';
  if (zoneId === 'mataf_roof') return 'Mataf Roof';
  if (zoneId === 'safa_hill') return 'Safa';
  if (zoneId === 'marwa_hill') return 'Marwa';
  if (zoneId === 'masaa_ground') return "Sa'i Path";
  if (zoneId === 'masaa_first') return "Sa'i First Floor";
  if (zoneId === 'masaa_second') return "Sa'i Second Floor";
  if (zoneId === 'masaa_roof') return "Sa'i Roof";
  if (zoneId === 'king_fahd_gate') return 'King Fahd Gate';
  if (zoneId === 'king_abdulaziz_gate') return 'King Abdulaziz Gate';
  return zoneName || zoneId;
};

const getCrowdAreaHint = (zoneId: string, gates: string[] = []) => {
  if (zoneId === 'mataf_ground') return 'Ground-level Tawaf area';
  if (zoneId === 'safa_hill') return 'Start of Sa\'i';
  if (zoneId === 'marwa_hill') return 'End of Sa\'i';
  if (zoneId === 'masaa_ground') return 'Main Safa-Marwa walkway';
  if (zoneId === 'king_fahd_gate' || zoneId === 'king_abdulaziz_gate') return `Access via ${gates.slice(0, 2).join(' • ')}`;
  return gates.length > 0 ? `Access via ${gates.slice(0, 2).join(' • ')}` : 'Live crowd reading';
};

const getTrendLabel = (trend?: string) => {
  if (trend === 'increasing') return 'Rising';
  if (trend === 'decreasing') return 'Easing';
  return 'Stable';
};

export const PilgrimHomeScreen: React.FC<PilgrimHomeScreenProps> = ({ onLogout, darkMode = false, userData, onUserDataUpdated }) => {
  const [activeTab, setActiveTab] = useState('home');
  const [showChat, setShowChat] = useState(false);
  const [showVolunteerChat, setShowVolunteerChat] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showMyIncidents, setShowMyIncidents] = useState(false);
  const [showHealthMonitor, setShowHealthMonitor] = useState(false);
  const [showSOSOverlay, setShowSOSOverlay] = useState(false);
  const [sosLoading, setSosLoading] = useState(false);
  const [sosResult, setSosResult] = useState<any>(null);
  const [healthEmergency, setHealthEmergency] = useState<any>(null);
  const [tourSteps, setTourSteps] = useState<any[]>([]);
  const [ritualSummary, setRitualSummary] = useState<any>({ total: 0, completed: 0, pending: 0, completionRate: 0, currentStepTitle: null, currentStepLocation: null, currentStepTime: null });
  const [ritualAchievements, setRitualAchievements] = useState<any[]>([]);
  const [ritualLoading, setRitualLoading] = useState(false);
  const [crowdOverview, setCrowdOverview] = useState<any>(null);
  const [crowdLoading, setCrowdLoading] = useState(true);
  const [selectedCrowdAreaId, setSelectedCrowdAreaId] = useState('');

  const pilgrimDisplayName = userData?.full_name || 'Pilgrim';
  const pilgrimDisplayId = userData?.national_id || (userData?.id ? userData.id.substring(0, 8) : 'Account');

  useEffect(() => {
    const loadRitualProgress = async () => {
      try {
        const data = await api.getRitualProgress();
        if (data?.steps) {
          setTourSteps(data.steps.map((step: any) => ({
            id: step.id,
            title: step.title,
            location: step.location,
            time: step.scheduled_time || 'Upcoming',
            status: step.status,
          })));
        }
        if (data?.summary) setRitualSummary(data.summary);
        if (data?.achievements) setRitualAchievements(data.achievements);
      } catch (error) {
        console.error('Failed to load ritual progress:', error);
      }
    };

    loadRitualProgress();
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadCrowdOverview = async () => {
      try {
        if (!cancelled && !crowdOverview) {
          setCrowdLoading(true);
        }

        const response = await api.getCrowdStatus();
        const statuses = Array.isArray(response?.data) ? response.data : [];
        const zones = Array.isArray(response?.zones) ? response.zones : [];
        const statusById = new Map(statuses.map((entry: any) => [entry.zoneId, entry]));
        const sortedByDensity = [...statuses].sort((a: any, b: any) => (b?.density || 0) - (a?.density || 0));
        const busiest = sortedByDensity[0] || null;
        const overallRisk = statuses.reduce((highest: string, entry: any) => {
          const nextRisk = entry?.riskLevel || 'LOW';
          return CROWD_PRIORITY[nextRisk] > CROWD_PRIORITY[highest] ? nextRisk : highest;
        }, 'LOW');
        const preferredAreas = CROWD_HOME_ORDER
          .map((zoneId) => {
            const zone = zones.find((item: any) => item.id === zoneId);
            const status = statusById.get(zoneId);
            if (!zone || !status) return null;

            return {
              id: zoneId,
              name: getCrowdAreaName(zoneId, zone.name || zone.nameEn),
              hint: getCrowdAreaHint(zoneId, zone.gates || []),
              density: status.density || 0,
              riskLevel: status.riskLevel || 'LOW',
              trend: status.trend || 'stable',
            };
          })
          .filter(Boolean);

        const remainingAreas = statuses
          .filter((entry: any) => !CROWD_HOME_ORDER.includes(entry.zoneId))
          .map((entry: any) => {
            const zone = zones.find((item: any) => item.id === entry.zoneId);
            return {
              id: entry.zoneId,
              name: getCrowdAreaName(entry.zoneId, zone?.name || zone?.nameEn),
              hint: getCrowdAreaHint(entry.zoneId, zone?.gates || []),
              density: entry.density || 0,
              riskLevel: entry.riskLevel || 'LOW',
              trend: entry.trend || 'stable',
            };
          });

        if (!cancelled) {
          const nextAreas = [...preferredAreas, ...remainingAreas].slice(0, 8);
          setCrowdOverview({
            overallRisk,
            areas: nextAreas,
            recommendation: busiest?.recommendation || (overallRisk === 'HIGH' || overallRisk === 'CRITICAL'
              ? 'Use the map for a lower-density route right now.'
              : 'Movement looks manageable right now.'),
            weatherRisk: response?.weather?.risk || 'LOW',
            updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          });
          setSelectedCrowdAreaId((current: string) => nextAreas.some((area: any) => area.id === current) ? current : (nextAreas[0]?.id || ''));
        }
      } catch (error) {
        console.error('Failed to load crowd overview:', error);
        if (!cancelled) {
          setCrowdOverview(null);
        }
      } finally {
        if (!cancelled) {
          setCrowdLoading(false);
        }
      }
    };

    loadCrowdOverview();
    const interval = setInterval(loadCrowdOverview, 30000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!api.isAuthenticated()) return;

    const socket = api.getSocket();
    const handleHealthSOS = (payload: any) => {
      setHealthEmergency(payload);
    };

    socket.on('health:sos', handleHealthSOS);
    return () => {
      socket.off('health:sos', handleHealthSOS);
    };
  }, []);

  const handleSavePlan = async (newPlanItems: any[]) => {
    setRitualLoading(true);
    try {
      const response = await api.saveRitualPlan(newPlanItems);
      if (response?.steps) {
        setTourSteps(response.steps.map((step: any) => ({
          id: step.id,
          title: step.title,
          location: step.location,
          time: step.scheduled_time || 'Upcoming',
          status: step.status,
        })));
      }
      if (response?.summary) setRitualSummary(response.summary);
      if (response?.achievements) setRitualAchievements(response.achievements);
      setActiveTab('home');
    } catch (error) {
      console.error('Failed to save ritual plan:', error);
    } finally {
      setRitualLoading(false);
    }
  };

  const handleUpdateRitualStep = async (stepId: string) => {
    setRitualLoading(true);
    try {
      const response = await api.updateRitualStep(stepId, 'completed');
      if (response?.steps) {
        setTourSteps(response.steps.map((step: any) => ({
          id: step.id,
          title: step.title,
          location: step.location,
          time: step.scheduled_time || 'Upcoming',
          status: step.status,
        })));
      }
      if (response?.summary) setRitualSummary(response.summary);
      if (response?.achievements) setRitualAchievements(response.achievements);
    } catch (error) {
      console.error('Failed to update ritual step:', error);
    } finally {
      setRitualLoading(false);
    }
  };

  const currentTourStep = tourSteps.find((step) => step.status === 'current') || null;
  const nextPendingTourStep = tourSteps.find((step) => step.status === 'pending') || null;
  const activeTourStep = currentTourStep || nextPendingTourStep;
  const hasPlan = tourSteps.length > 0;
  const isPlanComplete = hasPlan && tourSteps.every((step) => step.status === 'completed');

  const handleSOS = async () => {
    setSosLoading(true);
    try {
      const result = await api.createIncident({
        type: 'SOS',
        title: 'Emergency SOS',
        description: 'Pilgrim requires immediate assistance',
        latitude: 21.4225,
        longitude: 39.8262,
      });
      setSosResult(result);
    } catch (err: any) {
      setSosResult({ error: err.message || 'Failed to send SOS' });
    } finally {
      setSosLoading(false);
    }
  };

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'map', label: 'Map', icon: MapPin },
    { id: 'plan', label: 'Plan', icon: Calendar },
    { id: 'profile', label: 'Profile', icon: User },
  ];
  const selectedCrowdArea = crowdOverview?.areas?.find((area: any) => area.id === selectedCrowdAreaId) || crowdOverview?.areas?.[0] || null;
  const alerts: Alert[] = [];

  if (healthEmergency) {
    alerts.push({
      id: 'health-live',
      type: 'HEALTH',
      severity: 'HIGH',
      title: 'Health support has been triggered',
      message: `Risk level ${healthEmergency.riskLabel || healthEmergency.riskLevel || 'HIGH'} was detected from your latest reading.`,
      advice: 'Stay seated in shade and keep support chat open until help arrives.',
      timestamp: 'Live',
      read: false,
    });
  }

  if (selectedCrowdArea) {
    const crowdSeverity = selectedCrowdArea.riskLevel === 'CRITICAL' ? 'HIGH' : (selectedCrowdArea.riskLevel === 'HIGH' ? 'HIGH' : 'MEDIUM');
    alerts.push({
      id: `crowd-${selectedCrowdArea.id}`,
      type: 'CROWD',
      severity: crowdSeverity,
      title: `${selectedCrowdArea.name} crowd update`,
      message: `${selectedCrowdArea.name} is ${getCrowdLabel(selectedCrowdArea.riskLevel).toLowerCase()} right now. ${selectedCrowdArea.hint}`,
      advice: crowdOverview?.recommendation || 'Open Map to compare nearby areas and safer routes.',
      timestamp: crowdOverview?.updatedAt || 'Live',
      read: false,
    });
  }

  if (activeTourStep && !isPlanComplete) {
    alerts.push({
      id: `ritual-${activeTourStep.id}`,
      type: 'RITUAL',
      severity: 'LOW',
      title: `Next step: ${activeTourStep.title}`,
      message: `${activeTourStep.location}${activeTourStep.time ? ` • ${activeTourStep.time}` : ''}`,
      advice: 'Use Plan if you want the route adjusted before you continue.',
      timestamp: 'Today',
      read: false,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: 'status-steady',
      type: 'STATUS',
      severity: 'LOW',
      title: 'Everything looks steady',
      message: 'Your route, ritual progress, and safety feeds are connected.',
      advice: 'Open Map, Plan, or Health Check whenever you need help.',
      timestamp: 'Live',
      read: false,
    });
  }

  const renderContent = () => {
    if (activeTab === 'profile') return <Suspense fallback={<LazyScreenLoader />}><ProfileScreen user={{ ...(userData || {}), role: UserRole.PILGRIM }} onOpenChat={() => setShowChat(true)} onLogout={onLogout} onProfileUpdated={onUserDataUpdated} /></Suspense>;
    if (activeTab === 'plan') return <Suspense fallback={<LazyScreenLoader />}><SmartVisitPlannerScreen onBack={() => setActiveTab('home')} onSavePlan={handleSavePlan} darkMode={darkMode} /></Suspense>;
    if (activeTab === 'map') return <Suspense fallback={<LazyScreenLoader />}><PilgrimMapScreen darkMode={darkMode} /></Suspense>;

    if (showChat) return <Suspense fallback={<LazyScreenLoader />}><PilgrimSupportChat onBack={() => setShowChat(false)} darkMode={darkMode} /></Suspense>;
    if (showVolunteerChat) return <Suspense fallback={<LazyScreenLoader />}><PilgrimChatScreen onBack={() => setShowVolunteerChat(false)} darkMode={darkMode} /></Suspense>;
    if (showReport) return <Suspense fallback={<LazyScreenLoader />}><ReportIssueScreen onBack={() => setShowReport(false)} darkMode={darkMode} /></Suspense>;
    if (showMyIncidents) return <Suspense fallback={<LazyScreenLoader />}><MyIncidentsScreen onBack={() => setShowMyIncidents(false)} darkMode={darkMode} /></Suspense>;
    if (showHealthMonitor) return <Suspense fallback={<LazyScreenLoader />}><HealthMonitorScreen onBack={() => setShowHealthMonitor(false)} darkMode={darkMode} onOpenSupportChat={() => { setShowHealthMonitor(false); setShowVolunteerChat(true); }} /></Suspense>;

    return (
      <div className={`flex flex-col h-full overflow-y-auto pb-32 px-5 pt-6 space-y-6 ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-white text-gray-800'}`}>
        <div className={`rounded-3xl p-5 border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
          <div className="flex items-start justify-between">
            <div>
              <h1 className={`text-2xl font-black ${darkMode ? 'text-white' : 'text-gray-900'}`}>Hello, {pilgrimDisplayName.split(' ')[0]}</h1>
              <p className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Pilgrim ID: {pilgrimDisplayId}</p>
            </div>
            <button
              onClick={() => setShowSOSOverlay(true)}
              className="bg-red-500 text-white px-3 py-2 rounded-full shadow-lg flex items-center space-x-1"
            >
              <Siren size={16} />
              <span className="font-bold text-[11px]">SOS</span>
            </button>
          </div>
        </div>

        <div>
          <h2 className={`text-sm font-bold mb-3 uppercase tracking-wider ${darkMode ? 'text-gray-300' : 'text-gray-500'}`}>Quick Actions</h2>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setActiveTab('map')} className={`rounded-2xl p-4 border text-left ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
              <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center mb-3"><MapPin size={20} className="text-blue-500" /></div>
              <p className="font-bold text-sm">Map & Facilities</p>
              <p className="text-[10px] text-gray-500 mt-1">Nearest health and route tools</p>
            </button>

            <button onClick={() => setShowHealthMonitor(true)} className={`rounded-2xl p-4 border text-left ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
              <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center mb-3"><Heart size={20} className="text-rose-500" /></div>
              <p className="font-bold text-sm">Health Check</p>
              <p className="text-[10px] text-gray-500 mt-1">Wellbeing check and device status</p>
            </button>

            <button onClick={() => setActiveTab('plan')} className={`rounded-2xl p-4 border text-left ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
              <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center mb-3"><Calendar size={20} className="text-green-500" /></div>
              <p className="font-bold text-sm">Smart Planner</p>
              <p className="text-[10px] text-gray-500 mt-1">Day-by-day itinerary and replanning</p>
            </button>

            <button onClick={() => setShowReport(true)} className={`rounded-2xl p-4 border text-left ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center mb-3"><AlertCircle size={20} className="text-red-500" /></div>
              <p className="font-bold text-sm">Report Incident</p>
              <p className="text-[10px] text-gray-500 mt-1">Medical or safety issue</p>
            </button>

            <button onClick={() => setShowVolunteerChat(true)} className={`rounded-2xl p-4 border text-left ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
              <div className="w-10 h-10 rounded-full bg-cyan-50 flex items-center justify-center mb-3"><MessageCircle size={20} className="text-cyan-500" /></div>
              <p className="font-bold text-sm">Chat with Helper</p>
              <p className="text-[10px] text-gray-500 mt-1">Live support and messaging</p>
            </button>
          </div>
        </div>

        <div className={`rounded-3xl p-5 border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2 mb-2">
                <Users size={18} className="text-primary" />
                <h2 className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>Crowd by Area</h2>
              </div>
              <p className={`text-[11px] ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                {crowdOverview ? `Updated ${crowdOverview.updatedAt}` : 'Checking current movement around the Haram...'}
              </p>
            </div>
            <button
              onClick={() => setActiveTab('map')}
              className={`px-4 py-2 rounded-2xl text-xs font-bold ${darkMode ? 'bg-[#3d3d3c] text-gray-200 border border-gray-700' : 'bg-gray-50 text-gray-700 border border-gray-100'}`}
            >
              Open Map
            </button>
          </div>

          {crowdLoading && !crowdOverview ? (
            <div className="mt-5 flex items-center space-x-2 text-sm text-gray-500">
              <Loader2 size={16} className="animate-spin" />
              <span>Loading live crowd conditions...</span>
            </div>
          ) : crowdOverview ? (
            <>
              <div className="mt-4">
                <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-2">
                  Choose Area
                </label>
                <select
                  value={selectedCrowdArea?.id || ''}
                  onChange={(e) => {
                    const nextArea = crowdOverview?.areas?.find((area: any) => area.id === e.target.value);
                    if (!nextArea) return;
                    setSelectedCrowdAreaId(nextArea.id);
                  }}
                  disabled={!crowdOverview?.areas?.length}
                  className={`w-full rounded-2xl border px-4 py-3 text-sm font-bold outline-none ${darkMode ? 'bg-[#3d3d3c] border-gray-700 text-white' : 'bg-gray-50 border-gray-100 text-gray-800'}`}
                >
                  {crowdOverview.areas?.map((area: any) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCrowdArea && (
                <div className={`mt-4 rounded-2xl border p-4 ${darkMode ? 'bg-[#3d3d3c] border-gray-700' : 'bg-gray-50 border-gray-100'}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className={`font-bold text-base ${darkMode ? 'text-white' : 'text-gray-800'}`}>{selectedCrowdArea.name}</div>
                      <div className="text-[11px] text-gray-500 mt-1">{selectedCrowdArea.hint}</div>
                    </div>
                    <div className={`inline-flex px-3 py-2 rounded-xl border text-[11px] font-bold ${getCrowdTone(selectedCrowdArea.riskLevel, darkMode)}`}>
                      {getCrowdLabel(selectedCrowdArea.riskLevel)}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <div className={`rounded-2xl p-3 ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Density</div>
                      <div className="text-lg font-black mt-1">{Math.round(selectedCrowdArea.density)}%</div>
                    </div>
                    <div className={`rounded-2xl p-3 ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
                      <div className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Trend</div>
                      <div className="text-lg font-black mt-1">{getTrendLabel(selectedCrowdArea.trend)}</div>
                    </div>
                  </div>
                </div>
              )}

              <div className={`mt-4 rounded-2xl p-4 border ${darkMode ? 'bg-[#3d3d3c] border-gray-700' : 'bg-gray-50 border-gray-100'}`}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Overall Guidance</div>
                    <div className={`text-sm font-medium mt-1 ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>{crowdOverview.recommendation}</div>
                  </div>
                  <div className={`px-3 py-2 rounded-xl text-[11px] font-bold ${getCrowdTone(crowdOverview.weatherRisk, darkMode)}`}>
                    Weather {crowdOverview.weatherRisk}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className={`mt-4 rounded-2xl p-4 text-sm ${darkMode ? 'bg-[#3d3d3c] text-gray-400 border border-gray-700' : 'bg-gray-50 text-gray-500 border border-gray-100'}`}>
              Live crowd status is temporarily unavailable. Open the map to continue with route guidance.
            </div>
          )}
        </div>

        <div className={`rounded-3xl p-5 border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>Journey Progress</h2>
              <p className="text-[11px] text-gray-500">
                {isPlanComplete
                  ? 'All planned ritual steps are complete. You can generate a new plan if needed.'
                  : ritualSummary.currentStepTitle
                    ? `${ritualSummary.currentStepTitle}${ritualSummary.currentStepLocation ? ` at ${ritualSummary.currentStepLocation}` : ''}${ritualSummary.currentStepTime ? ` around ${ritualSummary.currentStepTime}` : ''}`
                    : activeTourStep
                      ? `${activeTourStep.title}${activeTourStep.location ? ` at ${activeTourStep.location}` : ''}${activeTourStep.time ? ` around ${activeTourStep.time}` : ''}`
                      : 'Create a plan to begin your guided steps.'}
              </p>
            </div>
            {isPlanComplete || !activeTourStep ? (
              <button
                onClick={() => setActiveTab('plan')}
                className={`px-4 py-2 rounded-2xl text-xs font-bold ${darkMode ? 'bg-primary/20 text-primary border border-primary/30' : 'bg-primary text-white shadow-md shadow-primary/20'}`}
              >
                {isPlanComplete ? 'Make New Plan' : 'Create Plan'}
              </button>
            ) : (
              <button
                onClick={() => activeTourStep?.id && handleUpdateRitualStep(activeTourStep.id)}
                disabled={!activeTourStep?.id || ritualLoading}
                className={`px-4 py-2 rounded-2xl text-xs font-bold ${!activeTourStep?.id || ritualLoading ? 'bg-gray-200 text-gray-400' : 'bg-green-500 text-white shadow-md shadow-green-200'}`}
              >
                {ritualLoading ? 'Saving...' : 'Complete Step'}
              </button>
            )}
          </div>
          <div className={`w-full h-2 rounded-full overflow-hidden ${darkMode ? 'bg-gray-700' : 'bg-gray-100'}`}>
            <div className="h-full bg-gradient-to-r from-primary to-[#d4aa60]" style={{ width: `${Math.max(8, ritualSummary.completionRate || 0)}%` }} />
          </div>
          <div className="mt-2 text-[11px] text-gray-500">
            {ritualSummary.completed || 0} completed, {ritualSummary.pending || 0} remaining
          </div>
          <div className="mt-4 flex space-x-3 overflow-x-auto no-scrollbar">
            {(tourSteps.length > 0 ? tourSteps : [{ id: 'empty', title: 'No ritual steps yet', location: 'Generate a plan to begin', status: 'pending' }]).map((step: any) => (
              <div key={step.id} className={`min-w-[170px] p-4 rounded-2xl border ${darkMode ? 'bg-[#3d3d3c] border-gray-700' : 'bg-gray-50 border-gray-100'}`}>
                <div className="flex justify-between items-start mb-2">
                  <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${step.status === 'completed' ? 'bg-green-100 text-green-700' : step.status === 'current' ? 'bg-primary/10 text-primary' : 'bg-gray-100 text-gray-600'}`}>
                    {step.status === 'completed' ? 'Done' : step.status === 'current' ? 'Current' : 'Upcoming'}
                  </span>
                  {step.status === 'completed' && <CheckCircle size={16} className="text-green-500" />}
                </div>
                <div className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-gray-800'}`}>{step.title}</div>
                <div className="text-[11px] text-gray-500 mt-1">{step.location}</div>
              </div>
            ))}
          </div>
          {ritualAchievements.length > 0 && (
            <div className="mt-4 flex items-center space-x-2 text-amber-600 text-xs font-bold">
              <ShieldCheck size={14} />
              <span>{ritualAchievements.length} achievement(s) unlocked</span>
            </div>
          )}
        </div>

        <div>
          <h2 className={`text-sm font-bold mb-3 uppercase tracking-wider ${darkMode ? 'text-gray-300' : 'text-gray-500'}`}>Alerts & Help</h2>
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div key={alert.id} className={`rounded-2xl p-4 border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-sm">{alert.title}</div>
                    <div className="text-[11px] text-gray-500 mt-1">{alert.message}</div>
                  </div>
                  <span className="text-[10px] text-gray-400">{alert.timestamp}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={() => setShowChat(true)}
          className={`w-full p-5 rounded-3xl border flex items-center justify-between ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}
        >
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-2xl flex items-center justify-center text-white shadow-md">
              <Mic size={24} />
            </div>
            <div className="text-left">
              <h3 className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-gray-800'}`}>AI Voice & Chat Guide</h3>
              <p className="text-[11px] text-gray-500 mt-0.5">Ask about rituals, locations, and safety</p>
            </div>
          </div>
          <ChevronRight size={16} className="text-gray-400" />
        </button>
      </div>
    );
  };

  return (
    <div className={`flex flex-col h-full relative ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
      {renderContent()}

      {showSOSOverlay && (
        <div className="absolute inset-0 z-[100] bg-red-600 flex flex-col items-center justify-center p-8 text-white">
          <div className="w-28 h-28 bg-white rounded-full flex items-center justify-center shadow-2xl mb-8">
            <Siren size={44} className="text-red-600" />
          </div>
          <h2 className="text-3xl font-bold mb-2">Emergency SOS</h2>
          <p className="text-white/80 text-center mb-8 max-w-xs">Send your current emergency request to responders immediately.</p>
          <button
            onClick={handleSOS}
            disabled={sosLoading}
            className="bg-white text-red-600 px-8 py-4 rounded-2xl font-bold shadow-xl"
          >
            {sosLoading ? 'Sending...' : 'Send SOS Now'}
          </button>
          {sosResult && (
            <div className="mt-6 text-center text-sm">
              {sosResult.error ? sosResult.error : 'Emergency request sent successfully.'}
            </div>
          )}
          <button onClick={() => { setShowSOSOverlay(false); setSosResult(null); }} className="mt-6 text-sm font-bold opacity-80">Close</button>
        </div>
      )}

      {healthEmergency && (
        <div className="absolute inset-0 z-[110] bg-red-700/95 flex flex-col items-center justify-center p-8 text-white">
          <div className="w-28 h-28 bg-white rounded-full flex items-center justify-center shadow-2xl mb-8">
            <Heart size={44} className="text-red-700" />
          </div>
          <h2 className="text-3xl font-bold mb-2 text-center">Health Emergency Detected</h2>
          <p className="text-white/85 text-center mb-3 max-w-sm">
            Risk level {healthEmergency.riskLabel || healthEmergency.riskLevel} was detected automatically from your health reading.
          </p>
          <p className="text-white/75 text-center mb-8 max-w-sm">
            {healthEmergency.advice}
          </p>
          {healthEmergency.volunteer && (
            <div className="bg-white/10 rounded-2xl p-4 text-center mb-6 w-full max-w-sm">
              <div className="font-bold">{healthEmergency.volunteer.name}</div>
              <div className="text-sm text-white/80 mt-1">ETA {healthEmergency.volunteer.eta || 'soon'}</div>
            </div>
          )}
          <div className="flex flex-col gap-3 w-full max-w-sm">
            <button
              onClick={() => {
                setHealthEmergency(null);
                setShowVolunteerChat(true);
              }}
              className="bg-white text-red-700 px-8 py-4 rounded-2xl font-bold shadow-xl"
            >
              Open Support Chat
            </button>
            <button
              onClick={() => {
                setHealthEmergency(null);
                setShowHealthMonitor(true);
              }}
              className="bg-white/10 text-white px-8 py-4 rounded-2xl font-bold border border-white/20"
            >
              Open Health Check
            </button>
          </div>
          <button onClick={() => setHealthEmergency(null)} className="mt-6 text-sm font-bold opacity-80">Dismiss</button>
        </div>
      )}

      {!showChat && !showSOSOverlay && !healthEmergency && (
        <button
          onClick={() => setShowChat(true)}
          className="absolute bottom-20 right-5 z-40 w-14 h-14 bg-gradient-to-br from-cyan-500 to-blue-600 text-white rounded-full shadow-2xl active:scale-90 transition-all flex items-center justify-center"
          title="Open AI Assistant"
        >
          <span className="font-extrabold text-sm">AI</span>
        </button>
      )}

      {!showChat && (
        <BottomNavigation items={navItems} activeTab={activeTab} onTabChange={setActiveTab} />
      )}
    </div>
  );
};
