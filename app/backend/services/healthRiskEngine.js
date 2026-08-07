/**
 * Health Risk Engine — Mulabbi Platform v3
 * Port of the Python Health Risk Model + IoT Ingestion to JavaScript.
 * 
 * Calculates a pilgrim's health risk using weighted vitals:
 *   health_score = w_hr * HR_norm + w_temp * Temp_norm + w_chronic * Chronic
 * 
 * Risk Levels:
 *   1 (Low)      — score < alpha1
 *   2 (Moderate)  — alpha1 <= score < alpha2
 *   3 (High)      — score >= alpha2
 */

// ============================================
// Optimized weights (from Python training script)
// ============================================
const WEIGHTS = {
    hr: 0.29,
    temp: 0.31,
    chronic: 0.41,
};

const THRESHOLDS = {
    alpha1: 0.3,   // Below → Risk 1 (Low)
    alpha2: 0.7,   // Above → Risk 3 (High)
};

// ============================================
// Physiological ranges for normalization
// ============================================
const VITAL_RANGES = {
    heart_rate: { min: 40, max: 180 },    // BPM
    temperature: { min: 35.0, max: 42.0 }, // Celsius
};

const RISK_LABELS = {
    1: 'LOW',
    2: 'MODERATE',
    3: 'HIGH',
};

// ============================================
// Normalization (IoT Ingestion port)
// ============================================

/**
 * Min-Max normalize a value to [0, 1] range.
 */
function normalize(value, min, max) {
    const normalized = (value - min) / (max - min);
    return Math.max(0.0, Math.min(1.0, normalized));
}

/**
 * Normalize raw vital signs from sensors/manual input.
 * @param {number} heartRate - Raw heart rate in BPM (40-180)
 * @param {number} temperature - Raw body temperature in °C (35-42)
 * @returns {{ hrNorm: number, tempNorm: number }}
 */
function normalizeVitals(heartRate, temperature) {
    return {
        hrNorm: normalize(heartRate, VITAL_RANGES.heart_rate.min, VITAL_RANGES.heart_rate.max),
        tempNorm: normalize(temperature, VITAL_RANGES.temperature.min, VITAL_RANGES.temperature.max),
    };
}

// ============================================
// Health Score Computation
// ============================================

/**
 * Compute weighted health score from normalized inputs.
 * @param {number} hrNorm - Normalized heart rate [0, 1]
 * @param {number} tempNorm - Normalized temperature [0, 1]
 * @param {number} hasChronic - 0 or 1
 * @returns {number} Health score [0, 1]
 */
function computeScore(hrNorm, tempNorm, hasChronic) {
    const hr = Math.max(0.0, Math.min(1.0, hrNorm));
    const temp = Math.max(0.0, Math.min(1.0, tempNorm));
    const chronic = hasChronic >= 1 ? 1 : 0;

    return (WEIGHTS.hr * hr) + (WEIGHTS.temp * temp) + (WEIGHTS.chronic * chronic);
}

/**
 * Map health score to risk level.
 * @param {number} score
 * @returns {number} 1, 2, or 3
 */
function mapToRiskLevel(score) {
    if (score < THRESHOLDS.alpha1) return 1;
    if (score < THRESHOLDS.alpha2) return 2;
    return 3;
}

/**
 * Full health risk calculation from raw vital signs.
 * This is the main entry point for the health risk engine.
 * 
 * @param {number} heartRate - Raw heart rate in BPM
 * @param {number} temperature - Raw body temperature in °C
 * @param {boolean|number} hasChronic - Whether the pilgrim has chronic conditions
 * @returns {{ healthScore: number, riskLevel: number, riskLabel: string, normalized: { hr: number, temp: number } }}
 */
function calculateRisk(heartRate, temperature, hasChronic) {
    const { hrNorm, tempNorm } = normalizeVitals(heartRate, temperature);
    let score = computeScore(hrNorm, tempNorm, hasChronic ? 1 : 0);

    // FIX: The original ML model's MinMax scaler normalized low vitals to 0.0 (Low Risk).
    // We add clinical overrides to immediately trigger SOS on critical lows/highs.
    if (heartRate < 50 || temperature < 35.5 || heartRate > 150 || temperature > 39.5) {
        score = Math.max(score, 0.85); // Forces Risk Level 3 (High)
    }

    const riskLevel = mapToRiskLevel(score);

    return {
        healthScore: Math.round(score * 10000) / 10000,
        riskLevel,
        riskLabel: RISK_LABELS[riskLevel],
        normalized: {
            hr: Math.round(hrNorm * 100) / 100,
            temp: Math.round(tempNorm * 100) / 100,
        }
    };
}

/**
 * Get contextual advice based on risk level.
 */
function getRiskAdvice(riskLevel) {
    switch (riskLevel) {
        case 1:
            return 'Your health indicators look normal. Stay hydrated and continue with your pilgrimage.';
        case 2:
            return 'Some indicators are elevated. Take a break, drink water, and rest in shade. Monitor again in 30 minutes.';
        case 3:
            return 'Your health indicators show high risk. Please seek medical assistance immediately or use the SOS feature.';
        default:
            return 'Unable to assess risk. Please consult a medical professional.';
    }
}

module.exports = {
    calculateRisk,
    normalizeVitals,
    computeScore,
    mapToRiskLevel,
    getRiskAdvice,
    VITAL_RANGES,
    RISK_LABELS,
};
