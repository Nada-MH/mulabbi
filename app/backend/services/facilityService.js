const { haversineDistance } = require('../utils/helpers');

const FACILITIES = [
    { id: 'gate-1', name: 'Gate 1 - King Abdulaziz', category: 'gate', lat: 21.42110, lng: 39.82660, description: 'Main entrance on the south side.' },
    { id: 'gate-5', name: 'Gate 5 - Bab Al-Umrah', category: 'gate', lat: 21.42350, lng: 39.82420, description: 'Western entrance commonly used for Umrah access.' },
    { id: 'gate-79', name: 'Gate 79 - King Fahd', category: 'gate', lat: 21.42150, lng: 39.82550, description: 'King Fahd expansion entrance.' },
    { id: 'gate-84', name: 'Gate 84 - Bab Al-Marwa', category: 'gate', lat: 21.42400, lng: 39.82750, description: 'Near Marwa hill.' },
    { id: 'clinic-ajyad', name: 'Ajyad Health Center', category: 'health', lat: 21.41950, lng: 39.82850, description: '24/7 emergency and first-aid support.', emergencyReady: true },
    { id: 'clinic-haram', name: 'Al-Haram Medical Clinic', category: 'health', lat: 21.42350, lng: 39.82550, description: 'Ground-floor clinic inside Al-Haram.', emergencyReady: true },
    { id: 'clinic-shamiyah', name: 'Shamiyah Polyclinic', category: 'health', lat: 21.42550, lng: 39.82400, description: 'Walk-in clinic north of Al-Haram.', emergencyReady: false },
    { id: 'hospital-noor', name: 'Al-Noor Specialist Hospital', category: 'health', lat: 21.42700, lng: 39.82800, description: 'Full-service hospital with ER support.', emergencyReady: true },
    { id: 'redcrescent', name: 'Saudi Red Crescent Station', category: 'health', lat: 21.42100, lng: 39.82400, description: 'Ambulance and emergency services hub.', emergencyReady: true },
    { id: 'hotel-fairmont', name: 'Fairmont Makkah Clock Tower', category: 'hotel', lat: 21.41900, lng: 39.82650, description: 'Abraj Al-Bait hotel tower with short Haram access.' },
    { id: 'hotel-pullman', name: 'Pullman ZamZam Makkah', category: 'hotel', lat: 21.42000, lng: 39.82750, description: 'East-side hotel near Al-Haram.' },
    { id: 'hotel-conrad', name: 'Conrad Makkah', category: 'hotel', lat: 21.41750, lng: 39.82550, description: 'Jabal Omar hotel access point.' },
    { id: 'water-mataf', name: 'Zamzam Station (Mataf)', category: 'water', lat: 21.42280, lng: 39.82670, description: 'Chilled and room-temperature Zamzam water.' },
    { id: 'water-masa', name: 'Zamzam Station (Mas\'a)', category: 'water', lat: 21.42320, lng: 39.82720, description: 'Station between Safa and Marwa.' },
    { id: 'wc-north', name: 'Restrooms (North)', category: 'wc', lat: 21.42450, lng: 39.82580, description: 'Near Gate 17.' },
    { id: 'wc-south', name: 'Restrooms (South)', category: 'wc', lat: 21.41980, lng: 39.82600, description: 'Near the King Fahd expansion.' },
    { id: 'kaaba', name: 'Kaaba (Mataf)', category: 'landmark', lat: 21.42250, lng: 39.82620, description: 'Center of Mataf.' },
    { id: 'safa', name: 'Safa Hill', category: 'landmark', lat: 21.42350, lng: 39.82720, description: 'Start of Sa\'i.' },
    { id: 'marwa', name: 'Marwa Hill', category: 'landmark', lat: 21.42460, lng: 39.82740, description: 'End of Sa\'i.' },
];

function normalizeCategory(category) {
    const allowed = new Set(['gate', 'health', 'hotel', 'water', 'wc', 'landmark', 'all']);
    return allowed.has(category) ? category : 'all';
}

function estimateRoute(distanceMeters, mode = 'walking', options = {}) {
    const {
        avoidCrowd = false,
        wheelchair = false,
        emergency = false,
    } = options;

    const routeFactor = mode === 'driving' ? 1.35 : 1.28;
    let effectiveDistance = distanceMeters * routeFactor;

    if (avoidCrowd) effectiveDistance *= 1.1;
    if (wheelchair) effectiveDistance *= 1.08;
    if (emergency && mode === 'driving') effectiveDistance *= 0.92;

    const meters = Math.round(effectiveDistance);
    const minutes = mode === 'driving'
        ? Math.max(2, Math.round(meters / 320))
        : Math.max(1, Math.round(meters / (wheelchair ? 58 : 67)));

    return {
        meters,
        minutes,
        mode,
        steps: mode === 'walking' ? Math.round(meters / 0.75) : 0,
        routeProfile: avoidCrowd
            ? 'Safer low-density corridor'
            : wheelchair
                ? 'Accessible path with gentler turns'
                : mode === 'driving'
                    ? 'Service-road route'
                    : 'Shortest pedestrian path',
    };
}

function enrichFacility(facility, origin, options = {}) {
    const directMeters = haversineDistance(origin.lat, origin.lng, facility.lat, facility.lng);
    const route = estimateRoute(directMeters, options.mode || 'walking', options);

    return {
        ...facility,
        distance_meters: Math.round(directMeters),
        route,
        recommended_gate: facility.category === 'health'
            ? (facility.lat >= 21.423 ? 'Gate 84 - Bab Al-Marwa' : 'Gate 79 - King Fahd')
            : (facility.lat >= 21.423 ? 'Gate 17 - Bab Al-Fatah' : 'Gate 1 - King Abdulaziz'),
    };
}

function listFacilities({ category = 'all' } = {}) {
    const normalized = normalizeCategory(category);
    return normalized === 'all'
        ? FACILITIES
        : FACILITIES.filter((facility) => facility.category === normalized);
}

function findNearestFacilities(origin, { category = 'all', limit = 3, mode = 'walking', avoidCrowd = false, wheelchair = false, emergency = false } = {}) {
    const facilities = listFacilities({ category }).map((facility) =>
        enrichFacility(facility, origin, { mode, avoidCrowd, wheelchair, emergency })
    );

    return facilities
        .sort((a, b) => a.route.minutes - b.route.minutes || a.distance_meters - b.distance_meters)
        .slice(0, Math.max(1, Math.min(Number(limit) || 3, 10)));
}

module.exports = {
    FACILITIES,
    listFacilities,
    findNearestFacilities,
};
