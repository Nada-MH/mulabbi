export enum UserRole {
  PILGRIM = 'PILGRIM',
  VOLUNTEER = 'VOLUNTEER'
}

export enum ShiftType {
  DAY = 'DAY', // 06:00 - 18:00
  NIGHT = 'NIGHT' // 18:00 - 06:00
}

export interface NavItem {
  id: string;
  label: string;
  icon: any; 
}

export interface Task {
  id: string;
  type: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  location: string;
  etaSeconds: number;
  status: 'PENDING' | 'ACCEPTED' | 'COMPLETED';
}

export interface UserProfile {
  name: string;
  id: string;
  role: UserRole;
  phone?: string;
  bloodType?: string;
  allergies?: string[];
  languages?: string[];
  preferredShift?: ShiftType;
}

export interface Alert {
  id: string;
  type: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  message: string;
  advice?: string;
  timestamp: string;
  read: boolean;
}