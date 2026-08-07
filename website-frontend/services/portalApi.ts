import { AlertsResponse, AuditEvent, DashboardResponse, Incident, PortalSessionUser, RecoverySnapshot, RecoveryStatus, ReportsResponse, Resource, SecuritySettings, SystemUser, UserRole } from '../types';

const API_BASE = (((import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_API_BASE) || 'http://127.0.0.1:3100').replace(/\/$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!response.ok) {
    let message = 'Request failed.';
    try {
      const data = await response.json();
      message = data?.error || message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

function normalizeUserPayload(payload: Partial<SystemUser>) {
  const role =
    payload.role === 'Admin'
      ? 'ADMIN'
      : payload.role === 'Volunteer'
        ? 'VOLUNTEER'
        : 'MOHU';

  const status = payload.status === 'Inactive' ? 'INACTIVE' : 'ACTIVE';

  return {
    name: payload.name,
    email: payload.email,
    role,
    status,
    authType: payload.authType,
    badgeId: payload.badgeId,
    department: payload.department,
    phone: payload.phone,
    location: payload.location,
  };
}

export const portalApi = {
  login(email: string, password: string, role: UserRole) {
    return request<{ user: PortalSessionUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, role }),
    });
  },

  changePassword(email: string, currentPassword: string, newPassword: string) {
    return request<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ email, currentPassword, newPassword }),
    });
  },

  getDashboard() {
    return request<DashboardResponse>('/mohu/dashboard');
  },

  getAlerts() {
    return request<AlertsResponse>('/mohu/alerts');
  },

  broadcastAlert(alertId: string) {
    return request<{ message: string }>(`/mohu/alerts/${alertId}/broadcast`, {
      method: 'POST',
    });
  },

  getMapData() {
    return request<{ incidents: Incident[]; resources: Resource[] }>('/mohu/map');
  },

  dispatchIncident(incidentId: string, volunteerId?: string) {
    return request<{ message: string; volunteerId: string; volunteerName: string }>(`/mohu/incidents/${incidentId}/dispatch`, {
      method: 'POST',
      body: JSON.stringify(volunteerId ? { volunteerId } : {}),
    });
  },

  getReports(filters?: { search?: string; status?: string; type?: string; zone?: string; severity?: string }) {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
    if (filters?.type && filters.type !== 'ALL') params.set('type', filters.type);
    if (filters?.zone && filters.zone !== 'ALL') params.set('zone', filters.zone);
    if (filters?.severity && filters.severity !== 'ALL') params.set('severity', filters.severity);
    const query = params.toString();
    return request<ReportsResponse>(`/mohu/reports${query ? `?${query}` : ''}`);
  },

  async exportReportsCsv(filters?: { search?: string; status?: string; type?: string; zone?: string; severity?: string }) {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
    if (filters?.type && filters.type !== 'ALL') params.set('type', filters.type);
    if (filters?.zone && filters.zone !== 'ALL') params.set('zone', filters.zone);
    if (filters?.severity && filters.severity !== 'ALL') params.set('severity', filters.severity);
    const query = params.toString();
    const response = await fetch(`${API_BASE}/mohu/reports/export.csv${query ? `?${query}` : ''}`);
    if (!response.ok) {
      throw new Error('Could not export incident records.');
    }
    return response.text();
  },

  createIncident(payload: { title: string; description: string; type: string; zoneId: string; priority: number }) {
    return request<{ message: string; incidentId: string }>('/mohu/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAdminUsers() {
    return request<{ users: SystemUser[] }>('/admin/users');
  },

  createAdminUser(payload: Partial<SystemUser>) {
    return request<{ user: SystemUser; tempPassword?: string | null }>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(normalizeUserPayload(payload)),
    });
  },

  updateAdminUser(id: string, payload: Partial<SystemUser>) {
    return request<{ user: SystemUser; tempPassword?: string | null }>(`/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(normalizeUserPayload(payload)),
    });
  },

  resetLocalCredentials(id: string) {
    return request<{ message: string; tempPassword: string }>(`/admin/users/${id}/reset-credentials`, {
      method: 'POST',
    });
  },

  getSecuritySettings() {
    return request<{ settings: SecuritySettings; auditEvents: AuditEvent[] }>('/admin/security');
  },

  saveSecuritySettings(payload: SecuritySettings) {
    return request<{ message: string }>('/admin/security', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getRecoveryData() {
    return request<{ replication: RecoveryStatus; snapshots: RecoverySnapshot[]; auditEvents: AuditEvent[] }>('/admin/recovery');
  },

  createRecoverySnapshot() {
    return request<{ message: string; snapshotId: string }>('/admin/recovery/create', {
      method: 'POST',
    });
  },

  syncOperationalData() {
    return request<{ message: string; syncStatus?: RecoveryStatus }>('/admin/recovery/sync', {
      method: 'POST',
    });
  },

  restoreRecoverySnapshot(snapshotId: string) {
    return request<{ message: string }>(`/admin/recovery/${snapshotId}/restore`, {
      method: 'POST',
    });
  },
};
