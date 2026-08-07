import { CrowdRiskLevel } from '../types/crowd';

export const calculateOccupancyPercentage = (count: number, capacity: number): number => {
    if (capacity === 0) return 0;
    return Math.min(100, Math.max(0, (count / capacity) * 100));
};

export const evaluateRiskLevel = (occupancyPercentage: number): CrowdRiskLevel => {
    if (occupancyPercentage >= 100) return CrowdRiskLevel.CRITICAL;
    if (occupancyPercentage >= 90) return CrowdRiskLevel.HIGH;
    if (occupancyPercentage >= 70) return CrowdRiskLevel.MEDIUM;
    return CrowdRiskLevel.LOW;
};

export const getRiskColor = (level: CrowdRiskLevel): string => {
    switch (level) {
        case CrowdRiskLevel.LOW: return '#10B981'; // Bright Green (Emerald-500)
        case CrowdRiskLevel.MEDIUM: return '#F59E0B'; // Bright Amber/Yellow (Amber-500)
        case CrowdRiskLevel.HIGH: return '#EF4444'; // Bright Red (Red-500)
        case CrowdRiskLevel.CRITICAL: return '#DC2626'; // Darker Red (Red-600)
        default: return '#9CA3AF'; // Grey
    }
};
