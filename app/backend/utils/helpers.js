const { v4: uuidv4 } = require('uuid');

// Haversine formula: calculate distance between two GPS coordinates in meters
function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Earth radius in meters
    const toRad = (deg) => (deg * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

// Determine priority from incident type
function getPriority(type) {
    const priorities = {
        'SOS': 1,
        'MEDICAL': 2,
        'MISSING_PERSON': 2,
        'LOST_PERSON': 3,
        'NAVIGATION': 4,
        'HAZARD': 3,
        'NON_URGENT': 4,
        'GENERAL': 5
    };
    return priorities[type] || 5;
}

// Generate a short human-readable ID
function shortId(prefix = '') {
    const id = uuidv4();
    return prefix ? `${prefix}-${id.substring(0, 8)}` : id;
}

// Log a system event
function logEvent(db, { userId, action, entityType, entityId, details }) {
    const stmt = db.prepare(`
    INSERT INTO System_Logs (id, user_id, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `);
    stmt.run(uuidv4(), userId || null, action, entityType || null, entityId || null, details ? JSON.stringify(details) : null);
}

module.exports = { haversineDistance, getPriority, shortId, logEvent };
