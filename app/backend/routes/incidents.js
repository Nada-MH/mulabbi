const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authenticate, requireRole } = require('../middleware/auth');
const { smartAssign, reassignIncident } = require('../services/smartDispatchEngine');
const { getPriority, logEvent } = require('../utils/helpers');

const router = express.Router();

// Store io reference (set from server.js)
let io = null;
router.setIo = (socketIo) => { io = socketIo; };

// POST /api/incidents — Create a new incident (Pilgrim)
router.post('/', authenticate, requireRole('PILGRIM'), (req, res) => {
    try {
        const db = getDb();
        const { type, title, description, latitude, longitude } = req.body;

        if (!type || latitude == null || longitude == null) {
            return res.status(400).json({ error: 'Type, latitude, and longitude are required' });
        }

        // Get the pilgrim's profile
        const pilgrim = db.prepare('SELECT id FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
        if (!pilgrim) {
            return res.status(404).json({ error: 'Pilgrim profile not found' });
        }

        const incidentId = uuidv4();
        const priority = getPriority(type);

        // Determine zone based on coordinates
        const zones = db.prepare('SELECT * FROM Zones').all();
        let bestZone = null;
        let bestDist = Infinity;
        for (const zone of zones) {
            const dist = Math.sqrt(
                Math.pow(latitude - zone.center_lat, 2) + Math.pow(longitude - zone.center_lng, 2)
            );
            if (dist < bestDist) {
                bestDist = dist;
                bestZone = zone;
            }
        }

        db.prepare(`
      INSERT INTO Incidents (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, datetime('now'), datetime('now'))
    `).run(incidentId, pilgrim.id, type, priority, title || `${type} Emergency`, description || null, latitude, longitude, bestZone?.id || null);

        logEvent(db, { userId: req.user.userId, action: 'INCIDENT_CREATED', entityType: 'Incident', entityId: incidentId, details: { type, priority } });

        // Trigger auto-assignment
        const assignment = smartAssign(incidentId, io);

        // Broadcast new incident to all volunteers
        if (io) {
            io.to('role:VOLUNTEER').emit('incident:new', {
                id: incidentId, type, priority, title: title || `${type} Emergency`,
                description, latitude, longitude, status: assignment ? 'ASSIGNED' : 'PENDING',
                zone: bestZone?.name || 'Unknown', created_at: new Date().toISOString(),
                reporter: 'PILGRIM'
            });
        }

        res.status(201).json({
            message: 'Incident created successfully',
            incident: {
                id: incidentId,
                type,
                priority,
                status: assignment ? 'ASSIGNED' : 'PENDING',
                latitude,
                longitude,
                zone: bestZone?.name || 'Unknown'
            },
            assignment: assignment || { message: 'No volunteers available. Incident is queued.' }
        });
    } catch (err) {
        console.error('Create incident error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/incidents/volunteer — Volunteer-initiated incident
router.post('/volunteer', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const { type, title, description, latitude, longitude, severity } = req.body;

        if (!type || latitude == null || longitude == null) {
            return res.status(400).json({ error: 'Type, latitude, and longitude are required' });
        }

        // Volunteers don't have a pilgrim_id, so we create a system pilgrim reference
        // or use a special 'VOLUNTEER_REPORT' marker
        const volunteer = db.prepare('SELECT id FROM Volunteers WHERE user_id = ?').get(req.user.userId);
        if (!volunteer) return res.status(404).json({ error: 'Volunteer profile not found' });

        const incidentId = uuidv4();
        const priority = severity || getPriority(type);

        // Determine zone
        const zones = db.prepare('SELECT * FROM Zones').all();
        let bestZone = null;
        let bestDist = Infinity;
        for (const zone of zones) {
            const dist = Math.sqrt(
                Math.pow(latitude - zone.center_lat, 2) + Math.pow(longitude - zone.center_lng, 2)
            );
            if (dist < bestDist) { bestDist = dist; bestZone = zone; }
        }

        // For volunteer-reported incidents, we use 'SYSTEM' as pilgrim_id placeholder
        // First ensure a system pilgrim exists
        let systemPilgrim = db.prepare("SELECT id FROM Pilgrims WHERE user_id = 'SYSTEM'").get();
        if (!systemPilgrim) {
            const systemUserId = 'SYSTEM';
            // Create system user if not exists
            db.prepare(`INSERT OR IGNORE INTO Users (id, national_id, password_hash, full_name, role, created_at) VALUES (?, ?, ?, ?, ?, datetime('now'))`)
                .run(systemUserId, 'SYSTEM-000', 'N/A', 'Volunteer Report', 'PILGRIM');
            db.prepare(`INSERT OR IGNORE INTO Pilgrims (id, user_id, created_at) VALUES (?, ?, datetime('now'))`)
                .run('pilgrim-system', systemUserId);
            systemPilgrim = { id: 'pilgrim-system' };
        }

        db.prepare(`
      INSERT INTO Incidents (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', ?, datetime('now'), datetime('now'))
    `).run(incidentId, systemPilgrim.id, type, priority, title || `${type} — Volunteer Report`, description || null, latitude, longitude, bestZone?.id || null);

        logEvent(db, { userId: req.user.userId, action: 'VOLUNTEER_INCIDENT_CREATED', entityType: 'Incident', entityId: incidentId, details: { type, priority, volunteer_id: volunteer.id } });

        // Auto-assign (could be the reporting volunteer or another)
        const assignment = smartAssign(incidentId, io);

        // Broadcast to all volunteers
        if (io) {
            io.to('role:VOLUNTEER').emit('incident:new', {
                id: incidentId, type, priority, title: title || `${type} — Volunteer Report`,
                description, latitude, longitude, status: 'VERIFIED',
                zone: bestZone?.name || 'Unknown', created_at: new Date().toISOString(),
                reporter: 'VOLUNTEER', reporter_name: req.user.full_name
            });
        }

        res.status(201).json({
            message: 'Incident reported by volunteer',
            incident: { id: incidentId, type, priority, status: 'VERIFIED', latitude, longitude, zone: bestZone?.name || 'Unknown' },
            assignment: assignment || { message: 'Queued for assignment' }
        });
    } catch (err) {
        console.error('Volunteer incident error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/incidents/feed — Zone-wide incident feed (for volunteers)
router.get('/feed', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const { zone_id, status, limit } = req.query;

        let query = `
      SELECT i.*, z.name as zone_name,
        u.full_name as pilgrim_name,
        (SELECT COUNT(*) FROM Volunteer_Tasks vt WHERE vt.incident_id = i.id AND vt.status NOT IN ('REJECTED', 'REASSIGNED')) as assigned_count
      FROM Incidents i
      LEFT JOIN Zones z ON i.zone_id = z.id
      LEFT JOIN Pilgrims p ON i.pilgrim_id = p.id
      LEFT JOIN Users u ON p.user_id = u.id
      WHERE 1=1
    `;
        const params = [];

        if (zone_id) { query += ' AND i.zone_id = ?'; params.push(zone_id); }
        if (status) { query += ' AND i.status = ?'; params.push(status); }

        query += ' ORDER BY i.created_at DESC LIMIT ?';
        params.push(parseInt(limit) || 50);

        const incidents = db.prepare(query).all(...params);
        res.json({ incidents });
    } catch (err) {
        console.error('Get feed error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/incidents/my-active — Get current user's active incident + assigned volunteer/pilgrim
router.get('/my-active', authenticate, (req, res) => {
    try {
        const db = getDb();

        if (req.user.role === 'PILGRIM') {
            const pilgrim = db.prepare('SELECT id FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
            if (!pilgrim) return res.json({ active: null });

            // Find pilgrim's most recent non-closed incident
            const incident = db.prepare(`
                SELECT i.*, z.name as zone_name
                FROM Incidents i
                LEFT JOIN Zones z ON i.zone_id = z.id
                WHERE i.pilgrim_id = ? AND i.status NOT IN ('RESOLVED', 'CLOSED', 'FALSE_ALARM')
                ORDER BY i.created_at DESC
                LIMIT 1
            `).get(pilgrim.id);

            if (!incident) return res.json({ active: null });

            // Find assigned volunteer for this incident
            const task = db.prepare(`
                SELECT vt.*, v.user_id as volunteer_user_id, u.full_name as volunteer_name
                FROM Volunteer_Tasks vt
                JOIN Volunteers v ON vt.volunteer_id = v.id
                JOIN Users u ON v.user_id = u.id
                WHERE vt.incident_id = ? AND vt.status NOT IN ('REJECTED', 'REASSIGNED')
                ORDER BY vt.assigned_at DESC
                LIMIT 1
            `).get(incident.id);

            return res.json({
                active: {
                    incident,
                    volunteer: task ? {
                        userId: task.volunteer_user_id,
                        name: task.volunteer_name,
                        taskId: task.id,
                        taskStatus: task.status,
                    } : null,
                }
            });

        } else if (req.user.role === 'VOLUNTEER') {
            const volunteer = db.prepare('SELECT id FROM Volunteers WHERE user_id = ?').get(req.user.userId);
            if (!volunteer) return res.json({ active: null });

            // Find volunteer's active task
            const task = db.prepare(`
                SELECT vt.*, i.*, i.id as incident_id, z.name as zone_name
                FROM Volunteer_Tasks vt
                JOIN Incidents i ON vt.incident_id = i.id
                LEFT JOIN Zones z ON i.zone_id = z.id
                WHERE vt.volunteer_id = ? AND vt.status IN ('PENDING', 'ACCEPTED', 'EN_ROUTE', 'ASSISTING')
                ORDER BY vt.assigned_at DESC
                LIMIT 1
            `).get(volunteer.id);

            if (!task) return res.json({ active: null });

            // Get pilgrim info
            const pilgrim = db.prepare(`
                SELECT p.*, u.full_name as pilgrim_name, u.id as pilgrim_user_id
                FROM Pilgrims p
                JOIN Users u ON p.user_id = u.id
                WHERE p.id = ?
            `).get(task.pilgrim_id);

            return res.json({
                active: {
                    incident: task,
                    pilgrim: pilgrim ? {
                        userId: pilgrim.pilgrim_user_id,
                        name: pilgrim.pilgrim_name,
                        bloodType: pilgrim.blood_type,
                        healthRiskLevel: pilgrim.health_risk_level,
                    } : null,
                }
            });
        }

        res.json({ active: null });
    } catch (err) {
        console.error('Get active incident error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/incidents/my — Get current user's incidents
router.get('/my', authenticate, (req, res) => {
    try {
        const db = getDb();
        let incidents;

        if (req.user.role === 'PILGRIM') {
            const pilgrim = db.prepare('SELECT id FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
            if (!pilgrim) return res.json({ incidents: [] });

            incidents = db.prepare(`
        SELECT i.*, z.name as zone_name,
          (SELECT COUNT(*) FROM Volunteer_Tasks vt WHERE vt.incident_id = i.id AND vt.status NOT IN ('REJECTED', 'REASSIGNED')) as assigned_count
        FROM Incidents i
        LEFT JOIN Zones z ON i.zone_id = z.id
        WHERE i.pilgrim_id = ?
        ORDER BY i.created_at DESC
      `).all(pilgrim.id);
        } else {
            // Volunteer: get incidents assigned to them
            const volunteer = db.prepare('SELECT id FROM Volunteers WHERE user_id = ?').get(req.user.userId);
            if (!volunteer) return res.json({ incidents: [] });

            incidents = db.prepare(`
        SELECT i.*, z.name as zone_name, vt.id as task_id, vt.status as task_status
        FROM Volunteer_Tasks vt
        JOIN Incidents i ON vt.incident_id = i.id
        LEFT JOIN Zones z ON i.zone_id = z.id
        WHERE vt.volunteer_id = ?
        ORDER BY vt.assigned_at DESC
      `).all(volunteer.id);
        }

        res.json({ incidents });
    } catch (err) {
        console.error('Get incidents error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/incidents/:id — Get incident details
router.get('/:id', authenticate, (req, res) => {
    try {
        const db = getDb();
        const incident = db.prepare(`
      SELECT i.*, z.name as zone_name,
        u.full_name as pilgrim_name, u.phone as pilgrim_phone,
        p.blood_type, p.allergies, p.languages
      FROM Incidents i
      LEFT JOIN Zones z ON i.zone_id = z.id
      LEFT JOIN Pilgrims p ON i.pilgrim_id = p.id
      LEFT JOIN Users u ON p.user_id = u.id
      WHERE i.id = ?
    `).get(req.params.id);

        if (!incident) return res.status(404).json({ error: 'Incident not found' });

        // Get assigned volunteer info
        const task = db.prepare(`
      SELECT vt.*, u.full_name as volunteer_name, v.volunteer_type, v.current_lat, v.current_lng
      FROM Volunteer_Tasks vt
      JOIN Volunteers v ON vt.volunteer_id = v.id
      JOIN Users u ON v.user_id = u.id
      WHERE vt.incident_id = ? AND vt.status NOT IN ('REJECTED', 'REASSIGNED')
      ORDER BY vt.assigned_at DESC
      LIMIT 1
    `).get(req.params.id);

        res.json({ incident, assignment: task || null });
    } catch (err) {
        console.error('Get incident error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH /api/incidents/:id/status — Update incident status
router.patch('/:id/status', authenticate, (req, res) => {
    try {
        const db = getDb();
        const { status } = req.body;
        const validStatuses = ['PENDING', 'VERIFIED', 'FALSE_ALARM', 'ASSIGNED', 'EN_ROUTE', 'ASSISTING', 'RESOLVED', 'CLOSED'];

        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
        }

        const incident = db.prepare('SELECT * FROM Incidents WHERE id = ?').get(req.params.id);
        if (!incident) return res.status(404).json({ error: 'Incident not found' });

        const updates = { status, updated_at: "datetime('now')" };
        if (status === 'RESOLVED') {
            db.prepare(`UPDATE Incidents SET status = ?, updated_at = datetime('now'), resolved_at = datetime('now') WHERE id = ?`).run(status, req.params.id);
        } else {
            db.prepare(`UPDATE Incidents SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, req.params.id);
        }

        logEvent(db, { userId: req.user.userId, action: 'INCIDENT_STATUS_UPDATE', entityType: 'Incident', entityId: req.params.id, details: { from: incident.status, to: status } });

        // Broadcast status update via WebSocket
        if (io) {
            // Notify the pilgrim
            const pilgrimUser = db.prepare(`SELECT user_id FROM Pilgrims WHERE id = ?`).get(incident.pilgrim_id);
            if (pilgrimUser) {
                io.to(`user:${pilgrimUser.user_id}`).emit('incident:status', { incidentId: req.params.id, status });
            }

            // Notify the assigned volunteer
            const task = db.prepare(`
        SELECT v.user_id FROM Volunteer_Tasks vt
        JOIN Volunteers v ON vt.volunteer_id = v.id
        WHERE vt.incident_id = ? AND vt.status NOT IN ('REJECTED', 'REASSIGNED')
      `).get(req.params.id);
            if (task) {
                io.to(`user:${task.user_id}`).emit('incident:status', { incidentId: req.params.id, status });
            }
        }

        res.json({ message: 'Status updated', incidentId: req.params.id, status });
    } catch (err) {
        console.error('Update incident status error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
