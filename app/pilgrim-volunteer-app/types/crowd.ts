export type ZoneId = 'mataf_ground' | 'mataf_first' | 'mataf_roof' | 'masaa_ground' | 'masaa_first' | 'masaa_second' | 'masaa_roof';

export enum CrowdRiskLevel {
    LOW = 'LOW',         // < 70% capacity
    MEDIUM = 'MEDIUM',   // 70-90% capacity
    HIGH = 'HIGH',       // > 90% capacity
    CRITICAL = 'CRITICAL' // > 100% capacity
}

export interface CrowdData {
    zoneId: ZoneId;
    count: number;
    capacity: number;
    density: number; // people per sq meter (if area known) or percentage
    riskLevel: CrowdRiskLevel;
    lastUpdated: Date;
    trend: 'increasing' | 'decreasing' | 'stable';
    estimatedTime?: number; // Estimated minutes to complete Tawaf/Sai
    accessGates?: string[]; // Recommended gates
}

export interface Zone {
    id: ZoneId;
    type: 'MATAF' | 'MASAA' | 'OTHER';
    label: string; // e.g. "Ground Floor"
    nameEn: string;
    nameAr: string;
    totalCapacity: number;
    areaSqMeters?: number;
}
