const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { getPriority, logEvent } = require('../utils/helpers');

const router = express.Router();

const INTERNAL_SYNC_KEY = process.env.MULABBI_WEBSITE_SYNC_KEY || 'mulabbi-internal-sync-dev';

function authenticateInternal(req, res, next) {
    const providedKey = String(req.headers['x-mulabbi-internal-key'] || '');
    if (!providedKey || providedKey !== INTERNAL_SYNC_KEY) {
        return res.status(401).json({ error: 'Invalid internal integration key.' });
    }
    next();
}

function ensureSystemPilgrim(db) {
    let systemPilgrim = db.prepare("SELECT id FROM Pilgrims WHERE user_id = 'SYSTEM'").get();
    if (systemPilgrim) {
        return systemPilgrim.id;
    }

    db.prepare(`
      INSERT OR IGNORE INTO Users (id, national_id, password_hash, full_name, role, created_at)
      VALUES ('SYSTEM', 'SYSTEM-000', 'N/A', 'Portal Operational Record', 'PILGRIM', datetime('now'))
    `).run();

    db.prepare(`
      INSERT OR IGNORE INTO Pilgrims (id, user_id, created_at)
      VALUES ('pilgrim-system', 'SYSTEM', datetime('now'))
    `).run();

    return 'pilgrim-system';
}

function resolveZone(db, latitude, longitude, requestedZoneId) {
    if (requestedZoneId) {
        const zone = db.prepare('SELECT * FROM Zones WHERE id = ?').get(requestedZoneId);
        if (zone) {
            return zone;
        }
    }

    const zones = db.prepare('SELECT * FROM Zones').all();
    let bestZone = null;
    let bestDistance = Infinity;

    for (const zone of zones) {
        const distance = Math.sqrt(
            Math.pow(Number(latitude) - Number(zone.center_lat), 2) +
            Math.pow(Number(longitude) - Number(zone.center_lng), 2)
        );
        if (distance < bestDistance) {
            bestDistance = distance;
            bestZone = zone;
        }
    }

    return bestZone;
}

router.post('/incidents', authenticateInternal, (req, res) => {
    try {
        const db = getDb();
        const title = String(req.body.title || '').trim();
        const description = String(req.body.description || '').trim();
        const type = String(req.body.type || 'HAZARD').trim().toUpperCase();
        const requestedZoneId = String(req.body.zoneId || '').trim() || null;
        const priority = Number.isInteger(req.body.priority) ? Number(req.body.priority) : getPriority(type);
        const latitude = Number(req.body.latitude);
        const longitude = Number(req.body.longitude);

        if (!title || !description) {
            return res.status(400).json({ error: 'Title and description are required.' });
        }

        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
        }

        const zone = resolveZone(db, latitude, longitude, requestedZoneId);
        const systemPilgrimId = ensureSystemPilgrim(db);
        const incidentId = req.body.id || uuidv4();
        const normalizedType = ['SOS', 'MEDICAL', 'LOST_PERSON', 'NAVIGATION', 'HAZARD', 'GENERAL', 'NON_URGENT', 'MISSING_PERSON'].includes(type) ? type : 'HAZARD';

        db.prepare(`
          INSERT INTO Incidents (
            id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', ?, datetime('now'), datetime('now'))
        `).run(
            incidentId,
            systemPilgrimId,
            normalizedType,
            priority,
            title,
            description,
            Number.isFinite(zone?.center_lat) ? zone.center_lat : latitude,
            Number.isFinite(zone?.center_lng) ? zone.center_lng : longitude,
            zone?.id || requestedZoneId
        );

        logEvent(db, {
            userId: 'SYSTEM',
            action: 'PORTAL_INCIDENT_CREATED',
            entityType: 'Incident',
            entityId: incidentId,
            details: { title, type: normalizedType, priority, source: 'WEBSITE_PORTAL' },
        });

        if (req.io) {
            req.io.to('role:VOLUNTEER').emit('incident:new', {
                id: incidentId,
                type: normalizedType,
                priority,
                title,
                description,
                latitude: Number.isFinite(zone?.center_lat) ? zone.center_lat : latitude,
                longitude: Number.isFinite(zone?.center_lng) ? zone.center_lng : longitude,
                status: 'VERIFIED',
                zone: zone?.name || 'Operational Zone',
                created_at: new Date().toISOString(),
                reporter: 'PORTAL',
            });
        }

        res.status(201).json({
            message: 'Incident created in the shared operational system.',
            incidentId,
            zoneId: zone?.id || null,
        });
    } catch (err) {
        console.error('Internal incident create error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/incidents/:id/dispatch', authenticateInternal, (req, res) => {
    try {
        const db = getDb();
        const incidentId = req.params.id;
        const volunteerId = String(req.body.volunteerId || '').trim();

        if (!volunteerId) {
            return res.status(400).json({ error: 'volunteerId is required.' });
        }

        const incident = db.prepare('SELECT * FROM Incidents WHERE id = ?').get(incidentId);
        if (!incident) {
            return res.status(404).json({ error: 'Incident not found.' });
        }

        if (['RESOLVED', 'CLOSED', 'FALSE_ALARM'].includes(incident.status)) {
            return res.status(400).json({ error: 'Resolved incidents cannot be dispatched.' });
        }

        const existingTask = db.prepare(`
          SELECT id
          FROM Volunteer_Tasks
          WHERE incident_id = ?
            AND status IN ('PENDING', 'ACCEPTED', 'EN_ROUTE', 'ASSISTING')
          ORDER BY assigned_at DESC
          LIMIT 1
        `).get(incidentId);

        if (existingTask) {
            return res.status(409).json({ error: 'This incident already has an active dispatch.' });
        }

        const volunteer = db.prepare(`
          SELECT v.*, u.full_name
          FROM Volunteers v
          JOIN Users u ON u.id = v.user_id
          WHERE v.id = ?
        `).get(volunteerId);

        if (!volunteer) {
            return res.status(404).json({ error: 'Volunteer not found.' });
        }

        if (volunteer.status !== 'ON_DUTY' && volunteer.status !== 'BUSY') {
            return res.status(400).json({ error: 'Volunteer is not currently dispatchable.' });
        }

        const taskId = uuidv4();
        db.prepare(`
          INSERT INTO Volunteer_Tasks (id, incident_id, volunteer_id, status, assigned_at)
          VALUES (?, ?, ?, 'PENDING', datetime('now'))
        `).run(taskId, incidentId, volunteerId);

        db.prepare(`
          UPDATE Volunteers
          SET status = 'BUSY',
              active_task_count = COALESCE(active_task_count, 0) + 1
          WHERE id = ?
        `).run(volunteerId);

        db.prepare(`
          UPDATE Incidents
          SET status = 'ASSIGNED',
              updated_at = datetime('now')
          WHERE id = ?
        `).run(incidentId);

        const notificationId = uuidv4();
        db.prepare(`
          INSERT INTO Notifications (id, user_id, title, body, type, data, created_at)
          VALUES (?, ?, ?, ?, 'ASSIGNMENT', ?, datetime('now'))
        `).run(
            notificationId,
            volunteer.user_id,
            `New ${incident.type} assignment`,
            `${incident.title || 'Operational incident'} has been assigned from the MoHU portal.`,
            JSON.stringify({ incidentId, taskId, source: 'WEBSITE_PORTAL' })
        );

        logEvent(db, {
            userId: 'SYSTEM',
            action: 'PORTAL_INCIDENT_DISPATCHED',
            entityType: 'Volunteer_Task',
            entityId: taskId,
            details: { incidentId, volunteerId, source: 'WEBSITE_PORTAL' },
        });

        if (req.io) {
            req.io.to(`user:${volunteer.user_id}`).emit('incident:assigned', {
                taskId,
                incidentId,
                type: incident.type,
                priority: incident.priority,
                latitude: incident.latitude,
                longitude: incident.longitude,
                description: incident.description,
                pilgrimName: 'Portal operational record',
                distance: null,
                roleMatch: true,
                dispatchScore: null,
                dispatchFactors: null,
            });
        }

        res.json({
            message: 'Volunteer dispatched in the shared operational system.',
            taskId,
            volunteerId,
            volunteerName: volunteer.full_name,
        });
    } catch (err) {
        console.error('Internal incident dispatch error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
