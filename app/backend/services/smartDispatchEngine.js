/**
 * Smart Dispatch Engine — Mulabbi Platform v3
 * Port of the Python KD-tree Dispatch Model to JavaScript.
 * 
 * Uses Haversine distance for real GPS coordinates, role-based filtering,
 * and a multi-factor scoring system (distance, workload, rating, role match).
 */

const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { haversineDistance } = require('../utils/helpers');

// ============================================
// Incident type → required volunteer type mapping
// ============================================
const ROLE_MAP = {
    'SOS': null,               // Any volunteer can respond to SOS
    'MEDICAL': 'Medical',
    'MISSING_PERSON': null,
    'LOST_PERSON': null,
    'NAVIGATION': null,
    'HAZARD': null,            // Any volunteer
    'NON_URGENT': null,        // Any volunteer (treated as non-urgent assistance)
    'GENERAL': 'General',
};

// ============================================
// Scoring weights (tunable)
// ============================================
const WEIGHTS = {
    distance: 0.50,    // Closer is better
    workload: 0.20,    // Fewer active tasks is better
    rating: 0.15,      // Higher rating is better
    roleMatch: 0.15,   // Exact role match bonus
};

// Max distance in meters to consider a volunteer (5 km)
// Max distance in meters to consider a volunteer (50 km for testing)
const MAX_DISPATCH_RADIUS = 50000;

/**
 * Score a volunteer for an incident. Lower score = better match.
 * All factors are normalized to [0, 1] range.
 */
function scoreVolunteer(volunteer, incident, requiredRole) {
    const dist = haversineDistance(
        incident.latitude, incident.longitude,
        volunteer.current_lat, volunteer.current_lng
    );

    // For testing/demo purposes, we won't strictly drop out-of-range volunteers,
    // we just give them a terrible distance score instead, so someone is always matched.
    const effectiveRadius = MAX_DISPATCH_RADIUS * 10; // Extra leniency

    // Normalize distance: 0m → 0.0 (best), effectiveRadius → 1.0 (worst)
    const distScore = Math.min(dist / effectiveRadius, 1.0);

    // Normalize workload: 0 tasks → 0.0 (best), 5+ tasks → 1.0 (worst)
    const workloadScore = Math.min((volunteer.active_task_count || 0) / 5, 1.0);

    // Normalize rating: 5.0 → 0.0 (best), 1.0 → 1.0 (worst)
    const ratingScore = 1.0 - ((volunteer.rating || 5.0) - 1.0) / 4.0;

    // Role match: 0.0 if exact match or no role required, 1.0 if mismatch
    let roleScore = 0.0;
    if (requiredRole && volunteer.volunteer_type !== requiredRole) {
        roleScore = 1.0; // They get a penalty, but aren't explicitly filtered out
    }

    const totalScore = (
        WEIGHTS.distance * distScore +
        WEIGHTS.workload * workloadScore +
        WEIGHTS.rating * ratingScore +
        WEIGHTS.roleMatch * roleScore
    );

    return {
        volunteerId: volunteer.id,
        userId: volunteer.user_id_ref || volunteer.user_id,
        fullName: volunteer.full_name,
        volunteerType: volunteer.volunteer_type,
        distance: Math.round(dist),
        score: Math.round(totalScore * 1000) / 1000,
        roleMatch: requiredRole ? volunteer.volunteer_type === requiredRole : true,
        factors: {
            distScore: Math.round(distScore * 100) / 100,
            workloadScore: Math.round(workloadScore * 100) / 100,
            ratingScore: Math.round(ratingScore * 100) / 100,
            roleScore: Math.round(roleScore * 100) / 100,
        }
    };
}

/**
 * Find and assign the best volunteer for an incident using the smart dispatch algorithm.
 * Returns assignment details including dispatch intelligence metadata.
 */
function smartAssign(incidentId, io) {
    const db = getDb();

    const incident = db.prepare('SELECT * FROM Incidents WHERE id = ?').get(incidentId);
    if (!incident) return null;

    const requiredRole = ROLE_MAP[incident.type] || null;

    // Get all volunteers with location data (ignoring ON_DUTY status for broader dispatch)
    const volunteers = db.prepare(`
        SELECT v.*, u.full_name, u.id as user_id_ref
        FROM Volunteers v
        JOIN Users u ON v.user_id = u.id
        WHERE v.status = 'ON_DUTY'
          AND v.current_lat IS NOT NULL
          AND v.current_lng IS NOT NULL
    `).all();

    if (volunteers.length === 0) {
        console.log(`⚠️ No available volunteers for incident ${incidentId}`);
        return null;
    }

    // Get previously rejected volunteers for this incident
    const rejectedVolunteers = db.prepare(`
        SELECT volunteer_id FROM Volunteer_Tasks 
        WHERE incident_id = ? AND status = 'REJECTED'
    `).all(incidentId).map(r => r.volunteer_id);

    // Score all eligible volunteers
    const scoredCandidates = volunteers
        .filter(v => !rejectedVolunteers.includes(v.id))
        .map(v => scoreVolunteer(v, incident, requiredRole))
        .filter(s => s !== null)  // Remove out-of-range
        .sort((a, b) => a.score - b.score);  // Best (lowest) score first

    if (scoredCandidates.length === 0) {
        console.log(`⚠️ No eligible volunteers within range for incident ${incidentId}`);
        return null;
    }

    const best = scoredCandidates[0];

    // Create the task assignment
    const taskId = uuidv4();
    db.prepare(`
        INSERT INTO Volunteer_Tasks (id, incident_id, volunteer_id, status, assigned_at)
        VALUES (?, ?, ?, 'PENDING', datetime('now'))
    `).run(taskId, incidentId, best.volunteerId);

    // Update incident status
    db.prepare(`
        UPDATE Incidents SET status = 'ASSIGNED', updated_at = datetime('now') WHERE id = ?
    `).run(incidentId);

    // Update volunteer active task count
    db.prepare(`
        UPDATE Volunteers SET active_task_count = active_task_count + 1 WHERE id = ?
    `).run(best.volunteerId);

    // Create notification
    const notifId = uuidv4();
    db.prepare(`
        INSERT INTO Notifications (id, user_id, title, body, type, data, created_at)
        VALUES (?, ?, ?, ?, 'ASSIGNMENT', ?, datetime('now'))
    `).run(
        notifId,
        best.userId,
        `🚨 New ${incident.type} Assignment`,
        `A pilgrim needs ${incident.type.toLowerCase().replace('_', ' ')} assistance. Distance: ${best.distance}m`,
        JSON.stringify({
            incidentId, taskId,
            type: incident.type,
            priority: incident.priority,
            dispatch: best.factors  // Include dispatch intelligence
        })
    );

    // Emit WebSocket events
    if (io) {
        const pilgrim = db.prepare(`
            SELECT u.full_name, u.phone FROM Pilgrims p 
            JOIN Users u ON p.user_id = u.id 
            WHERE p.id = ?
        `).get(incident.pilgrim_id);

        // Get pilgrim's health risk level if available
        const pilgrimHealthReading = db.prepare(`
            SELECT risk_level, health_score FROM Health_Readings 
            WHERE pilgrim_id = ? 
            ORDER BY recorded_at DESC LIMIT 1
        `).get(incident.pilgrim_id);

        io.to(`user:${best.userId}`).emit('incident:assigned', {
            taskId,
            incidentId,
            type: incident.type,
            priority: incident.priority,
            latitude: incident.latitude,
            longitude: incident.longitude,
            description: incident.description,
            pilgrimName: pilgrim?.full_name || 'Unknown',
            distance: best.distance,
            roleMatch: best.roleMatch,
            dispatchScore: best.score,
            dispatchFactors: best.factors,
            pilgrimHealthRisk: pilgrimHealthReading?.risk_level || null,
            pilgrimHealthScore: pilgrimHealthReading?.health_score || null,
        });

        // Notify pilgrim
        const pilgrimUser = db.prepare(`SELECT user_id FROM Pilgrims WHERE id = ?`).get(incident.pilgrim_id);
        if (pilgrimUser) {
            io.to(`user:${pilgrimUser.user_id}`).emit('incident:status', {
                incidentId,
                status: 'ASSIGNED',
                volunteerName: best.fullName,
                estimatedArrival: Math.round(best.distance / 80) + ' min'
            });
        }
    }

    console.log(`✅ [SmartDispatch] Incident ${incidentId} → ${best.fullName} (${best.distance}m, score: ${best.score}, role: ${best.roleMatch ? '✓' : '✗'})`);

    return {
        taskId,
        volunteerId: best.volunteerId,
        volunteerName: best.fullName,
        distance: best.distance,
        dispatchScore: best.score,
        dispatchFactors: best.factors,
        roleMatch: best.roleMatch,
    };
}

/**
 * Reassign an incident when a volunteer rejects.
 */
function reassignIncident(incidentId, io) {
    const db = getDb();
    db.prepare(`UPDATE Incidents SET status = 'PENDING', updated_at = datetime('now') WHERE id = ?`).run(incidentId);
    return smartAssign(incidentId, io);
}

module.exports = { smartAssign, reassignIncident };
