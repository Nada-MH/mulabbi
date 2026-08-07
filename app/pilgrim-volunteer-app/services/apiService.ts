// Mulabbi Platform v3 — Frontend API Service
// Centralized API client with JWT token management

import { io, Socket } from 'socket.io-client';

const API_BASE = '/api';
const SOCKET_URL = window.location.origin.replace('5173', '3001').replace('3000', '3001');

let socket: Socket | null = null;

export function getSocket(): Socket {
    if (!socket) {
        const token = getToken();
        socket = io(SOCKET_URL, {
            auth: { token },
            transports: ['websocket'],
            autoConnect: true
        });

        socket.on('connect', () => {
            console.log('✅ Socket connected:', socket?.id);
        });

        socket.on('connect_error', (err) => {
            console.error('❌ Socket connection error:', err);
        });
    }
    return socket;
}

// Token management
function getToken(): string | null {
    return localStorage.getItem('mulabbi_token');
}

function setToken(token: string): void {
    localStorage.setItem('mulabbi_token', token);
}

function clearToken(): void {
    localStorage.removeItem('mulabbi_token');
    localStorage.removeItem('mulabbi_user');
}

function getStoredUser(): any | null {
    const user = localStorage.getItem('mulabbi_user');
    return user ? JSON.parse(user) : null;
}

function setStoredUser(user: any): void {
    localStorage.setItem('mulabbi_user', JSON.stringify(user));
}

// Generic fetch wrapper
async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<any> {
    const token = getToken();
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
    });

    const text = await res.text();
    let data;
    try {
        data = text ? JSON.parse(text) : {};
    } catch (e) {
        if (!res.ok) {
            throw new Error(`API Error: ${res.status} - ${text.substring(0, 100)}`);
        }
        data = {};
    }

    if (!res.ok) {
        const error: any = new Error(data.error || `API Error: ${res.status} - ${text.substring(0, 100)}`);
        error.status = res.status;
        error.fields = data.fields || null;
        throw error;
    }

    return data;
}

// ============== Auth API ==============

export async function signup(payload: {
    email?: string;
    national_id?: string;
    password: string;
    full_name: string;
    phone?: string;
    role: 'PILGRIM' | 'VOLUNTEER';
    city?: string;
    date_of_birth?: string;
    blood_type?: string;
    volunteer_type?: string;
}): Promise<any> {
    const data = await apiFetch('/auth/signup', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    setToken(data.token);
    setStoredUser(data.user);
    return data;
}

export async function login(credentials: {
    email?: string;
    national_id?: string;
    password: string;
}): Promise<any> {
    const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
    });
    setToken(data.token);
    setStoredUser(data.user);
    return data;
}

export async function getProfile(): Promise<any> {
    const data = await apiFetch('/auth/me');
    if (data?.user) {
        setStoredUser(data.user);
    }
    return data;
}

export async function updateProfile(payload: {
    full_name?: string;
    phone?: string;
    city?: string;
    date_of_birth?: string;
    blood_type?: string;
    allergies?: string[];
    languages?: string[];
    chronic_conditions?: string[];
    emergency_contact_name?: string;
    emergency_contact_phone?: string;
    volunteer_type?: string;
    preferred_shift?: 'DAY' | 'NIGHT';
}): Promise<any> {
    const data = await apiFetch('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
    });

    if (data?.user) {
        setStoredUser(data.user);
    }

    return data;
}

export function logout(): void {
    clearToken();
}

export function isAuthenticated(): boolean {
    return !!getToken();
}

export { getToken, getStoredUser };

// ============== Incidents API ==============

export async function createIncident(payload: {
    type: 'SOS' | 'MEDICAL' | 'LOST_PERSON' | 'NAVIGATION' | 'HAZARD' | 'GENERAL' | 'NON_URGENT' | 'MISSING_PERSON' | string;
    title?: string;
    description?: string;
    latitude: number;
    longitude: number;
}): Promise<any> {
    return apiFetch('/incidents', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function createVolunteerIncident(payload: {
    type: string;
    title?: string;
    description?: string;
    latitude: number;
    longitude: number;
    severity?: string;
}): Promise<any> {
    return apiFetch('/incidents/volunteer', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function getIncidentFeed(params?: {
    zone_id?: string;
    status?: string;
    limit?: number;
}): Promise<any> {
    const q = new URLSearchParams();
    if (params?.zone_id) q.set('zone_id', params.zone_id);
    if (params?.status) q.set('status', params.status);
    if (params?.limit) q.set('limit', String(params.limit));
    return apiFetch(`/incidents/feed?${q.toString()}`);
}

// ============== Missing Persons API ==============

export async function reportMissingPerson(payload: {
    missing_full_name?: string;
    age_range?: string;
    gender?: string;
    clothing_description?: string;
    last_seen_time?: string;
    notes?: string;
    last_seen_lat: number;
    last_seen_lng: number;
}): Promise<any> {
    return apiFetch('/missing-persons', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function getMissingPersonReport(incidentId: string): Promise<any> {
    return apiFetch(`/missing-persons/${incidentId}`);
}

export async function markMissingPersonFound(incidentId: string, payload?: { found_lat?: number; found_lng?: number }): Promise<any> {
    return apiFetch(`/missing-persons/${incidentId}/found`, {
        method: 'PATCH',
        body: JSON.stringify(payload || {}),
    });
}

export async function getMyIncidents(): Promise<any> {
    return apiFetch('/incidents/my');
}

export async function getIncident(id: string): Promise<any> {
    return apiFetch(`/incidents/${id}`);
}

export async function updateIncidentStatus(id: string, status: string): Promise<any> {
    return apiFetch(`/incidents/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
    });
}

// ============== Volunteer API ==============

export async function getVolunteerProfile(): Promise<any> {
    return apiFetch('/volunteers/me');
}

export async function updateVolunteerStatus(status: 'ON_DUTY' | 'OFF_DUTY' | 'BUSY'): Promise<any> {
    return apiFetch('/volunteers/status', {
        method: 'PATCH',
        body: JSON.stringify({ status }),
    });
}

export async function updateVolunteerLocation(latitude: number, longitude: number): Promise<any> {
    return apiFetch('/volunteers/location', {
        method: 'PATCH',
        body: JSON.stringify({ latitude, longitude }),
    });
}

// ============== Tasks API ==============

export async function getMyTasks(): Promise<any> {
    return apiFetch('/tasks/my');
}

export async function acceptTask(taskId: string): Promise<any> {
    return apiFetch(`/tasks/${taskId}/accept`, { method: 'PATCH' });
}


export async function rejectTask(taskId: string, reason?: string): Promise<any> {
    return apiFetch(`/tasks/${taskId}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
    });
}

export async function updateTaskStatus(taskId: string, status: string): Promise<any> {
    return apiFetch(`/tasks/${taskId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
    });
}

export async function submitTreatmentReport(taskId: string, report: {
    treatment_type?: string;
    description: string;
    supplies_used?: string[];
    pilgrim_condition_after?: string;
}): Promise<any> {
    return apiFetch(`/tasks/${taskId}/report`, {
        method: 'POST',
        body: JSON.stringify(report),
    });
}

// ============== Crowd API ==============

export async function getCrowdHeatmap(): Promise<any> {
    return apiFetch('/crowd/heatmap');
}

export async function getCrowdSummary(lat: number, lng: number): Promise<any> {
    return apiFetch(`/crowd/summary?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
}

export async function getCrowdStatus(): Promise<any> {
    return apiFetch('/crowd/status');
}

export async function getCrowdForecast(zoneId: string): Promise<any> {
    return apiFetch(`/crowd/forecast/${encodeURIComponent(zoneId)}`);
}

// ============== Facilities API ==============

export async function getFacilities(category: string = 'all'): Promise<any> {
    return apiFetch(`/facilities?category=${encodeURIComponent(category)}`);
}

export async function getNearestFacility(params: {
    lat: number;
    lng: number;
    category?: string;
    mode?: 'walking' | 'driving';
    limit?: number;
    avoidCrowd?: boolean;
    wheelchair?: boolean;
    emergency?: boolean;
}): Promise<any> {
    const q = new URLSearchParams({
        lat: String(params.lat),
        lng: String(params.lng),
        category: params.category || 'all',
        mode: params.mode || 'walking',
        limit: String(params.limit || 3),
        avoidCrowd: String(!!params.avoidCrowd),
        wheelchair: String(!!params.wheelchair),
        emergency: String(!!params.emergency),
    });
    return apiFetch(`/facilities/nearest?${q.toString()}`);
}

// ============== Ritual Progress API ==============

export async function getRitualProgress(): Promise<any> {
    return apiFetch('/rituals/progress');
}

export async function saveRitualPlan(plan: any[]): Promise<any> {
    return apiFetch('/rituals/plan', {
        method: 'POST',
        body: JSON.stringify({ plan }),
    });
}

export async function updateRitualStep(stepId: string, status: 'pending' | 'current' | 'completed'): Promise<any> {
    return apiFetch(`/rituals/items/${encodeURIComponent(stepId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
    });
}


// ============== Messages API ==============

export async function sendMessage(payload: {
    incident_id: string;
    receiver_id: string;
    message: string;
    message_type?: string;
}): Promise<any> {
    return apiFetch('/messages', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function getMessages(incidentId: string): Promise<any> {
    return apiFetch(`/messages/${incidentId}`);
}

// ============== Volunteer Team Chat API ==============

export async function getTeamChatState(channelId: string = 'volunteer-operations'): Promise<any> {
    return apiFetch(`/team-chat?channelId=${encodeURIComponent(channelId)}`);
}

export async function sendTeamChatMessage(payload: {
    channelId?: string;
    message: string;
}): Promise<any> {
    return apiFetch('/team-chat', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

// ============== Location API ==============

export async function updateLocation(latitude: number, longitude: number): Promise<any> {
    return apiFetch('/locations', {
        method: 'POST',
        body: JSON.stringify({ latitude, longitude }),
    });
}

// ============== Notifications API ==============

export async function getNotifications(): Promise<any> {
    return apiFetch('/notifications');
}

export async function markNotificationRead(id: string): Promise<any> {
    return apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
}

// ============== Health Risk API (v3) ==============

export async function submitHealthReading(payload: {
    heart_rate: number;
    temperature: number;
    has_chronic: boolean;
    latitude?: number;
    longitude?: number;
}): Promise<any> {
    return apiFetch('/health/reading', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function getCurrentHealthRisk(): Promise<any> {
    return apiFetch('/health/current');
}

export async function getHealthHistory(): Promise<any> {
    return apiFetch('/health/history');
}

export async function submitIoTReading(payload: {
    heart_rate: number;
    temperature: number;
    spo2?: number;
    steps?: number;
    battery?: number;
    device_id?: string;
    has_chronic?: boolean;
    latitude?: number;
    longitude?: number;
}): Promise<any> {
    return apiFetch('/health/iot-reading', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

// --- Active Incident (Real-Time Communication v4) ---

export async function getMyActiveIncident(): Promise<any> {
    return apiFetch('/incidents/my-active');
}

// --- Smart Visit Planner ---

export async function generateSmartPlan(payload: {
    journeyType?: 'UMRAH' | 'CONTINUE_UMRAH' | 'RAMI_DAY' | 'ZIYARAT_DAY' | 'PRAYER_RECOVERY';
    currentStage?: string;
    currentLocation?: 'hotel' | 'haram' | 'mataf' | 'masaa' | 'mina' | 'jamarat' | 'ziyarat_site' | 'on_route';
    planningStyle?: 'fast' | 'balanced' | 'gentle';
    rituals?: string[];
    preferences: string[];
    days?: number;
    planDate?: string;
    hotelName?: string;
    transportMode?: 'shuttle' | 'bus' | 'walking';
    disruption?: 'crowd' | 'heat' | 'incident' | '';
}): Promise<any> {
    return apiFetch('/planner/generate', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function replanSmartPlan(payload: {
    journeyType?: 'UMRAH' | 'CONTINUE_UMRAH' | 'RAMI_DAY' | 'ZIYARAT_DAY' | 'PRAYER_RECOVERY';
    currentStage?: string;
    currentLocation?: 'hotel' | 'haram' | 'mataf' | 'masaa' | 'mina' | 'jamarat' | 'ziyarat_site' | 'on_route';
    planningStyle?: 'fast' | 'balanced' | 'gentle';
    rituals?: string[];
    preferences: string[];
    days?: number;
    planDate?: string;
    hotelName?: string;
    transportMode?: 'shuttle' | 'bus' | 'walking';
    disruption: 'crowd' | 'heat' | 'incident';
}): Promise<any> {
    return apiFetch('/planner/replan', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}
