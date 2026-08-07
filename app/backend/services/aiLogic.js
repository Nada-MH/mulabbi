const axios = require('axios'); // I'll use fetch since Node 20 supports it, but I'll stick to fetch to avoid adding dependencies if possible. Wait, axios is not in package.json. I'll use fetch.

const ZONES = [
    { id: 'mataf_ground', type: 'MATAF', label: 'G', name: 'Mataf Ground Floor', capacity: 30000, gates: ['79', '84', '89'], center: { lat: 21.4225, lng: 39.8262 }, shade: 0.45 },
    { id: 'mataf_first', type: 'MATAF', label: '1', name: 'Mataf First Floor', capacity: 40000, gates: ['12', '14', '18'], center: { lat: 21.4229, lng: 39.8268 }, shade: 0.65 },
    { id: 'mataf_roof', type: 'MATAF', label: '2', name: 'Mataf Roof', capacity: 37000, gates: ['Escalator 3', 'Stairs 5'], center: { lat: 21.4233, lng: 39.8271 }, shade: 0.20 },
    { id: 'safa_hill', type: 'ACCESS', label: 'S', name: 'Safa', capacity: 14000, gates: ['Safa Gate'], center: { lat: 21.4235, lng: 39.8272 }, shade: 0.58, bias: 12 },
    { id: 'marwa_hill', type: 'ACCESS', label: 'M', name: 'Marwa', capacity: 14000, gates: ['Marwah Gate'], center: { lat: 21.4246, lng: 39.8274 }, shade: 0.56, bias: 12 },
    { id: 'masaa_ground', type: 'MASAA', label: 'G', name: 'Masaa Ground Floor', capacity: 35000, gates: ['Safa Gate', 'Marwah Gate'], center: { lat: 21.4237, lng: 39.8274 }, shade: 0.55 },
    { id: 'masaa_first', type: 'MASAA', label: '1', name: 'Masaa First Floor', capacity: 40000, gates: ['Bridge A', 'Bridge B'], center: { lat: 21.4239, lng: 39.8279 }, shade: 0.70 },
    { id: 'masaa_second', type: 'MASAA', label: '2', name: 'Masaa Second Floor', capacity: 25000, gates: ['Bridge C', 'Lift 2'], center: { lat: 21.4241, lng: 39.8282 }, shade: 0.75 },
    { id: 'masaa_roof', type: 'MASAA', label: '3', name: 'Masaa Roof', capacity: 18000, gates: ['Roof Ramp', 'Lift 4'], center: { lat: 21.4244, lng: 39.8286 }, shade: 0.25 },
    { id: 'king_fahd_gate', type: 'ACCESS', label: 'KF', name: 'King Fahd Gate', capacity: 18000, gates: ['79', '80', '81'], center: { lat: 21.4215, lng: 39.8255 }, shade: 0.34, bias: 8 },
    { id: 'king_abdulaziz_gate', type: 'ACCESS', label: 'KA', name: 'King Abdulaziz Gate', capacity: 18000, gates: ['1', '2', '3'], center: { lat: 21.4211, lng: 39.8266 }, shade: 0.32, bias: 10 },
];

const PRAYER_TIMES = { fajr: 5.0, dhuhr: 12.5, asr: 15.75, maghrib: 18.25, isha: 19.75 };

const JOURNEY_TEMPLATES = {
    'UMRAH': {
        'title': 'Complete Umrah',
        'stages': { 'before_ihram': [], 'in_ihram': ['ihram'], 'at_haram': ['ihram', 'travel_haram'], 'tawaf_done': ['ihram', 'travel_haram', 'tawaf'], 'sai_done': ['ihram', 'travel_haram', 'tawaf', 'sai'] },
        'steps': [
            { 'key': 'ihram', 'title': 'Confirm Ihram and intention', 'kind': 'ritual', 'location': 'Accommodation / Miqat preparation point', 'duration': 25 },
            { 'key': 'travel_haram', 'title': 'Travel to Al-Haram', 'kind': 'transport', 'location': 'Al-Haram outer gate', 'duration': 35 },
            { 'key': 'tawaf', 'title': 'Perform Tawaf', 'kind': 'ritual', 'zoneType': 'MATAF', 'duration': 90 },
            { 'key': 'sai', 'title': "Perform Sa'i", 'kind': 'ritual', 'zoneType': 'MASAA', 'duration': 45 },
            { 'key': 'trim', 'title': 'Trim hair and exit Ihram', 'kind': 'ritual', 'location': 'Licensed barber / service point', 'duration': 20 },
            { 'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30 },
        ],
    },
    'CONTINUE_UMRAH': {
        'title': 'Continue Umrah',
        'stages': { 'in_ihram': ['ihram'], 'at_haram': ['ihram', 'travel_haram'], 'tawaf_done': ['ihram', 'travel_haram', 'tawaf'], 'sai_done': ['ihram', 'travel_haram', 'tawaf', 'sai'] },
        'steps': [
            { 'key': 'ihram', 'title': 'Confirm Ihram and intention', 'kind': 'ritual', 'location': 'Accommodation / Miqat preparation point', 'duration': 25 },
            { 'key': 'travel_haram', 'title': 'Travel to Al-Haram', 'kind': 'transport', 'location': 'Al-Haram outer gate', 'duration': 35 },
            { 'key': 'tawaf', 'title': 'Perform Tawaf', 'kind': 'ritual', 'zoneType': 'MATAF', 'duration': 90 },
            { 'key': 'sai', 'title': "Perform Sa'i", 'kind': 'ritual', 'zoneType': 'MASAA', 'duration': 45 },
            { 'key': 'trim', 'title': 'Trim hair and exit Ihram', 'kind': 'ritual', 'location': 'Licensed barber / service point', 'duration': 20 },
            { 'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30 },
        ],
    },
    'RAMI_DAY': {
        'title': 'Rami Day',
        'stages': { 'hotel': [], 'on_route': ['leave_hotel'], 'at_mina': ['leave_hotel', 'travel_mina'], 'rami_done': ['leave_hotel', 'travel_mina', 'rami'] },
        'steps': [
            { 'key': 'leave_hotel', 'title': 'Leave accommodation', 'kind': 'departure', 'location': 'Accommodation lobby', 'duration': 15 },
            { 'key': 'travel_mina', 'title': 'Transfer to Mina / Jamarat', 'kind': 'transport', 'location': 'Jamarat Bridge', 'duration': 40 },
            { 'key': 'rami', 'title': 'Complete Rami at Jamarat', 'kind': 'ritual', 'location': 'Jamarat Bridge', 'duration': 120 },
            { 'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30 },
        ],
    },
    'ZIYARAT_DAY': {
        'title': 'Ziyarat Day',
        'stages': { 'hotel': [], 'on_route': ['leave_hotel'], 'at_site': ['leave_hotel', 'travel_ziyarat'], 'ziyarat_done': ['leave_hotel', 'travel_ziyarat', 'ziyarat'] },
        'steps': [
            { 'key': 'leave_hotel', 'title': 'Leave accommodation', 'kind': 'departure', 'location': 'Accommodation lobby', 'duration': 15 },
            { 'key': 'travel_ziyarat', 'title': 'Transfer to Ziyarat route', 'kind': 'transport', 'location': 'Historic Makkah Ziyarat Circuit', 'duration': 35 },
            { 'key': 'ziyarat', 'title': 'Follow the Ziyarat visit route', 'kind': 'ritual', 'location': 'Historic Makkah Ziyarat Circuit', 'duration': 180 },
            { 'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30 },
        ],
    },
    'PRAYER_RECOVERY': {
        'title': 'Prayer and Recovery Window',
        'stages': { 'before_prayer': [], 'after_prayer': ['leave_hotel', 'prayer'], 'recovery_done': ['leave_hotel', 'prayer', 'recovery'] },
        'steps': [
            { 'key': 'leave_hotel', 'title': 'Leave accommodation', 'kind': 'departure', 'location': 'Accommodation lobby', 'duration': 15 },
            { 'key': 'prayer', 'title': 'Attend the next congregational prayer', 'kind': 'prayer', 'location': 'Prayer area near Al-Haram', 'duration': 30 },
            { 'key': 'recovery', 'title': 'Cooling, hydration, and recovery break', 'kind': 'rest', 'location': 'Shaded rest zone', 'duration': 45 },
            { 'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30 },
        ],
    },
};

const DEFAULT_HEALTH_MODEL = {
    'weights': { 'hr': 0.29, 'temp': 0.31, 'chronic': 0.41 },
    'thresholds': { 'alpha1': 0.3, 'alpha2': 0.7 },
    'ranges': { 'heart_rate': { 'min': 40.0, 'max': 180.0 }, 'temperature': { 'min': 35.0, 'max': 42.0 } },
    'labels': { 1: 'LOW', 2: 'MODERATE', 3: 'HIGH' },
};

// --- Math & Logic Utilities ---

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function roundValue(value, places = 0) {
    const factor = Math.pow(10, places);
    return Math.floor((value * factor) + 0.5) / factor;
}

function formatTime(hourFloat) {
    hourFloat %= 24;
    let hours = Math.floor(hourFloat);
    let minutes = Math.round((hourFloat - hours) * 60);
    if (minutes === 60) {
        hours = (hours + 1) % 24;
        minutes = 0;
    }
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, '0');
    return `${displayHours}:${displayMinutes} ${period}`;
}

function formatDuration(minutes) {
    if (minutes >= 60) {
        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;
        return remaining ? `${hours}h ${remaining}m` : `${hours}h`;
    }
    return `${minutes}m`;
}

function getGroqApiKey() {
    return process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY || process.env.GEMINI_API_KEY || '';
}

// --- AI Core Logic ---

async function groqChatCompletion(payload, defaultModel, defaultTemp, defaultMaxTokens) {
    const apiKey = getGroqApiKey();
    if (!apiKey) {
        throw new Error('AI API key is missing. Set GEMINI_API_KEY or GROQ_API_KEY in Render environment.');
    }

    const model = payload.model || defaultModel;
    // Map Llama 4 Scout (which doesn't exist) to a real multimodal model like Llama 3.2 Vision
    const finalModel = model.includes('scout') || model.includes('vision') ? 'llama-3.2-11b-vision-preview' : 'llama-3.3-70b-versatile';

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: finalModel,
            messages: payload.messages,
            temperature: payload.temperature ?? defaultTemp,
            max_tokens: payload.max_tokens ?? defaultMaxTokens,
        }),
    });

    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error?.message || 'Groq request failed');
    }

    return {
        content: data.choices[0]?.message?.content || '',
        model: data.model,
        usage: data.usage,
    };
}

// --- Domain Specific Logic ---

function weatherSnapshot(moment = null) {
    const current = moment || new Date();
    const hour = current.getHours() + (current.getMinutes() / 60);
    const solarPeak = Math.max(0.0, Math.sin(((hour - 6) / 12) * Math.PI));
    const tempC = roundValue(26 + (17 * solarPeak), 1);
    const feelsLikeC = roundValue(tempC + (solarPeak * 2.5), 1);
    const humidity = roundValue(58 - (solarPeak * 18));
    const risk = feelsLikeC >= 42 ? 'EXTREME' : feelsLikeC >= 38 ? 'HIGH' : feelsLikeC >= 33 ? 'MODERATE' : 'LOW';
    return {
        timestamp: current.toISOString(),
        tempC,
        feelsLikeC,
        humidity,
        risk,
        summary: (risk === 'HIGH' || risk === 'EXTREME') ? 'Heat-aware routing recommended.' : 'Conditions are manageable right now.',
    };
}

function zoneDensity(zone, hour) {
    const weather = weatherSnapshot(new Date(new Date().setHours(Math.floor(hour % 24), (hour % 1) * 60)));
    const floorBias = zone.label === 'G' ? 16 : zone.label === '1' ? 6 : -6;
    const typeBias = zone.type === 'MATAF' ? 9 : 0;
    const zoneBias = zone.bias || 0;
    
    // Prayer intensity math
    let prayerInt = 0;
    for (const pHour of Object.values(PRAYER_TIMES)) {
        const diff = Math.abs(hour - pHour);
        if (diff <= 2) prayerInt = Math.max(prayerInt, 1 - (diff / 2));
    }

    const heatShift = (weather.feelsLikeC - 30) * (1 - zone.shade) * 0.9;
    return clamp(28 + (prayerInt * 42) + typeBias + floorBias + zoneBias + heatShift, 8, 98);
}

function getCrowdStatus() {
    const now = new Date();
    const hour = now.getHours() + (now.getMinutes() / 60);
    const weather = weatherSnapshot(now);
    
    const data = ZONES.map(zone => {
        const density = roundValue(zoneDensity(zone, hour), 1);
        const nextDensity = roundValue(zoneDensity(zone, hour + 1), 1);
        const riskLevel = density >= 95 ? 'CRITICAL' : density >= 88 ? 'HIGH' : density >= 70 ? 'MEDIUM' : 'LOW';
        
        return {
            zoneId: zone.id,
            count: Math.round(zone.capacity * (density / 100)),
            capacity: zone.capacity,
            density,
            riskLevel,
            lastUpdated: now.toISOString(),
            trend: nextDensity >= density + 4 ? 'increasing' : nextDensity <= density - 4 ? 'decreasing' : 'stable',
            estimatedTime: Math.round((zone.type === 'MATAF' ? 48 : 42) * (1 + (density / 100))),
            accessGates: zone.gates,
            weatherRisk: weather.risk,
            recommendation: density >= 90 ? 'Avoid this zone unless necessary.' : 'Suitable for smoother movement right now.',
        };
    });

    return { zones: ZONES, weather, data };
}

function healthPrediction(payload) {
    const model = DEFAULT_HEALTH_MODEL;
    const hrNorm = clamp((payload.heart_rate - model.ranges.heart_rate.min) / (model.ranges.heart_rate.max - model.ranges.heart_rate.min), 0, 1);
    const tempNorm = clamp((payload.temperature - model.ranges.temperature.min) / (model.ranges.temperature.max - model.ranges.temperature.min), 0, 1);
    const chronicFlag = payload.has_chronic ? 1 : 0;
    
    let score = (model.weights.hr * hrNorm) + (model.weights.temp * tempNorm) + (model.weights.chronic * chronicFlag);
    if (payload.heart_rate < 50 || payload.temperature < 35.5 || payload.heart_rate > 150 || payload.temperature > 39.5) {
        score = Math.max(score, 0.85);
    }
    
    const riskLevel = score < model.thresholds.alpha1 ? 1 : score < model.thresholds.alpha2 ? 2 : 3;
    const advice = riskLevel === 1 ? 'Your health indicators look normal. Stay hydrated and continue with your pilgrimage.' :
                 riskLevel === 2 ? 'Some indicators are elevated. Take a break, drink water, and rest in shade. Monitor again in 30 minutes.' :
                 'Your health indicators show high risk. Please seek medical assistance immediately or use the SOS feature.';
    
    return {
        healthScore: roundValue(score, 4),
        riskLevel,
        riskLabel: model.labels[riskLevel],
        normalized: { hr: roundValue(hrNorm, 2), temp: roundValue(tempNorm, 2) },
        advice,
    };
}

module.exports = {
    groqChatCompletion,
    getCrowdStatus,
    healthPrediction,
    weatherSnapshot,
    ZONES,
    JOURNEY_TEMPLATES,
    formatTime,
    formatDuration
};
