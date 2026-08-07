
export type IncidentType = 'SOS' | 'Health' | 'Lost' | 'Crowd';
export type IncidentStatus = 'New' | 'Assigned' | 'Resolved' | 'Critical';
export type ResourceType = 'Volunteer' | 'Ambulance' | 'Security' | 'Logistics';
export type UserRole = 'ADMIN' | 'MOHU';

export interface Coordinates {
  x: number; // Percentage 0-100
  y: number; // Percentage 0-100
}

export interface Pilgrim {
  id: string;
  name: string;
  nationality: string;
  age: number;
  gender: 'Male' | 'Female';
  medicalHistory: string[];
  vitals?: {
    heartRate: number;
    bp: string;
    temp: number;
  };
}

export interface Incident {
  id: string;
  reference?: string;
  title: string;
  type: IncidentType;
  status: IncidentStatus;
  location: Coordinates;
  zoneId?: string | null;
  locationName: string;
  timeReported: string; // ISO string
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  description: string;
  pilgrim?: Pilgrim;
  assignedResourceId?: string;
  assignedResourceName?: string;
}

export interface Resource {
  id: string;
  name: string;
  type: ResourceType;
  specialty?: string;
  status: 'Available' | 'Busy' | 'Offline';
  location: Coordinates;
  distance?: string; // Calculated field for UI
  latitude?: number | null;
  longitude?: number | null;
}

export interface Alert {
  id: string;
  zone: string;
  primaryIncidentId?: string;
  riskScore: number; // 0-100
  trend: 'Up' | 'Down' | 'Stable';
  time: string;
  message: string;
  coordinates: Coordinates;
  zoneId?: string | null;
  incidentCount?: number;
}

export interface SystemUser {
  id: string;
  name: string;
  role: 'Admin' | 'MoHU Staff' | 'Volunteer';
  email: string;
  status: 'Active' | 'Inactive';
  lastLogin: string;
  authType: 'NAFATH' | 'LOCAL';
  // Detailed Profile Fields
  badgeId?: string;
  department?: string;
  phone?: string;
  location?: string;
}

export interface PortalSessionUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  displayRole: string;
  department: string;
  location: string;
  authType: 'NAFATH' | 'LOCAL';
  mustResetPassword: boolean;
}

export interface DashboardSummary {
  crowdLevel: string;
  activeIncidents: number;
  activeVolunteers: number;
  pilgrims: number;
  avgResponse: string;
  resourceUtilization: string;
}

export interface DashboardResponse {
  summary: DashboardSummary;
  crowdTrend: Array<{ name: string; load: number }>;
  incidents: Incident[];
  alerts: Alert[];
  resources: Resource[];
}

export interface AlertsResponse {
  total: number;
  criticalCount: number;
  alerts: Alert[];
}

export interface ReportsResponse {
  incidents: Incident[];
  summary: {
    total: number;
    critical: number;
    assigned: number;
    resolved: number;
    medical: number;
  };
  zones: Array<{ id: string; name: string }>;
}

export interface AuditEvent {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  time: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  actor: string;
  summary: string;
}

export interface SecuritySettings {
  minPasswordLength: number;
  passwordExpirationDays: number;
  nafathMandatory: boolean;
  sessionTimeout: number;
  maxLoginAttempts: number;
  lockoutDuration: number;
  requireSpecialChars: boolean;
  ipWhitelist: string;
  lastUpdatedAt?: string | null;
}

export interface RecoveryStatus {
  primaryNode: string;
  replicationLag: string;
  replicationLagLabel: string;
  disasterRecoverySite: string;
  snapshotCount?: number;
  latestSnapshotAt?: string | null;
  restoreCount?: number;
  syncMode?: string;
  lastSyncAt?: string | null;
  lastSyncResult?: string;
  lastSyncError?: string | null;
}

export interface RecoverySnapshot {
  id: string;
  time: string;
  size: string;
  status: 'SECURE' | 'WARNING' | 'FAILED';
  restoredAt?: string | null;
}
