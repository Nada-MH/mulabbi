import React, { useState, useEffect } from 'react';
import { Home, ClipboardList, User, MessageSquare, BookOpen, Clock, MapPin, CheckCircle, Settings, AlertTriangle, ArrowRight, Play, Square, Star, X, Coffee, Navigation, AlertOctagon, XCircle, FileText, MessageCircle, Siren, Zap, BarChart2, Activity, Thermometer, Lock, Heart, Wind } from 'lucide-react';
import { BottomNavigation } from './BottomNavigation';
import { MapComponent } from './MapComponent';
import { ProfileScreen } from './ProfileScreen';
import { SettingsScreen } from './SettingsScreen';
import { ReportIssueScreen } from './ReportIssueScreen';
import { TeamChatScreen } from './TeamChatScreen';
import { KnowledgeBaseScreen } from './KnowledgeBaseScreen';
import { PilgrimChatScreen } from './PilgrimChatScreen';
import { UserRole, ShiftType, Task } from '../types';
import * as api from '../services/apiService';
import { validateOptionalText, validateRequiredText } from '../utils/validation';

interface VolunteerHomeScreenProps {
  onLogout: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  userData?: any;
  onUserDataUpdated?: (user: any) => void;
}

// Task type extended with map coords and dispatch intelligence (v3)
type ExtendedTask = Task & {
  description: string;
  mapCoords: { lat: number; lng: number };
  lat: number;
  lng: number;
  incidentId?: string;
  distance?: number;
  dispatchScore?: number;
  roleMatch?: boolean;
  pilgrimHealthRisk?: string | null;
  pilgrimName?: string;
};

type UiNotice = {
  type: 'success' | 'error' | 'info';
  text: string;
};

type ConfirmDialogKind = 'start_shift_outside_hours' | 'false_alarm' | 'abort_task';

const buildVolunteerProfile = (user: any) => ({
  id: user?.id || '',
  full_name: user?.full_name || 'Volunteer',
  phone: user?.phone || '',
  city: user?.city || '',
  email: user?.email || '',
  role: UserRole.VOLUNTEER,
  volunteer_type: user?.volunteer_type || 'General',
  preferred_shift: user?.preferred_shift === 'NIGHT' ? ShiftType.NIGHT : ShiftType.DAY,
});

const RESOLUTION_STATUS_VALUES = ['Resolved', 'Escalated', 'False Alarm'] as const;
const RESOLUTION_REPORT_MAX = 500;
const RESOLUTION_FEEDBACK_MAX = 300;
const DEFAULT_MONITOR_SNAPSHOT = {
  risk: 'LOW',
  zoneName: 'Central Haram',
  weatherRisk: 'LOW',
  temperature: null as number | null,
  summary: 'Live crowd and heat readings will appear here.',
};

const getVolunteerZoneName = (zoneId?: string | null) => {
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
  return zoneId || 'Central Haram';
};

const getRiskLabel = (risk?: string | null) => {
  if (risk === 'CRITICAL' || risk === 'EXTREME') return 'Very Busy';
  if (risk === 'HIGH') return 'Busy';
  if (risk === 'MEDIUM' || risk === 'MODERATE') return 'Moderate';
  return 'Comfortable';
};

const getRiskTextClass = (risk?: string | null, darkMode?: boolean) => {
  if (risk === 'CRITICAL' || risk === 'EXTREME') return darkMode ? 'text-red-300' : 'text-red-600';
  if (risk === 'HIGH') return darkMode ? 'text-amber-300' : 'text-amber-600';
  if (risk === 'MEDIUM' || risk === 'MODERATE') return darkMode ? 'text-blue-300' : 'text-blue-600';
  return darkMode ? 'text-green-300' : 'text-green-600';
};

const getEmergencyHeartRate = (description?: string) => {
  return description?.match(/(\d+)\s*bpm/i)?.[1] || '--';
};

const getEmergencyTemperature = (description?: string) => {
  return description?.match(/(\d+\.?\d*)\s*(?:\u00c2)?(?:\u00b0|\u00ba)?C/i)?.[1] || '--';
};

export const VolunteerHomeScreen: React.FC<VolunteerHomeScreenProps> = ({ onLogout, darkMode, onToggleDarkMode, userData, onUserDataUpdated }) => {
  const [activeTab, setActiveTab] = useState('home');
  const [chatMode, setChatMode] = useState<'volunteer' | 'pilgrim'>('volunteer');

  const [isOnDuty, setIsOnDuty] = useState(false);
  const [isOnBreak, setIsOnBreak] = useState(false);
  const [shiftEligible, setShiftEligible] = useState(true);

  // Navigation Screens State
  const [showReportScreen, setShowReportScreen] = useState(false);
  const [showKnowledgeBase, setShowKnowledgeBase] = useState(false);

  // Shift tracking state
  const [shiftStartTime, setShiftStartTime] = useState<Date | null>(null);
  const [showEndConfirmation, setShowEndConfirmation] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [summaryStats, setSummaryStats] = useState({ hours: 0, minutes: 0, tasks: 0 });

  // Location Tracking State
  const [userLocation, setUserLocation] = useState({ lat: 21.4230, lng: 39.8258 });

  // Task Interaction State
  const [selectedTask, setSelectedTask] = useState<ExtendedTask | null>(null);
  const [activeTask, setActiveTask] = useState<ExtendedTask | null>(null);
  const [hasArrived, setHasArrived] = useState(false);

  // Missing Person Details (only for MISSING_PERSON tasks)
  const [missingReport, setMissingReport] = useState<any | null>(null);
  const [missingReportLoading, setMissingReportLoading] = useState(false);
  const [missingReportError, setMissingReportError] = useState<string | null>(null);

  // Real task list from backend
  const [taskList, setTaskList] = useState<ExtendedTask[]>([]);
  const [volunteerStats, setVolunteerStats] = useState({ total_tasks: 0, completed_tasks: 0, active_tasks: 0 });
  const [monitorSnapshot, setMonitorSnapshot] = useState(DEFAULT_MONITOR_SNAPSHOT);
  const [nearestSupportPoint, setNearestSupportPoint] = useState<any | null>(null);
  const [monitorError, setMonitorError] = useState<string | null>(null);
  const [locationStatus, setLocationStatus] = useState<'live' | 'limited'>('limited');
  const [lastLocationSyncAt, setLastLocationSyncAt] = useState<string | null>(null);

  // Emergency Alert State
  const [emergencyAlert, setEmergencyAlert] = useState<{ show: boolean, task?: ExtendedTask }>({ show: false });

  // Hazard Alert State (Proactive Warning)
  const [hazardAlert, setHazardAlert] = useState<{ show: boolean, type: string, message: string } | null>(null);

  // Resolution State
  const [showResolutionModal, setShowResolutionModal] = useState(false);
  const [resolutionData, setResolutionData] = useState<{
    report: string;
    status: (typeof RESOLUTION_STATUS_VALUES)[number];
    feedback: string;
  }>({ report: '', status: 'Resolved', feedback: '' });
  const [resolutionError, setResolutionError] = useState('');
  const [resolutionFieldErrors, setResolutionFieldErrors] = useState<Record<string, string>>({});
  const [uiNotice, setUiNotice] = useState<UiNotice | null>(null);
  const [confirmDialogKind, setConfirmDialogKind] = useState<ConfirmDialogKind | null>(null);
  const [confirmDialogBusy, setConfirmDialogBusy] = useState(false);

  const [volunteerProfile, setVolunteerProfile] = useState(() => buildVolunteerProfile(userData));

  useEffect(() => {
    setVolunteerProfile((prev) => ({
      ...prev,
      ...buildVolunteerProfile(userData),
    }));
  }, [userData]);

  useEffect(() => {
    if (!uiNotice) return;

    const timeoutId = window.setTimeout(() => {
      setUiNotice(null);
    }, 4500);

    return () => window.clearTimeout(timeoutId);
  }, [uiNotice]);

  const pushUiNotice = (type: UiNotice['type'], text: string) => {
    setUiNotice({ type, text });
  };

  const alert = (message: string) => {
    const normalizedMessage = message.includes('Marked as found. Incident closed.')
      ? 'Marked as found. Incident closed.'
      : message;
    const type: UiNotice['type'] = normalizedMessage === 'Marked as found. Incident closed.'
      ? 'success'
      : normalizedMessage.includes('Please end your break')
        ? 'info'
        : 'error';
    pushUiNotice(type, normalizedMessage);
  };

  // Sync initial volunteer duty state from the backend so dispatch eligibility
  // matches what the assignment engine actually sees.
  useEffect(() => {
    const syncVolunteerState = async () => {
      try {
        const data = await api.getVolunteerProfile();
        const volunteer = data?.volunteer;

        if (!volunteer) return;

        setIsOnDuty(volunteer.status === 'ON_DUTY' || volunteer.status === 'BUSY');
        setIsOnBreak(volunteer.status === 'BUSY');
        setVolunteerStats({
          total_tasks: Number(data?.stats?.total_tasks || 0),
          completed_tasks: Number(data?.stats?.completed_tasks || 0),
          active_tasks: Number(data?.stats?.active_tasks || 0),
        });

        setVolunteerProfile(prev => ({
          ...prev,
          id: volunteer.user_id || prev.id,
          full_name: volunteer.full_name || prev.full_name,
          email: volunteer.email || prev.email,
          phone: volunteer.phone || prev.phone,
          city: volunteer.city || prev.city,
          volunteer_type: volunteer.volunteer_type || prev.volunteer_type,
          preferred_shift: volunteer.preferred_shift === 'NIGHT' ? ShiftType.NIGHT : ShiftType.DAY,
        }));
      } catch (err) {
        console.log('Volunteer profile sync skipped:', err);
      }
    };

    syncVolunteerState();
  }, []);

  useEffect(() => {
    const updateShiftEligibility = () => {
      const hour = new Date().getHours();
      const isDayWindow = hour >= 6 && hour < 18;
      const preferredShift = volunteerProfile.preferred_shift || ShiftType.DAY;
      setShiftEligible(preferredShift === ShiftType.DAY ? isDayWindow : !isDayWindow);
    };

    updateShiftEligibility();
    const interval = setInterval(updateShiftEligibility, 60000);

    return () => clearInterval(interval);
  }, [volunteerProfile.preferred_shift]);

  // Fetch real tasks from backend
  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const data = await api.getMyTasks();
        if (data.tasks && data.tasks.length > 0) {
          const mapped: ExtendedTask[] = data.tasks.map((t: any) => ({
            id: t.id,
            type: t.incident_type || t.type || 'Assistance',
            incidentId: t.incident_id,
            location: t.incident_location || t.location || 'Unknown',
            etaSeconds: t.eta_seconds || 300,
            priority: t.priority <= 2 ? 'HIGH' : t.priority <= 3 ? 'MEDIUM' : 'LOW',
            status:
              t.status === 'COMPLETED'
                ? 'COMPLETED'
                : (t.status === 'ACCEPTED' || t.status === 'EN_ROUTE' || t.status === 'ASSISTING')
                  ? 'ACCEPTED'
                  : 'PENDING',
            description: t.incident_description || t.description || 'Pilgrim needs assistance.',
            mapCoords: {
              lat: t.incident_latitude || 21.4225,
              lng: t.incident_longitude || 39.8262
            },
            // Dispatch intelligence (v3)
            distance: t.distance || null,
            dispatchScore: t.dispatch_score || null,
            roleMatch: t.role_match ?? true,
            pilgrimHealthRisk: t.pilgrim_health_risk || null,
            pilgrimName: t.pilgrim_name || null,
          }));
          setTaskList(mapped);
        } else {
          setTaskList([]);
        }
      } catch (err) {
        // No tasks yet or not authenticated ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â that's fine
        console.log('No tasks available:', err);
        setTaskList([]);
      }
    };

    if (isOnDuty) {
      fetchTasks();

      // Real-time socket listener (v3)
      const socket = api.getSocket();

      const handleAssignment = (data: any) => {
        console.log('ÃƒÆ’Ã‚Â°Ãƒâ€¦Ã‚Â¸Ãƒâ€¦Ã‚Â¡Ãƒâ€šÃ‚Â¨ SOCKET EVENT: incident:assigned', data);
        const newTask: ExtendedTask = {
          id: data.taskId,
          incidentId: data.incidentId,
          type: data.type,
          location: 'Current Location', // Or reverse geocoded
          etaSeconds: Math.round(data.distance / 1.5), // rough estimate
          priority: data.priority <= 2 ? 'HIGH' : 'MEDIUM',
          status: 'PENDING',
          description: data.description,
          mapCoords: { lat: data.latitude, lng: data.longitude },
          lat: data.latitude,
          lng: data.longitude,
          // Dispatch Intelligence
          distance: data.distance,
          dispatchScore: data.dispatchScore,
          roleMatch: data.roleMatch,
          pilgrimHealthRisk: data.pilgrimHealthRisk,
          pilgrimName: data.pilgrimName
        };

        setTaskList(prev => [newTask, ...prev]);

        // Trigger Emergency Popup
        setEmergencyAlert({
          show: true,
          task: newTask
        });

        // Optional: Play sound or vibrate here
        if (navigator.vibrate) navigator.vibrate([500, 200, 500]);
      };

      socket.on('incident:assigned', handleAssignment);

      // cleanup
      return () => {
        socket.off('incident:assigned', handleAssignment);
      };
    }
  }, [isOnDuty]);

  // Load Missing Person report when opening a missing-person task
  useEffect(() => {
    const load = async (incidentId: string) => {
      try {
        setMissingReportLoading(true);
        setMissingReportError(null);
        const data = await api.getMissingPersonReport(incidentId);
        setMissingReport(data.report);
      } catch (e: any) {
        setMissingReport(null);
        setMissingReportError(e?.message || 'Failed to load report');
      } finally {
        setMissingReportLoading(false);
      }
    };

    const isMissing = (t?: ExtendedTask | null) => {
      const type = (t?.type || '').toString().toUpperCase();
      return type === 'MISSING_PERSON' || type.includes('MISSING');
    };

    const current = selectedTask || activeTask;
    if (current && isMissing(current) && current.incidentId) {
      load(current.incidentId);
    } else {
      setMissingReport(null);
      setMissingReportError(null);
      setMissingReportLoading(false);
    }
  }, [selectedTask, activeTask]);

  const markMissingPersonFoundAsVolunteer = async (incidentId: string) => {
    try {
      await api.markMissingPersonFound(incidentId, { found_lat: userLocation.lat, found_lng: userLocation.lng });
      // Remove/close any tasks tied to that incident in UI
      setTaskList(prev => prev.filter(t => t.incidentId !== incidentId));
      setSelectedTask(null);
      setActiveTask(null);
      setHasArrived(false);
      alert('ÃƒÆ’Ã‚Â¢Ãƒâ€¦Ã¢â‚¬Å“ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ Marked as found. Incident closed.');
    } catch (e: any) {
      alert(e?.message || 'Failed to mark as found');
    }
  };

  // Location Tracking when On Duty
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isOnDuty && !isOnBreak) {
      // Use real geolocation if available
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            setLocationStatus('live');
            setLastLocationSyncAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
            api.updateVolunteerLocation(pos.coords.latitude, pos.coords.longitude).catch(() => { });
          },
          () => {
            setLocationStatus('limited');
          } // silently fail
        );
      }

      interval = setInterval(() => {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
              setLocationStatus('live');
              setLastLocationSyncAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
              api.updateVolunteerLocation(pos.coords.latitude, pos.coords.longitude).catch(() => { });
            },
            () => {
              setLocationStatus('limited');
            }
          );
        }
      }, 10000);
    } else {
      // If we go off duty, tell the backend
      api.updateVolunteerStatus('OFF_DUTY').catch(() => { });
    }
    return () => clearInterval(interval);
  }, [isOnDuty, isOnBreak]);

  // NO MORE FAKE EMERGENCY/HAZARD ALERTS
  // Real alerts come only via WebSocket when a pilgrim actually triggers SOS

  useEffect(() => {
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | undefined;

    const loadOperationalContext = async () => {
      try {
        const [crowdSummary, facilities] = await Promise.all([
          api.getCrowdSummary(userLocation.lat, userLocation.lng),
          api.getNearestFacility({
            lat: userLocation.lat,
            lng: userLocation.lng,
            category: 'health',
            mode: 'walking',
            limit: 1,
            emergency: true,
          }),
        ]);

        if (cancelled) return;

        const nextSnapshot = {
          risk: crowdSummary?.risk || 'LOW',
          zoneName: getVolunteerZoneName(crowdSummary?.nearestZone),
          weatherRisk: crowdSummary?.weather?.risk || 'LOW',
          temperature: typeof crowdSummary?.weather?.tempC === 'number' ? crowdSummary.weather.tempC : null,
          summary: crowdSummary?.weather?.summary || 'Live crowd and heat readings are flowing normally.',
        };

        setMonitorSnapshot(nextSnapshot);
        setNearestSupportPoint(facilities?.nearest || null);
        setMonitorError(null);

        if (nextSnapshot.risk === 'HIGH' || nextSnapshot.risk === 'CRITICAL') {
          setHazardAlert({
            show: true,
            type: 'High Crowd Density',
            message: `${nextSnapshot.zoneName} is reporting ${getRiskLabel(nextSnapshot.risk).toLowerCase()} movement. Route through lower-density corridors if possible.`,
          });
          return;
        }

        if (nextSnapshot.weatherRisk === 'HIGH' || nextSnapshot.weatherRisk === 'EXTREME') {
          setHazardAlert({
            show: true,
            type: 'Weather Alert',
            message: nextSnapshot.summary,
          });
          return;
        }

        setHazardAlert(null);
      } catch (error) {
        if (cancelled) return;
        console.log('Volunteer monitor sync skipped:', error);
        setMonitorError('Live area data is temporarily unavailable.');
        setHazardAlert(null);
      }
    };

    loadOperationalContext();
    interval = setInterval(loadOperationalContext, isOnDuty ? 30000 : 60000);

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [userLocation.lat, userLocation.lng, isOnDuty]);

  const startShift = async () => {
    try {
      await api.updateVolunteerStatus('ON_DUTY');
    } catch (e) {
      console.error("Failed to set ON_DUTY", e);
      alert("Failed to connect to the smart dispatch system. Please check your connection.");
      return false;
    }

    setSummaryStats({ hours: 0, minutes: 0, tasks: 0 });
    setIsOnDuty(true);
    setIsOnBreak(false);
    setShiftStartTime(new Date());

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          api.updateVolunteerLocation(pos.coords.latitude, pos.coords.longitude).catch(() => { });
        },
        () => { }
      );
    }

    return true;
  };

  const toggleShiftStatus = () => {
    if (isOnDuty) {
      if (isOnBreak) {
        alert("Please end your break before ending your shift.");
        return;
      }
      const now = new Date();
      const start = shiftStartTime || new Date(now.getTime() - (2 * 60 * 60 * 1000 + 15 * 60 * 1000));
      const diffMs = now.getTime() - start.getTime();

      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

      const completedTasks = taskList.filter(t => t.status === 'COMPLETED').length;

      setSummaryStats({ hours, minutes, tasks: completedTasks });
      setShowEndConfirmation(true);
    } else {
      if (shiftEligible) {
        void startShift();
      } else {
        setConfirmDialogKind('start_shift_outside_hours');
      }
    }
  };

  const confirmEndShift = () => {
    setIsOnDuty(false);
    setIsOnBreak(false);
    setShiftStartTime(null);
    setShowEndConfirmation(false);
    setShowSummary(true);
  };

  const handleTaskClick = (task: ExtendedTask) => {
    if (task.status === 'PENDING') {
      setSelectedTask(task);
    }
  };

  // Accept task (wired to backend) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â updates server task status and incident EN_ROUTE.
  const handleAcceptTask = async () => {
    if (!selectedTask) return;

    try {
      // Persist acceptance on backend
      await api.acceptTask(selectedTask.id);

      // Update local UI state
      const accepted: ExtendedTask = { ...selectedTask, status: 'ACCEPTED' };
      setActiveTask(accepted);
      setSelectedTask(null);
      setHasArrived(false);

      // Reflect ACCEPTED in the list so it isn't shown as "Tap to View Details"
      setTaskList(prev => prev.map(t => (t.id === accepted.id ? { ...t, status: 'ACCEPTED' } : t)));
    } catch (err) {
      console.error('Failed to accept task:', err);
      alert('Could not accept the task. Please try again.');
    }
  };

  const acknowledgeEmergency = () => {
    if (emergencyAlert.task) {
      setSelectedTask(emergencyAlert.task); // Open details to accept
    }
    setEmergencyAlert({ show: false });
  };

  const initiateResolution = () => {
    setResolutionError('');
    setResolutionFieldErrors({});
    setShowResolutionModal(true);
  };

  const clearResolutionFieldError = (field: string) => {
    setResolutionFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (resolutionError) setResolutionError('');
  };

  const validateResolutionForm = () => {
    const nextErrors: Record<string, string> = {};

    if (!RESOLUTION_STATUS_VALUES.includes(resolutionData.status)) {
      nextErrors.status = 'Choose a valid resolution status.';
    }

    const reportError = validateRequiredText(resolutionData.report, 'Action taken', {
      min: 10,
      max: RESOLUTION_REPORT_MAX,
    });
    if (reportError) {
      nextErrors.report = reportError;
    }

    const feedbackError = validateOptionalText(resolutionData.feedback, 'Safety / operational feedback', {
      max: RESOLUTION_FEEDBACK_MAX,
    });
    if (feedbackError) {
      nextErrors.feedback = feedbackError;
    }

    return nextErrors;
  };

  const submitResolution = async () => {
    if (!activeTask) return;

    const nextErrors = validateResolutionForm();
    setResolutionFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setResolutionError('Please correct the highlighted fields before submitting.');
      return;
    }

    setResolutionError('');

    try {
      if (resolutionData.status === 'False Alarm') {
        await api.updateTaskStatus(activeTask.id, 'COMPLETED');
        if (activeTask.incidentId) {
          await api.updateIncidentStatus(activeTask.incidentId, 'FALSE_ALARM');
        }
      } else if (resolutionData.status === 'Escalated') {
        await api.updateTaskStatus(activeTask.id, 'COMPLETED');
        if (activeTask.incidentId) {
          await api.updateIncidentStatus(activeTask.incidentId, 'VERIFIED');
        }
      } else {
        await api.updateTaskStatus(activeTask.id, 'COMPLETED');
        if (activeTask.incidentId) {
          await api.updateIncidentStatus(activeTask.incidentId, 'RESOLVED');
        }
      }

      setTaskList(prev => prev.map(t => t.id === activeTask.id ? { ...t, status: 'COMPLETED' } : t));

      setActiveTask(null);
      setHasArrived(false);
      setShowResolutionModal(false);
      setResolutionError('');
      setResolutionFieldErrors({});
      setResolutionData({ report: '', status: 'Resolved', feedback: '' });
    } catch (err: any) {
      console.error('Failed to submit resolution:', err);
      setResolutionError(err?.message || 'Failed to submit the post-incident report. Please try again.');
    }
  };

  const handleFalseAlarm = () => {
    if (!activeTask || !activeTask.incidentId) return;
    setConfirmDialogKind('false_alarm');
  };

  const handleAbort = () => {
    if (!activeTask) return;
    setConfirmDialogKind('abort_task');
  };

  const closeConfirmDialog = () => {
    if (confirmDialogBusy) return;
    setConfirmDialogKind(null);
  };

  const handleConfirmDialog = async () => {
    if (!confirmDialogKind || confirmDialogBusy) return;

    setConfirmDialogBusy(true);

    try {
      let shouldClose = false;

      switch (confirmDialogKind) {
        case 'start_shift_outside_hours': {
          shouldClose = await startShift();
          break;
        }
        case 'false_alarm': {
          if (!activeTask || !activeTask.incidentId) {
            shouldClose = true;
            break;
          }
          await api.updateIncidentStatus(activeTask.incidentId, 'FALSE_ALARM');
          await api.updateTaskStatus(activeTask.id, 'COMPLETED');
          setTaskList(prev => prev.filter(t => t.id !== activeTask.id));
          setActiveTask(null);
          shouldClose = true;
          break;
        }
        case 'abort_task': {
          if (!activeTask) {
            shouldClose = true;
            break;
          }
          await api.rejectTask(activeTask.id, 'Aborted by volunteer while en route');
          setTaskList(prev => prev.filter(t => t.id !== activeTask.id));
          setActiveTask(null);
          shouldClose = true;
          break;
        }
      }

      if (shouldClose) {
        setConfirmDialogKind(null);
      }
    } catch (err) {
      if (confirmDialogKind === 'false_alarm') {
        console.error('Failed to mark false alarm:', err);
        alert('Action failed. Try again.');
      } else if (confirmDialogKind === 'abort_task') {
        console.error('Failed to abort task:', err);
        pushUiNotice('error', 'Could not abort and reassign this task. Please try again.');
      }
    } finally {
      setConfirmDialogBusy(false);
    }
  };

  const navigateToChat = (mode: 'volunteer' | 'pilgrim') => {
    setChatMode(mode);
    setActiveTab('chat');
  };

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tasks', label: 'Tasks', icon: ClipboardList },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  // Map markers use dynamic user location
  const volunteerMapMarkers = [
    { id: 'me-vol', type: 'user', lat: userLocation.lat, lng: userLocation.lng, label: 'You' },
    ...taskList
      .filter((task) => task.status !== 'COMPLETED')
      .slice(0, 4)
      .map((task) => ({
        id: `task-${task.id}`,
        type: task.priority === 'HIGH' ? 'health' : 'target',
        lat: task.mapCoords?.lat ?? task.lat ?? userLocation.lat,
        lng: task.mapCoords?.lng ?? task.lng ?? userLocation.lng,
        label: task.pilgrimName ? `${task.type}: ${task.pilgrimName}` : task.type,
      })),
    ...(nearestSupportPoint
      ? [{
        id: `support-${nearestSupportPoint.id}`,
        type: 'health',
        lat: nearestSupportPoint.lat,
        lng: nearestSupportPoint.lng,
        label: nearestSupportPoint.name,
      }]
      : []),
  ];
  const pendingTaskCount = taskList.filter((task) => task.status === 'PENDING').length;
  const completedTaskCount = taskList.filter((task) => task.status === 'COMPLETED').length;
  const liveCompletedTasks = Math.max(completedTaskCount, volunteerStats.completed_tasks || 0);
  const confirmDialogConfig = confirmDialogKind === 'start_shift_outside_hours'
    ? {
        title: 'Start Shift Outside Preferred Hours?',
        message: 'Your preferred shift does not match the current time window. Start this shift anyway?',
        confirmLabel: 'Start Anyway',
        confirmClass: 'bg-black text-white',
        iconWrapClass: 'bg-amber-100',
        iconClass: 'text-amber-600',
        icon: AlertTriangle,
      }
    : confirmDialogKind === 'false_alarm'
      ? {
          title: 'Mark As False Alarm?',
          message: 'This will close the incident as a false alarm and remove the current task from your queue.',
          confirmLabel: 'Confirm False Alarm',
          confirmClass: 'bg-alert text-white',
          iconWrapClass: 'bg-red-100',
          iconClass: 'text-red-600',
          icon: XCircle,
        }
      : confirmDialogKind === 'abort_task'
        ? {
            title: 'Abort And Reassign?',
            message: 'This task will be removed from your queue and sent back for reassignment to another volunteer.',
            confirmLabel: 'Abort Task',
            confirmClass: 'bg-alert text-white',
            iconWrapClass: 'bg-red-100',
            iconClass: 'text-red-600',
            icon: AlertTriangle,
          }
        : null;
  const ConfirmDialogIcon = confirmDialogConfig?.icon;
  const liveTotalTasks = Math.max(taskList.length, volunteerStats.total_tasks || 0);
  const liveActiveTasks = Math.max(taskList.filter((task) => task.status !== 'COMPLETED').length, volunteerStats.active_tasks || 0);
  const nextPendingTask = taskList.find((task) => task.status === 'PENDING') || null;

  // --- RENDERING SUB-COMPONENTS ---

  if (showReportScreen) return <ReportIssueScreen onBack={() => setShowReportScreen(false)} darkMode={darkMode} />;
  if (showKnowledgeBase) return <KnowledgeBaseScreen onBack={() => setShowKnowledgeBase(false)} />;

  // 1. NAVIGATION MODE (Active Task)
  if (activeTask) {
    return (
      <div className={`flex flex-col h-full relative ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-white text-gray-800'}`}>
        {/* Top Directions Banner */}
        <div className="bg-green-600 text-white p-4 pt-12 pb-6 rounded-b-3xl shadow-md z-10">
          <div className="flex items-start space-x-4">
            <Navigation size={32} className="mt-1" fill="currentColor" />
            <div>
              <h2 className="text-2xl font-bold">200m</h2>
              <p className="font-medium opacity-90">Head North towards {activeTask.location}</p>
              <div className="mt-2 inline-block bg-black/20 px-2 py-1 rounded text-xs font-bold">
                ETA: {Math.floor(activeTask.etaSeconds / 60)} mins
              </div>
            </div>
          </div>
        </div>

        {/* Map Area */}
        <div className="flex-1 relative">
          <MapComponent
            heightClass="h-full"
            showRoute={true}
            markers={[
              { id: 'me-vol', type: 'user', lat: userLocation.lat, lng: userLocation.lng }, // Dynamic Start position
              { id: 'target', type: 'target', ...activeTask.mapCoords, label: activeTask.type }, // Target
              { id: 'clinic-nearby', type: 'health', lat: 21.4242, lng: 39.8280, label: 'Clinic 4' },
            ]}
          />
          {/* Tracking Indicator */}
          <div className={`absolute bottom-6 left-1/2 transform -translate-x-1/2 backdrop-blur px-3 py-1.5 rounded-full flex items-center space-x-2 shadow-sm border z-10 ${darkMode ? 'bg-[#3d3d3c]/90 border-gray-600' : 'bg-white/90 border-gray-100'}`}>
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
            </span>
                  <span className={`text-[10px] font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{locationStatus === 'live' ? `Location synced${lastLocationSyncAt ? ` ${lastLocationSyncAt}` : ''}` : 'Using last known location'}</span>
          </div>
        </div>

        {/* Bottom Controls */}
        <div className={`p-4 pb-8 rounded-t-3xl shadow-xl -mt-6 z-20 space-y-3 ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
          <div className="flex justify-between items-center mb-2 px-2">
            <h3 className={`font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{activeTask.type}</h3>
            <span className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{activeTask.id}</span>
          </div>

          {/* Arrival / Done Logic */}
          {!hasArrived ? (
            <button
              onClick={() => setHasArrived(true)}
              className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold shadow-lg shadow-blue-200 active:scale-95 transition-transform flex items-center justify-center space-x-2"
            >
              <MapPin size={20} />
              <span>I've Arrived at Location</span>
            </button>
          ) : (
            <>
              {(() => {
                const type = (activeTask.type || '').toString().toUpperCase();
                const isMissing = type === 'MISSING_PERSON' || type.includes('MISSING');
                if (!isMissing) return null;
                return (
                  <button
                    onClick={() => activeTask.incidentId && markMissingPersonFoundAsVolunteer(activeTask.incidentId)}
                    className="w-full bg-amber-600 text-white py-4 rounded-xl font-bold shadow-lg shadow-amber-200 active:scale-95 transition-transform flex items-center justify-center space-x-2"
                  >
                    <CheckCircle size={20} />
                    <span>Person Found (Close Case)</span>
                  </button>
                );
              })()}
              <button
                onClick={initiateResolution}
                className="w-full bg-secondary text-white py-4 rounded-xl font-bold shadow-lg shadow-green-200 active:scale-95 transition-transform flex items-center justify-center space-x-2 animate-pulse"
              >
                <CheckCircle size={20} />
                <span>Mark Task as Done</span>
              </button>
            </>
          )}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              onClick={handleFalseAlarm}
              className={`py-3 rounded-xl font-bold text-sm flex items-center justify-center space-x-1 ${darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'}`}
            >
              <AlertOctagon size={16} />
              <span>False Alarm</span>
            </button>
            <button
              onClick={handleAbort}
              className={`py-3 rounded-xl font-bold text-sm flex items-center justify-center space-x-1 ${darkMode ? 'bg-red-900/30 text-red-400' : 'bg-red-50 text-alert'}`}
            >
              <XCircle size={16} />
              <span>Abort</span>
            </button>
          </div>
        </div>

        {/* Incident Resolution Modal (Post-Incident Prompt) */}
        {showResolutionModal && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className={`w-[90%] rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 duration-200 max-h-[90%] overflow-y-auto ${darkMode ? 'bg-[#4a4a49] text-white' : 'bg-white text-gray-800'}`}>
              <div className="flex items-center space-x-3 mb-4">
                <div className="bg-green-100 p-2 rounded-full">
                  <FileText className="text-green-600" size={24} />
                </div>
                <h2 className="text-xl font-bold">Post-Incident Report</h2>
              </div>
              <p className={`text-sm mb-4 ${darkMode ? 'text-gray-300' : 'text-gray-500'}`}>Please detail the resolution and provide any feedback for the operations center.</p>
              <div className="space-y-4 mb-6">
                <div>
                  <label className={`text-xs font-bold uppercase ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Resolution Status</label>
                  <select
                    className={`w-full mt-1 border rounded-xl p-3 text-sm font-bold outline-none ${resolutionFieldErrors.status ? 'border-red-300 bg-red-50 text-red-700' : darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-50 border-gray-200 text-gray-700'}`}
                    value={resolutionData.status}
                    onChange={(e) => {
                      setResolutionData({ ...resolutionData, status: e.target.value as (typeof RESOLUTION_STATUS_VALUES)[number] });
                      clearResolutionFieldError('status');
                    }}
                  >
                    <option value="Resolved">Resolved Successfully</option>
                    <option value="Escalated">Escalated to Supervisor</option>
                    <option value="False Alarm">False Alarm / Not Found</option>
                  </select>
                  {resolutionFieldErrors.status && <p className="text-xs text-red-500 mt-1">{resolutionFieldErrors.status}</p>}
                </div>
                <div>
                  <label className={`text-xs font-bold uppercase ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Action Taken</label>
                  <textarea
                    className={`w-full mt-1 border rounded-xl p-3 text-sm resize-none outline-none ${resolutionFieldErrors.report ? 'border-red-300 bg-red-50 text-red-700 placeholder-red-300' : darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'bg-gray-50 border-gray-200 text-gray-800'}`}
                    rows={2}
                    placeholder="Describe what you did..."
                    value={resolutionData.report}
                    maxLength={RESOLUTION_REPORT_MAX}
                    onChange={(e) => {
                      setResolutionData({ ...resolutionData, report: e.target.value });
                      clearResolutionFieldError('report');
                    }}
                  />
                  {resolutionFieldErrors.report && <p className="text-xs text-red-500 mt-1">{resolutionFieldErrors.report}</p>}
                </div>
                {/* Feedback Field */}
                <div>
                  <label className={`text-xs font-bold uppercase ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Safety / Operational Feedback</label>
                  <textarea
                    className={`w-full mt-1 border rounded-xl p-3 text-sm resize-none outline-none ${resolutionFieldErrors.feedback ? 'border-red-300 bg-red-50 text-red-700 placeholder-red-300' : darkMode ? 'bg-yellow-900/20 border-yellow-800 text-white placeholder-yellow-600' : 'bg-yellow-50 border-yellow-200 text-gray-800'}`}
                    rows={2}
                    placeholder="e.g. Route was blocked, radio signal weak, high hazard area..."
                    value={resolutionData.feedback}
                    maxLength={RESOLUTION_FEEDBACK_MAX}
                    onChange={(e) => {
                      setResolutionData({ ...resolutionData, feedback: e.target.value });
                      clearResolutionFieldError('feedback');
                    }}
                  />
                  {resolutionFieldErrors.feedback && <p className="text-xs text-red-500 mt-1">{resolutionFieldErrors.feedback}</p>}
                </div>
                {resolutionError && (
                  <div className={`rounded-xl p-3 text-sm ${darkMode ? 'bg-red-900/20 text-red-300 border border-red-800' : 'bg-red-50 text-red-600 border border-red-100'}`}>
                    {resolutionError}
                  </div>
                )}
              </div>
              <div className="flex space-x-3">
                <button onClick={() => { setResolutionError(''); setResolutionFieldErrors({}); setShowResolutionModal(false); }} className={`flex-1 py-3 rounded-xl font-bold ${darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-500'}`}>Cancel</button>
                <button onClick={submitResolution} className="flex-1 py-3 rounded-xl font-bold text-white bg-secondary shadow-lg shadow-green-200">Submit & Close</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. SUMMARY SCREEN
  if (showSummary) {
    return (
      <div className={`flex-1 flex flex-col items-center justify-center p-8 animate-in fade-in duration-300 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
        <div className={`w-full max-w-sm rounded-3xl p-6 shadow-2xl border text-center relative overflow-hidden ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
          <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-secondary/10 to-transparent z-0"></div>
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-4 shadow-sm animate-bounce">
              <Star size={40} className="text-secondary fill-secondary" />
            </div>
            <h1 className={`text-2xl font-bold mb-2 ${darkMode ? 'text-white' : 'text-gray-800'}`}>Thank You!</h1>
            <p className={`text-sm mb-6 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>We appreciate your hard work and dedication.</p>
            <div className="grid grid-cols-2 gap-4 w-full mb-8">
              <div className={`p-4 rounded-2xl flex flex-col items-center ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                <Clock size={24} className="text-blue-500 mb-2" />
                <span className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{summaryStats.hours}h {summaryStats.minutes}m</span>
                <span className="text-xs text-gray-400 font-bold uppercase">Work Time</span>
              </div>
              <div className={`p-4 rounded-2xl flex flex-col items-center ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                <CheckCircle size={24} className="text-green-500 mb-2" />
                <span className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{summaryStats.tasks}</span>
                <span className="text-xs text-gray-400 font-bold uppercase">Tasks</span>
              </div>
            </div>
            <button onClick={() => setShowSummary(false)} className="w-full bg-secondary text-white py-4 rounded-xl font-bold shadow-lg shadow-green-200 active:scale-95 transition-transform">Done</button>
          </div>
        </div>
      </div>
    );
  }

  // 3. MAIN DASHBOARD RENDERER
  const renderContent = () => {
    if (activeTab === 'profile') {
      return (
        <div className="flex flex-col h-full">
          <div className="flex justify-end p-4">
            <button onClick={() => setActiveTab('settings')} className={`hover:text-gray-600 ${darkMode ? 'text-gray-300' : 'text-gray-400'}`}><Settings size={24} /></button>
          </div>
          <ProfileScreen
            user={volunteerProfile}
            onLogout={onLogout}
            onProfileUpdated={(updatedProfile) => {
              setVolunteerProfile((prev) => ({
                ...prev,
                ...buildVolunteerProfile(updatedProfile),
              }));
              onUserDataUpdated?.(updatedProfile);
            }}
          />
        </div>
      );
    }
    if (activeTab === 'settings') return <SettingsScreen onLogout={onLogout} darkMode={darkMode} onToggleDarkMode={onToggleDarkMode} />;

    // CHAT TAB
    if (activeTab === 'chat') {
      return (
        <div className="flex-1 w-full flex flex-col h-full">
          <div className={`pt-12 px-6 pb-2 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
            <h1 className={`text-2xl font-bold mb-4 ${darkMode ? 'text-white' : 'text-gray-800'}`}>Communications</h1>
            <div className={`p-1 rounded-full flex relative shadow-inner ${darkMode ? 'bg-gray-700' : 'bg-gray-100'}`}>
              {/* Animated Toggle Background (Simplistic via active class) */}
              <button
                onClick={() => setChatMode('volunteer')}
                className={`flex-1 py-2.5 rounded-full text-sm font-bold transition-all duration-300 ${chatMode === 'volunteer' ? 'bg-white shadow-sm text-secondary' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Team (Volunteer)
              </button>
              <button
                onClick={() => setChatMode('pilgrim')}
                className={`flex-1 py-2.5 rounded-full text-sm font-bold transition-all duration-300 ${chatMode === 'pilgrim' ? 'bg-white shadow-sm text-primary' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Pilgrims (Support)
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            {chatMode === 'volunteer' ? (
              <TeamChatScreen darkMode={darkMode} />
            ) : (
              <PilgrimChatScreen darkMode={darkMode} isVolunteerView={true} />
            )}
          </div>
          {/* Spacing for bottom nav */}
          <div className="h-20"></div>
        </div>
      );
    }

    // TASKS LIST TAB
    if (activeTab === 'tasks') {
      return (
        <div className={`flex-1 w-full flex flex-col h-full px-6 pt-10 pb-24 overflow-y-auto ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-bgLight text-gray-800'}`}>
          <h1 className="text-2xl font-bold mb-6">Task List</h1>
          <div className="space-y-4">
            {taskList.map((task) => (
              <div
                key={task.id}
                onClick={() => handleTaskClick(task)}
                className={`p-5 rounded-2xl shadow-sm border relative overflow-hidden transition-all ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'} ${task.status === 'COMPLETED' ? 'opacity-60' : 'active:scale-[0.98]'}`}
              >
                <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${task.priority === 'HIGH' ? 'bg-alert' : task.priority === 'MEDIUM' ? 'bg-orange-400' : 'bg-green-500'}`}></div>
                <div className="flex justify-between items-start mb-2 pl-2">
                  <div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${task.priority === 'HIGH' ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-500'}`}>
                      {task.priority} Priority
                    </span>
                    <h3 className={`font-bold mt-1 ${darkMode ? 'text-white' : 'text-gray-800'}`}>{task.type}</h3>
                  </div>
                  {task.status !== 'COMPLETED' && (
                    <span className={`font-mono text-sm font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      {Math.floor(task.etaSeconds / 60)} min
                    </span>
                  )}
                </div>
                <div className={`flex items-center text-xs mb-4 pl-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  <MapPin size={12} className="mr-1" />
                  {task.location}
                </div>
                {task.status === 'PENDING' ? (
                  <div className="w-full bg-black text-white py-2 rounded-xl text-sm font-bold text-center">Tap to View Details</div>
                ) : task.status === 'ACCEPTED' ? (
                  <div className={`w-full py-2 rounded-xl text-sm font-bold text-center ${darkMode ? 'bg-gray-700 text-gray-100' : 'bg-gray-100 text-gray-700'}`}>In Progress</div>
                ) : task.status === 'COMPLETED' ? (
                  <div className="flex items-center text-green-600 text-sm font-bold pl-2"><CheckCircle size={16} className="mr-1" /> Completed</div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )
    }

    // HOME TAB (DEFAULT)
    const emergencyHeartRate = getEmergencyHeartRate(emergencyAlert.task?.description);
    const emergencyTemperature = getEmergencyTemperature(emergencyAlert.task?.description);

    return (
      <div className={`flex-1 w-full flex flex-col h-full transition-colors duration-500 relative ${darkMode ? 'bg-[#3d3d3c]' : (isOnDuty ? 'bg-bgLight' : 'bg-gray-100')}`}>

        {/* Proactive Hazard Warning (Dismissible Banner) */}
        {hazardAlert && hazardAlert.show && isOnDuty && (
          <div className="absolute top-0 left-0 right-0 z-40 m-4 mt-32 animate-in slide-in-from-top-10 duration-300">
            <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-800 p-4 rounded-r shadow-md flex justify-between items-start">
              <div className="flex items-start">
                <Zap className="h-5 w-5 text-yellow-600 mr-2 mt-0.5" />
                <div>
                  <p className="font-bold text-sm">{hazardAlert.type}</p>
                  <p className="text-xs">{hazardAlert.message}</p>
                </div>
              </div>
              <button onClick={() => setHazardAlert(null)} className="text-yellow-600 hover:text-yellow-800">
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className={`px-6 pt-12 pb-4 shadow-sm z-10 rounded-b-3xl ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
          <div className="flex justify-between items-center mb-4">
            <div>
              <h1 className={`text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>Hello, {volunteerProfile.full_name.split(' ')[0]}</h1>
              <p className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{volunteerProfile.role} ID: {volunteerProfile.id ? volunteerProfile.id.substring(0, 8) : 'Account'}</p>
            </div>
            <div className="flex flex-col items-end">
              <span className={`text-xs font-bold uppercase tracking-wider mb-1 ${isOnDuty ? (isOnBreak ? 'text-orange-500' : 'text-secondary') : 'text-gray-400'}`}>
                {isOnDuty ? (isOnBreak ? 'On Break' : 'On Duty') : 'Off Duty'}
              </span>
              <div className={`w-3 h-3 rounded-full ${isOnDuty ? (isOnBreak ? 'bg-orange-500' : 'bg-secondary animate-pulse') : 'bg-gray-300'}`}></div>
            </div>
          </div>

          {/* Live Ops Bar */}
          <div className={`flex justify-between items-center px-4 py-2 rounded-xl mb-4 text-xs font-bold ${darkMode ? 'bg-[#3d3d3c] text-gray-300' : 'bg-gray-50 text-gray-600 border border-gray-100'}`}>
            <div className="flex items-center space-x-2">
              <BarChart2 size={14} className={darkMode ? 'text-blue-400' : 'text-blue-600'} />
              <span>Live Load: <span className={getRiskTextClass(monitorSnapshot.risk, darkMode)}>{getRiskLabel(monitorSnapshot.risk)}</span></span>
            </div>
            <div className="h-4 w-[1px] bg-gray-300 mx-2"></div>
            <div className="flex items-center space-x-2">
              <MapPin size={14} className={darkMode ? 'text-orange-400' : 'text-orange-600'} />
              <span>Coverage: <span className={darkMode ? 'text-white' : 'text-gray-800'}>{monitorSnapshot.zoneName}</span></span>
            </div>
          </div>

          <div className="flex space-x-3">
            <button
              onClick={toggleShiftStatus}
              className={`flex-1 py-4 rounded-2xl flex items-center justify-center space-x-3 transition-all duration-300 shadow-md
                  ${isOnDuty
                  ? 'bg-red-50 text-red-600 border border-red-100 hover:bg-red-100'
                  : shiftEligible
                    ? 'bg-secondary text-white hover:bg-green-800'
                    : (darkMode ? 'bg-amber-900/20 text-amber-500 border-amber-700 hover:bg-amber-900/40' : 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100')
                }`}
            >
              {isOnDuty ? (
                <>
                  <Square size={20} fill="currentColor" />
                  <span className="font-bold">End Shift</span>
                </>
              ) : (
                <>
                  <Play size={20} fill="currentColor" />
                  <div className="text-left">
                    <span className="block font-bold text-sm">{shiftEligible ? 'Start Shift' : 'Start Unscheduled'}</span>
                  </div>
                </>
              )}
            </button>

            {isOnDuty && (
              <button
                onClick={() => setIsOnBreak(!isOnBreak)}
                className={`w-16 rounded-2xl flex items-center justify-center shadow-md transition-all ${isOnBreak ? 'bg-orange-500 text-white' : 'bg-white text-orange-500 border border-orange-100'}`}
              >
                <Coffee size={24} />
              </button>
            )}
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 px-6 pt-6 pb-24 overflow-y-auto space-y-6 relative">

          {/* Break Overlay */}
          {isOnBreak && (
            <div className={`absolute inset-0 z-20 backdrop-blur-sm flex flex-col items-center justify-center text-center p-8 ${darkMode ? 'bg-[#3d3d3c]/95' : 'bg-bgLight/95'}`}>
              <div className="bg-orange-100 p-4 rounded-full mb-4">
                <Coffee size={40} className="text-orange-600" />
              </div>
              <h2 className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>You are on break</h2>
              <p className={`text-sm mt-2 mb-6 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Tasks notifications are paused. Enjoy your rest.</p>
              <button
                onClick={() => setIsOnBreak(false)}
                className="px-8 py-3 bg-gray-800 text-white rounded-xl font-bold shadow-lg"
              >
                Resume Shift
              </button>
            </div>
          )}

          {isOnDuty ? (
            <>
              {/* Task Widget on Home Tab */}
              {pendingTaskCount > 0 && nextPendingTask && (
                <div className={`w-full rounded-2xl p-4 shadow-md border-l-4 border-alert relative overflow-hidden active:scale-[0.99] transition-transform cursor-pointer ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`} onClick={() => setActiveTab('tasks')}>
                  <div className="flex justify-between items-start mb-2">
                    <h3 className={`font-bold text-lg flex items-center ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                      <AlertOctagon size={18} className="text-alert mr-2" />
                      Active Tasks
                    </h3>
                    <span className="bg-alert text-white text-[10px] font-bold px-2 py-1 rounded-full">ACTION REQ</span>
                  </div>
                  <div className={`rounded-xl p-3 border mb-2 ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-100'}`}>
                    <div className="flex justify-between mb-1">
                      <span className={`text-xs font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{nextPendingTask.type}</span>
                      <span className="text-xs font-bold text-red-500">{nextPendingTask.priority}</span>
                    </div>
                    <p className={`text-xs truncate ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{nextPendingTask.location}</p>
                  </div>
                  <div className="text-center text-xs text-gray-400 font-medium">Tap to view full list</div>
                </div>
              )}

              {/* Area Monitor Widget (Proactive Hazards) */}
              <div className={`w-full rounded-2xl p-4 shadow-sm border mb-4 relative overflow-hidden ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className={`font-bold text-sm flex items-center ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>
                    <Activity size={16} className="mr-2 text-primary" />
                    Area Monitor
                  </h3>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center ${hazardAlert ? 'bg-red-100 text-red-600 animate-pulse' : monitorError ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-600'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full mr-1 ${hazardAlert ? 'bg-red-600' : monitorError ? 'bg-amber-600' : 'bg-green-600'}`}></span>
                    {hazardAlert ? 'Alert Active' : monitorError ? 'Sync Delayed' : 'Live'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Crowd Metric */}
                  <div className={`p-3 rounded-xl flex items-center space-x-3 border transition-colors ${monitorSnapshot.risk === 'HIGH' || monitorSnapshot.risk === 'CRITICAL' ? 'bg-red-50 border-red-200' : (darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-100')}`}>
                    <div className={`p-2 rounded-full ${monitorSnapshot.risk === 'HIGH' || monitorSnapshot.risk === 'CRITICAL' ? 'bg-white text-red-500 shadow-sm' : (darkMode ? 'bg-gray-600 text-gray-400' : 'bg-white text-gray-400 shadow-sm')}`}>
                      <User size={18} />
                    </div>
                    <div>
                      <span className={`block text-[10px] font-bold uppercase ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Crowd</span>
                      <span className={`block font-bold text-sm ${monitorSnapshot.risk === 'HIGH' || monitorSnapshot.risk === 'CRITICAL' ? 'text-red-600' : (darkMode ? 'text-white' : 'text-gray-800')}`}>
                        {getRiskLabel(monitorSnapshot.risk)}
                      </span>
                    </div>
                  </div>

                  {/* Weather Metric */}
                  <div className={`p-3 rounded-xl flex items-center space-x-3 border transition-colors ${monitorSnapshot.weatherRisk === 'HIGH' || monitorSnapshot.weatherRisk === 'EXTREME' ? 'bg-orange-50 border-orange-200' : (darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-100')}`}>
                    <div className={`p-2 rounded-full ${monitorSnapshot.weatherRisk === 'HIGH' || monitorSnapshot.weatherRisk === 'EXTREME' ? 'bg-white text-orange-500 shadow-sm' : (darkMode ? 'bg-gray-600 text-gray-400' : 'bg-white text-gray-400 shadow-sm')}`}>
                      <Thermometer size={18} />
                    </div>
                    <div>
                      <span className={`block text-[10px] font-bold uppercase ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Temp</span>
                      <span className={`block font-bold text-sm ${monitorSnapshot.weatherRisk === 'HIGH' || monitorSnapshot.weatherRisk === 'EXTREME' ? 'text-orange-600' : (darkMode ? 'text-white' : 'text-gray-800')}`}>
                        {typeof monitorSnapshot.temperature === 'number' ? `${Math.round(monitorSnapshot.temperature)} C` : 'Live'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className={`mt-3 text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{monitorError || monitorSnapshot.summary}</div>
              </div>

              {/* Small Map for Volunteer with Tracking Indicator */}
              <div className={`w-full h-40 rounded-2xl overflow-hidden shadow-sm border relative ${darkMode ? 'border-gray-600' : 'border-gray-100'}`}>
                <MapComponent heightClass="h-full" markers={volunteerMapMarkers as any} />
                <div className={`absolute top-2 left-2 backdrop-blur-sm px-2 py-1 rounded-md flex items-center space-x-2 shadow-sm ${darkMode ? 'bg-[#3d3d3c]/80' : 'bg-white/80'}`}>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                  </span>
                  <span className={`text-[10px] font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{locationStatus === 'live' ? `Location synced${lastLocationSyncAt ? ` ${lastLocationSyncAt}` : ''}` : 'Using last known location'}</span>
                </div>
              </div>

              {/* Quick Report Button */}
              <button
                onClick={() => setShowReportScreen(true)}
                className={`w-full p-4 rounded-2xl shadow-sm border flex items-center justify-between active:scale-95 transition-transform group ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}
              >
                <div className="flex items-center space-x-4">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${darkMode ? 'bg-orange-900/30 text-orange-500' : 'bg-orange-50 text-orange-500 group-hover:bg-orange-100'}`}>
                    <AlertTriangle size={24} />
                  </div>
                  <div className="text-left">
                    <h3 className={`font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>Report Facility Issue</h3>
                    <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Broken gate, elevator, etc.</p>
                  </div>
                </div>
                <ArrowRight size={20} className="text-gray-300" />
              </button>

              {/* Quick Access Buttons */}
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => navigateToChat('volunteer')}
                  className={`p-4 rounded-2xl shadow-sm border flex flex-col items-center justify-center space-y-2 active:scale-95 transition-transform ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${darkMode ? 'bg-blue-900/30 text-blue-400' : 'bg-blue-50 text-blue-600'}`}>
                    <MessageSquare size={24} />
                  </div>
                  <span className={`font-semibold text-sm ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Team Comms</span>
                </button>
                <button
                  onClick={() => setShowKnowledgeBase(true)}
                  className={`p-4 rounded-2xl shadow-sm border flex flex-col items-center justify-center space-y-2 active:scale-95 transition-transform ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${darkMode ? 'bg-purple-900/30 text-purple-400' : 'bg-purple-50 text-purple-600'}`}>
                    <BookOpen size={24} />
                  </div>
                  <span className={`font-semibold text-sm ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Protocols</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className={`w-full rounded-2xl p-4 shadow-sm border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className={`font-bold text-sm flex items-center ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                      <Lock size={16} className="mr-2 text-primary" />
                      Ready For Next Shift
                    </h3>
                    <p className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                      Start your shift when you are ready to receive live assignments and support requests.
                    </p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${shiftEligible ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                    {shiftEligible ? 'Within Preferred Hours' : 'Outside Preferred Hours'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 mt-4">
                  <div className={`rounded-xl p-3 ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                    <div className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Total Tasks</div>
                    <div className={`mt-1 text-lg font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{liveTotalTasks}</div>
                  </div>
                  <div className={`rounded-xl p-3 ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                    <div className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Completed</div>
                    <div className={`mt-1 text-lg font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{liveCompletedTasks}</div>
                  </div>
                  <div className={`rounded-xl p-3 ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                    <div className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Active</div>
                    <div className={`mt-1 text-lg font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{liveActiveTasks}</div>
                  </div>
                </div>
              </div>

              <div className={`w-full rounded-2xl p-4 shadow-sm border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className={`font-bold text-sm flex items-center ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>
                    <Activity size={16} className="mr-2 text-primary" />
                    Coverage Snapshot
                  </h3>
                  <span className={`text-[10px] font-bold ${getRiskTextClass(monitorSnapshot.risk, darkMode)}`}>
                    {getRiskLabel(monitorSnapshot.risk)}
                  </span>
                </div>
                <div className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{monitorSnapshot.zoneName}</div>
                <div className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{monitorError || monitorSnapshot.summary}</div>
                {nearestSupportPoint && (
                  <div className={`mt-3 rounded-xl p-3 ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                    <div className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Nearest Support Point</div>
                    <div className={`mt-1 font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{nearestSupportPoint.name}</div>
                    <div className="text-xs text-gray-500">
                      {nearestSupportPoint.route?.minutes ? `${nearestSupportPoint.route.minutes} min away` : 'Nearby'} via {nearestSupportPoint.recommended_gate || 'nearest access gate'}
                    </div>
                  </div>
                )}
              </div>

              <div className={`w-full h-40 rounded-2xl overflow-hidden shadow-sm border relative ${darkMode ? 'border-gray-600' : 'border-gray-100'}`}>
                <MapComponent heightClass="h-full" markers={volunteerMapMarkers as any} />
                <div className={`absolute top-2 left-2 backdrop-blur-sm px-2 py-1 rounded-md flex items-center space-x-2 shadow-sm ${darkMode ? 'bg-[#3d3d3c]/80' : 'bg-white/80'}`}>
                  <MapPin size={12} className={darkMode ? 'text-blue-300' : 'text-blue-600'} />
                  <span className={`text-[10px] font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                    {locationStatus === 'live'
                      ? `Last synced${lastLocationSyncAt ? ` ${lastLocationSyncAt}` : ''}`
                      : 'Waiting for live GPS'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className={`rounded-2xl p-4 border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                  <div className="flex items-center space-x-2">
                    <AlertOctagon size={16} className="text-alert" />
                    <span className={`text-xs font-bold uppercase ${darkMode ? 'text-gray-300' : 'text-gray-500'}`}>Pending Tasks</span>
                  </div>
                  <div className={`mt-3 text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{pendingTaskCount}</div>
                  <div className="text-xs text-gray-500 mt-1">Waiting for your next shift</div>
                </div>
                <div className={`rounded-2xl p-4 border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                  <div className="flex items-center space-x-2">
                    <Wind size={16} className="text-orange-500" />
                    <span className={`text-xs font-bold uppercase ${darkMode ? 'text-gray-300' : 'text-gray-500'}`}>Weather</span>
                  </div>
                  <div className={`mt-3 text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                        {typeof monitorSnapshot.temperature === 'number' ? `${Math.round(monitorSnapshot.temperature)} C` : 'Live'}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">{monitorSnapshot.weatherRisk} risk</div>
                </div>
              </div>

              <button
                onClick={toggleShiftStatus}
                className="w-full bg-primary text-white py-4 rounded-2xl font-bold shadow-lg hover:bg-yellow-600 transition-colors flex items-center justify-center space-x-2"
              >
                <Play size={18} fill="currentColor" />
                <span>{shiftEligible ? 'Start Shift' : 'Start Shift Anyway'}</span>
              </button>
            </div>
          )}
        </div>

        {/* EMERGENCY ALERT POPUP (Enhanced for Health-Driven Dispatch v4) */}
        {emergencyAlert.show && isOnDuty && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-red-900/90 backdrop-blur-sm animate-in zoom-in duration-300">
            <div className={`w-[85%] rounded-3xl p-6 shadow-2xl text-center relative overflow-hidden ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
              <div className="absolute top-0 left-0 w-full h-2 bg-alert animate-pulse"></div>
              <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                <Siren size={40} className="text-alert" />
              </div>
              <h2 className={`text-2xl font-bold mb-2 ${darkMode ? 'text-white' : 'text-gray-900'}`}>Emergency Alert</h2>
              <p className={`mb-4 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>High priority incident reported near your location. Immediate assistance required.</p>

              <div className={`p-4 rounded-xl mb-4 text-left border ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-200'}`}>
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs font-bold text-gray-500">TYPE</span>
                  <span className="text-xs font-bold text-alert">HIGH PRIORITY</span>
                </div>
                <p className={`font-bold text-lg mb-1 ${darkMode ? 'text-white' : 'text-gray-800'}`}>{emergencyAlert.task?.type}</p>
                <p className={`text-sm flex items-center ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                  <MapPin size={14} className="mr-1" />
                  {emergencyAlert.task?.location}
                </p>
                {emergencyAlert.task?.pilgrimName && (
                  <p className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Pilgrim: {emergencyAlert.task.pilgrimName}</p>
                )}
              </div>

              {/* Health-Specific Data (v4 IoT) */}
              {emergencyAlert.task?.pilgrimHealthRisk && (
                <div className={`p-3 rounded-xl mb-4 border-l-4 border-red-500 text-left ${darkMode ? 'bg-red-900/30' : 'bg-red-50'}`}>
                  <div className="flex items-center space-x-2 mb-2 [&>span:nth-of-type(2)]:hidden">
                    <Heart size={16} className="text-red-500" fill="currentColor" />
                    <span className={`text-xs font-bold uppercase ${darkMode ? 'text-red-300' : 'text-red-600'}`}>Health Emergency - IoT Detected</span>
                    <span className={`text-xs font-bold uppercase ${darkMode ? 'text-red-300' : 'text-red-600'}`}>ÃƒÆ’Ã‚Â°Ãƒâ€¦Ã‚Â¸Ãƒâ€šÃ‚ÂÃƒâ€šÃ‚Â¥ Health Emergency ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â IoT Detected</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className={`text-center p-2 rounded-lg [&>p:nth-of-type(2)]:hidden ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
                      <Heart size={12} className="mx-auto text-red-500 mb-0.5" />
                      <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{emergencyHeartRate}</p>
                      <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                        {emergencyAlert.task.description?.match(/(\d+)\s*bpm/i)?.[1] || 'ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â'}
                      </p>
                      <p className="text-[9px] text-gray-400">BPM</p>
                    </div>
                    <div className={`text-center p-2 rounded-lg [&>p:nth-of-type(2)]:hidden [&>p:nth-of-type(3)]:hidden ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
                      <Thermometer size={12} className="mx-auto text-orange-500 mb-0.5" />
                      <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{`${emergencyTemperature}\u00b0C`}</p>
                      <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{emergencyTemperature}°C</p>
                      <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                        {emergencyAlert.task.description?.match(/(\d+\.?\d*)ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â°C/)?.[1] || 'ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â'}ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â°
                      </p>
                      <p className="text-[9px] text-gray-400">TEMP</p>
                    </div>
                    <div className={`text-center p-2 rounded-lg ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
                      <Activity size={12} className="mx-auto text-blue-500 mb-0.5" />
                      <p className={`text-sm font-bold text-red-500`}>HIGH</p>
                      <p className="text-[9px] text-gray-400">RISK</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Dispatch Intelligence */}
              {emergencyAlert.task?.distance && (
                <div className={`flex items-center justify-between p-2 rounded-lg mb-4 [&>span:nth-of-type(3)]:hidden [&>span:nth-of-type(4)]:hidden ${darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'}`}>
                  <span className="text-xs">Distance: <strong>{emergencyAlert.task.distance}m</strong></span>
                  <span className="text-xs">ETA: <strong>{Math.ceil(emergencyAlert.task.etaSeconds / 60)} min</strong></span>
                  <span>ÃƒÆ’Ã‚Â°Ãƒâ€¦Ã‚Â¸ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒâ€šÃ‚Â Distance: <strong>{emergencyAlert.task.distance}m</strong></span>
                  <span>ÃƒÆ’Ã‚Â¢Ãƒâ€šÃ‚ÂÃƒâ€šÃ‚Â± ETA: <strong>{Math.ceil(emergencyAlert.task.etaSeconds / 60)} min</strong></span>
                </div>
              )}

              <button
                onClick={acknowledgeEmergency}
                className="w-full bg-alert text-white py-4 rounded-xl font-bold shadow-lg shadow-red-300 active:scale-95 transition-transform"
              >
                ACKNOWLEDGE & VIEW
              </button>
            </div>
          </div>
        )}

        {/* 4. TASK DETAIL MODAL */}
        {selectedTask && (
          <div className="absolute inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className={`w-full sm:w-[85%] sm:max-w-xs rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-10 sm:zoom-in-95 duration-200 pb-8 sm:pb-6 ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
              {(() => {
                const type = (selectedTask.type || '').toString().toUpperCase();
                const isMissing = type === 'MISSING_PERSON' || type.includes('MISSING');
                const coords = isMissing && missingReport?.last_seen_lat != null && missingReport?.last_seen_lng != null
                  ? { lat: Number(missingReport.last_seen_lat), lng: Number(missingReport.last_seen_lng) }
                  : selectedTask.mapCoords;

                return (
                  <>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${selectedTask.priority === 'HIGH' ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-500'}`}> 
                          {selectedTask.priority} PRIORITY
                        </span>
                        <h2 className={`text-xl font-bold mt-1 ${darkMode ? 'text-white' : 'text-gray-800'}`}>{selectedTask.type}</h2>
                      </div>
                      <button onClick={() => setSelectedTask(null)} className={`p-1 rounded-full ${darkMode ? 'bg-gray-700' : 'bg-gray-100'}`}>
                        <X size={20} className="text-gray-500" />
                      </button>
                    </div>

                    <div className={`h-32 w-full rounded-2xl overflow-hidden mb-4 relative border ${darkMode ? 'border-gray-600' : 'border-gray-100'}`}>
                      <MapComponent
                        heightClass="h-full"
                        markers={[{ id: 't-loc', type: 'target', ...coords }]}
                      />
                      <div className={`absolute bottom-2 right-2 px-2 py-1 rounded text-[10px] font-bold shadow-sm ${darkMode ? 'bg-[#3d3d3c]/90 text-white' : 'bg-white/90 text-gray-800'}`}> 
                        {Math.floor(selectedTask.etaSeconds / 60)} min away
                      </div>
                    </div>

                    <div className="mb-4">
                      <h3 className="text-xs font-bold text-gray-400 uppercase mb-1">Description</h3>
                      <p className={`text-sm leading-relaxed ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{selectedTask.description}</p>
                    </div>

                    {/* Missing Person Details */}
                    {isMissing && (
                      <div className={`rounded-xl p-3 mb-4 border ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-amber-50 border-amber-100'}`}>
                        <h3 className="text-xs font-bold text-gray-400 uppercase mb-2">Missing Person Details</h3>
                        {missingReportLoading ? (
                          <p className={`text-sm ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Loading report...</p>
                        ) : missingReportError ? (
                          <p className="text-sm text-red-500">{missingReportError}</p>
                        ) : missingReport ? (
                          <div className={`text-sm space-y-1 ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>
                            <p><span className="font-bold">Name:</span> {missingReport.missing_full_name || 'Unknown'}</p>
                            <p><span className="font-bold">Age:</span> {missingReport.age_range || 'Unknown'}</p>
                            <p><span className="font-bold">Gender:</span> {missingReport.gender || 'Unknown'}</p>
                            <p><span className="font-bold">Clothing:</span> {missingReport.clothing_description || 'Unknown'}</p>
                            <p><span className="font-bold">Last seen:</span> {missingReport.last_seen_time || 'Unknown'}</p>
                            {missingReport.zone_name && <p><span className="font-bold">Zone:</span> {missingReport.zone_name}</p>}
                            {missingReport.notes && (
                              <p className="pt-1"><span className="font-bold">Notes:</span> {missingReport.notes}</p>
                            )}
                          </div>
                        ) : (
                          <p className={`text-sm ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>No report details found.</p>
                        )}

                        {/* Quick close action (volunteer) */}
                        {selectedTask.incidentId && (
                          <button
                            onClick={() => markMissingPersonFoundAsVolunteer(selectedTask.incidentId!)}
                            className={`mt-3 w-full py-2.5 rounded-xl font-bold text-sm active:scale-95 transition-transform ${darkMode ? 'bg-amber-600 text-white' : 'bg-amber-600 text-white'}`}
                            title="Mark the missing person as found and close the incident"
                          >
                            Mark as Found
                          </button>
                        )}
                      </div>
                    )}

                    {/* Dispatch Intelligence Panel (v3) */}
                    <div className={`rounded-xl p-3 mb-4 border ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-blue-50 border-blue-100'}`}>
                      <h3 className="text-xs font-bold text-gray-400 uppercase mb-2">Dispatch Intelligence</h3>
                      <div className="flex flex-wrap gap-2">
                        {selectedTask.distance != null && (
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold flex items-center ${darkMode ? 'bg-[#3d3d3c] text-gray-300' : 'bg-white text-gray-700 shadow-sm'}`}> 
                            <MapPin size={10} className="mr-1" />{selectedTask.distance}m away
                          </span>
                        )}
                        {selectedTask.roleMatch !== undefined && (
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${selectedTask.roleMatch ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}> 
                            {selectedTask.roleMatch ? 'Role Match' : 'Cross-role'}
                          </span>
                        )}
                        {selectedTask.dispatchScore != null && (
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${darkMode ? 'bg-[#3d3d3c] text-gray-300' : 'bg-white text-gray-700 shadow-sm'}`}> 
                            Score: {selectedTask.dispatchScore}
                          </span>
                        )}
                      </div>
                      {/* Pilgrim Health Risk Badge */}
                      {selectedTask.pilgrimHealthRisk && (
                        <div className={`mt-2 flex items-center space-x-2 p-2 rounded-lg ${selectedTask.pilgrimHealthRisk === 'HIGH' ? 'bg-red-100 text-red-700' :
                          selectedTask.pilgrimHealthRisk === 'MODERATE' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'
                          }`}>
                          <Activity size={14} />
                          <span className="text-xs font-bold">Pilgrim health risk: {selectedTask.pilgrimHealthRisk}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex space-x-3">
                      <button
                        onClick={() => {
                          setSelectedTask(null);
                          navigateToChat('pilgrim');
                        }}
                        className={`p-3.5 rounded-xl font-bold transition-colors ${darkMode ? 'bg-gray-700 text-gray-200 hover:bg-gray-600' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        title="Chat with Pilgrim"
                      >
                        <MessageCircle size={24} />
                      </button>
                      <button
                        onClick={handleAcceptTask}
                        className="flex-1 bg-black text-white py-3.5 rounded-xl font-bold shadow-lg active:scale-95 transition-transform"
                      >
                        Accept Task
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* 5. END SHIFT CONFIRMATION DIALOG */}
        {showEndConfirmation && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
            <div className={`w-[85%] max-w-xs rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 duration-200 ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
              <div className="flex items-center space-x-3 mb-4">
                <div className="bg-orange-100 p-2 rounded-full">
                  <AlertTriangle className="text-orange-600" size={24} />
                </div>
                <h2 className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>End Shift?</h2>
              </div>

              <p className={`text-sm mb-6 leading-relaxed ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                You are about to clock out. Please confirm your session details below.
              </p>

              <div className={`rounded-2xl p-4 mb-6 border ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-100'}`}>
                <div className={`flex justify-between items-center mb-3 pb-3 border-b ${darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                  <span className="text-gray-500 text-xs font-bold uppercase tracking-wider">Duration</span>
                  <span className={`font-bold font-mono ${darkMode ? 'text-white' : 'text-gray-800'}`}>{summaryStats.hours}h {summaryStats.minutes}m</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 text-xs font-bold uppercase tracking-wider">Tasks Done</span>
                  <span className={`font-bold font-mono ${darkMode ? 'text-white' : 'text-gray-800'}`}>{summaryStats.tasks}</span>
                </div>
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={() => setShowEndConfirmation(false)}
                  className={`flex-1 py-3 rounded-xl font-bold transition-colors ${darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'}`}
                >
                  Cancel
                </button>
                <button
                  onClick={confirmEndShift}
                  className="flex-1 py-3 rounded-xl font-bold text-white bg-alert shadow-lg shadow-red-200 active:scale-95 transition-transform"
                >
                  End Shift
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`flex flex-col h-full relative ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
      {uiNotice && (
        <div className="absolute top-5 left-4 right-4 z-[90] animate-in slide-in-from-top-6 duration-300">
          <div
            className={`rounded-2xl border px-4 py-3 shadow-lg flex items-start justify-between gap-3 ${
              uiNotice.type === 'success'
                ? (darkMode ? 'bg-green-900/30 border-green-700 text-green-200' : 'bg-green-50 border-green-100 text-green-700')
                : uiNotice.type === 'info'
                  ? (darkMode ? 'bg-amber-900/30 border-amber-700 text-amber-200' : 'bg-amber-50 border-amber-100 text-amber-700')
                  : (darkMode ? 'bg-red-900/30 border-red-700 text-red-200' : 'bg-red-50 border-red-100 text-red-700')
            }`}
          >
            <div className="flex items-start gap-2">
              {uiNotice.type === 'success' ? <CheckCircle size={18} className="mt-0.5" /> : <AlertTriangle size={18} className="mt-0.5" />}
              <p className="text-sm font-medium">{uiNotice.text}</p>
            </div>
            <button
              onClick={() => setUiNotice(null)}
              className={`rounded-full p-1 ${darkMode ? 'hover:bg-white/10' : 'hover:bg-black/5'}`}
              aria-label="Dismiss notice"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {renderContent()}

      {confirmDialogConfig && ConfirmDialogIcon && (
        <div className="absolute inset-0 z-[95] flex items-center justify-center bg-black/45 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-[88%] max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 duration-200 ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-full ${confirmDialogConfig.iconWrapClass}`}>
                  <ConfirmDialogIcon className={confirmDialogConfig.iconClass} size={22} />
                </div>
                <h2 className={`text-xl font-bold leading-tight ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                  {confirmDialogConfig.title}
                </h2>
              </div>
              <button
                onClick={closeConfirmDialog}
                disabled={confirmDialogBusy}
                className={`rounded-full p-1 transition-colors ${darkMode ? 'hover:bg-white/10 disabled:hover:bg-transparent' : 'hover:bg-black/5 disabled:hover:bg-transparent'}`}
                aria-label="Close confirmation"
              >
                <X size={18} className={darkMode ? 'text-gray-300' : 'text-gray-500'} />
              </button>
            </div>

            <p className={`text-sm leading-relaxed mb-6 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
              {confirmDialogConfig.message}
            </p>

            <div className="flex space-x-3">
              <button
                onClick={closeConfirmDialog}
                disabled={confirmDialogBusy}
                className={`flex-1 py-3 rounded-xl font-bold transition-colors ${darkMode ? 'bg-gray-700 text-gray-300 disabled:text-gray-500' : 'bg-gray-100 text-gray-600 disabled:text-gray-400'}`}
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmDialog()}
                disabled={confirmDialogBusy}
                className={`flex-1 py-3 rounded-xl font-bold active:scale-95 transition-transform disabled:opacity-70 disabled:active:scale-100 ${confirmDialogConfig.confirmClass}`}
              >
                {confirmDialogBusy ? 'Working...' : confirmDialogConfig.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab !== 'settings' && (
        <BottomNavigation items={navItems} activeTab={activeTab} onTabChange={setActiveTab} />
      )}
    </div>
  );
};
