const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');

// Update a user's real-time location
function updateLocation(userId, latitude, longitude, accuracy, heading, speed) {
    const db = getDb();

    // Store in history
    db.prepare(`
    INSERT INTO RealTime_Locations (id, user_id, latitude, longitude, accuracy, heading, speed, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(uuidv4(), userId, latitude, longitude, accuracy || null, heading || null, speed || null);

    // Update volunteer's current location if they are a volunteer
    db.prepare(`
    UPDATE Volunteers SET current_lat = ?, current_lng = ? 
    WHERE user_id = ?
  `).run(latitude, longitude, userId);

    return { latitude, longitude, timestamp: new Date().toISOString() };
}

// Get the latest location for a user
function getLatestLocation(userId) {
    const db = getDb();
    return db.prepare(`
    SELECT * FROM RealTime_Locations 
    WHERE user_id = ? 
    ORDER BY recorded_at DESC 
    LIMIT 1
  `).get(userId);
}

// Get location history for a user within a time range
function getLocationHistory(userId, since) {
    const db = getDb();
    return db.prepare(`
    SELECT latitude, longitude, accuracy, recorded_at 
    FROM RealTime_Locations 
    WHERE user_id = ? AND recorded_at >= ?
    ORDER BY recorded_at ASC
  `).all(userId, since);
}

module.exports = { updateLocation, getLatestLocation, getLocationHistory };
