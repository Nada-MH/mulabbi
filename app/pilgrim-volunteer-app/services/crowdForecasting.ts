import * as api from './apiService';
import { ZoneId } from '../types/crowd';

export interface DataPoint {
    time: string;
    timestamp: number;
    value: number;
    label?: string;
}

export interface CrowdForecast {
    zoneId: ZoneId;
    currentDensity: number;
    trend: 'increasing' | 'decreasing' | 'stable';
    history: DataPoint[];
    forecast: DataPoint[];
    peakTime: string;
    weather?: {
        tempC: number;
        feelsLikeC: number;
        humidity: number;
        windKph: number;
        risk: string;
        summary: string;
    };
    recommendation?: string;
}

export const getCrowdForecast = async (zoneId: ZoneId): Promise<CrowdForecast> => {
    const result = await api.getCrowdForecast(zoneId);
    return result;
};
