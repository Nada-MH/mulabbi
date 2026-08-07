const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { haversineDistance } = require('../utils/helpers');

// Find and assign the best volunteer for an incident
function assignVolunteer(incidentId, io) {
    const db = getDb();

    const incident = db.prepare('SELECT * FROM Incidents WHERE id = ?').get(incidentId);
    if (!incident) return null;

    // Find available volunteers with location data, sorted by distance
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

    // Calculate distance from incident for each volunteer and sort
    const ranked = volunteers
        .map(v => ({
            ...v,
            distance: haversineDistance(incident.latitude, incident.longitude, v.current_lat, v.current_lng),
            score: 0
        }))
        .sort((a, b) => {
            // Primary sort: distance (closer is better)
            // Secondary sort: workload (fewer active tasks is better)
            const distScore = a.distance - b.distance;
            const workloadScore = (a.active_task_count || 0) - (b.active_task_count || 0);
            return distScore * 0.7 + workloadScore * 1000 * 0.3;
        });

    // Check for volunteer type match for medical incidents
    let bestVolunteer = ranked[0];
    if (incident.type === 'MEDICAL') {
        const medicalVolunteer = ranked.find(v => v.volunteer_type === 'Medical');
        if (medicalVolunteer && medicalVolunteer.distance < ranked[0].distance * 2) {
            bestVolunteer = medicalVolunteer;
        }
    }

    // Skip volunteers who already rejected this incident
    const rejectedVolunteers = db.prepare(`
    SELECT volunteer_id FROM Volunteer_Tasks 
    WHERE incident_id = ? AND status = 'REJECTED'
  `).all(incidentId).map(r => r.volunteer_id);

    const eligibleVolunteers = ranked.filter(v => !rejectedVolunteers.includes(v.id));
    if (eligibleVolunteers.length === 0) {
        console.log(`⚠️ All volunteers have rejected incident ${incidentId}`);
        return null;
    }

    bestVolunteer = eligibleVolunteers[0];

    // Create the task assignment
    const taskId = uuidv4();
    db.prepare(`
    INSERT INTO Volunteer_Tasks (id, incident_id, volunteer_id, status, assigned_at)
    VALUES (?, ?, ?, 'PENDING', datetime('now'))
  `).run(taskId, incidentId, bestVolunteer.id);

    // Update incident status
    db.prepare(`
    UPDATE Incidents SET status = 'ASSIGNED', updated_at = datetime('now') WHERE id = ?
  `).run(incidentId);

    // Update volunteer active task count
    db.prepare(`
    UPDATE Volunteers SET active_task_count = active_task_count + 1 WHERE id = ?
  `).run(bestVolunteer.id);

    // Create notification for the volunteer
    const notifId = uuidv4();
    db.prepare(`
    INSERT INTO Notifications (id, user_id, title, body, type, data, created_at)
    VALUES (?, ?, ?, ?, 'ASSIGNMENT', ?, datetime('now'))
  `).run(
        notifId,
        bestVolunteer.user_id,
        `🚨 New ${incident.type} Assignment`,
        `A pilgrim needs ${incident.type.toLowerCase().replace('_', ' ')} assistance. Distance: ${Math.round(bestVolunteer.distance)}m`,
        JSON.stringify({ incidentId, taskId, type: incident.type, priority: incident.priority })
    );

    // Emit WebSocket event to the volunteer
    if (io) {
        const pilgrim = db.prepare(`
      SELECT u.full_name, u.phone FROM Pilgrims p 
      JOIN Users u ON p.user_id = u.id 
      WHERE p.id = ?
    `).get(incident.pilgrim_id);

        io.to(`user:${bestVolunteer.user_id_ref}`).emit('incident:assigned', {
            taskId,
            incidentId,
            type: incident.type,
            priority: incident.priority,
            latitude: incident.latitude,
            longitude: incident.longitude,
            description: incident.description,
            pilgrimName: pilgrim?.full_name || 'Unknown',
            distance: Math.round(bestVolunteer.distance)
        });

        // Notify pilgrim that a volunteer has been assigned
        const pilgrimUser = db.prepare(`SELECT user_id FROM Pilgrims WHERE id = ?`).get(incident.pilgrim_id);
        if (pilgrimUser) {
            io.to(`user:${pilgrimUser.user_id}`).emit('incident:status', {
                incidentId,
                status: 'ASSIGNED',
                volunteerName: bestVolunteer.full_name,
                estimatedArrival: Math.round(bestVolunteer.distance / 80) + ' min' // ~80m/min walking speed
            });
        }
    }

    console.log(`✅ Incident ${incidentId} assigned to volunteer ${bestVolunteer.full_name} (${Math.round(bestVolunteer.distance)}m away)`);

    return { taskId, volunteerId: bestVolunteer.id, volunteerName: bestVolunteer.full_name, distance: Math.round(bestVolunteer.distance) };
}

// Reassign an incident when a volunteer rejects
function reassignIncident(incidentId, io) {
    const db = getDb();

    // Reset incident status to PENDING for reassignment
    db.prepare(`UPDATE Incidents SET status = 'PENDING', updated_at = datetime('now') WHERE id = ?`).run(incidentId);

    // Try to assign again (rejected volunteers are filtered out)
    return assignVolunteer(incidentId, io);
}

module.exports = { assignVolunteer, reassignIncident };
