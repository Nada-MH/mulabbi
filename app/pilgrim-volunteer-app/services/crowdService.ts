import * as api from './apiService';
import { CrowdData, Zone } from '../types/crowd';

let zoneCache: Zone[] = [];

export const fetchCrowdData = async (): Promise<CrowdData[]> => {
    const result = await api.getCrowdStatus();
    zoneCache = result.zones || [];

    return (result.data || []).map((item: any) => ({
        zoneId: item.zoneId,
        count: item.count,
        capacity: item.capacity,
        density: item.density,
        riskLevel: item.riskLevel,
        lastUpdated: new Date(item.lastUpdated),
        trend: item.trend,
        estimatedTime: item.estimatedTime,
        accessGates: item.accessGates || [],
    }));
};

export const getZones = (): Zone[] => zoneCache;
