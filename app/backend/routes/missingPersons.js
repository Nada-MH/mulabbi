const express = require('express');
const { v4: uuidv4 } = require('uuid');

const { getDb } = require('../db/database');
const { authenticate, requireRole } = require('../middleware/auth');
const { smartAssign } = require('../services/smartDispatchEngine');
const { logEvent } = require('../utils/helpers');

const router = express.Router();

// Store io reference (set from server.js)
let io = null;
router.setIo = (socketIo) => { io = socketIo; };

// POST /api/missing-persons — Create a missing person report (Pilgrim only)
router.post('/', authenticate, requireRole('PILGRIM'), (req, res) => {
  try {
    const db = getDb();
    const {
      missing_full_name,
      age_range,
      gender,
      clothing_description,
      last_seen_time,
      notes,
      last_seen_lat,
      last_seen_lng,
    } = req.body;

    if (last_seen_lat == null || last_seen_lng == null) {
      return res.status(400).json({ error: 'last_seen_lat and last_seen_lng are required' });
    }

    // Get the pilgrim profile
    const pilgrim = db.prepare('SELECT id FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
    if (!pilgrim) return res.status(404).json({ error: 'Pilgrim profile not found' });

    // Determine zone based on coordinates (same heuristic used in incidents.js)
    const zones = db.prepare('SELECT * FROM Zones').all();
    let bestZone = null;
    let bestDist = Infinity;
    for (const zone of zones) {
      const dist = Math.sqrt(
        Math.pow(last_seen_lat - zone.center_lat, 2) +
        Math.pow(last_seen_lng - zone.center_lng, 2)
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestZone = zone;
      }
    }

    // Create incident
    const incidentId = uuidv4();
    const incidentTitle = missing_full_name ? `Missing Person: ${missing_full_name}` : 'Missing Person Report';
    const incidentDescParts = [
      missing_full_name ? `Name: ${missing_full_name}` : null,
      age_range ? `Age: ${age_range}` : null,
      gender ? `Gender: ${gender}` : null,
      clothing_description ? `Clothing: ${clothing_description}` : null,
      last_seen_time ? `Last seen: ${last_seen_time}` : null,
      notes ? `Notes: ${notes}` : null,
    ].filter(Boolean);
    const incidentDescription = incidentDescParts.join(' | ');

    db.prepare(`
      INSERT INTO Incidents (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at)
      VALUES (?, ?, 'MISSING_PERSON', 2, ?, ?, ?, ?, 'PENDING', ?, datetime('now'), datetime('now'))
    `).run(
      incidentId,
      pilgrim.id,
      incidentTitle,
      incidentDescription || null,
      last_seen_lat,
      last_seen_lng,
      bestZone?.id || null
    );

    // Create missing person report
    const reportId = uuidv4();
    db.prepare(`
      INSERT INTO Missing_Person_Reports (
        id, incident_id, reporter_user_id,
        missing_full_name, age_range, gender, clothing_description,
        last_seen_time, notes, last_seen_lat, last_seen_lng,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run(
      reportId,
      incidentId,
      req.user.userId,
      missing_full_name || null,
      age_range || null,
      gender || null,
      clothing_description || null,
      last_seen_time || null,
      notes || null,
      last_seen_lat,
      last_seen_lng
    );

    logEvent(db, {
      userId: req.user.userId,
      action: 'MISSING_PERSON_REPORTED',
      entityType: 'Missing_Person_Report',
      entityId: reportId,
      details: { incidentId }
    });

    // Auto-assign volunteers (same dispatch engine)
    const assignment = smartAssign(incidentId, io);

    res.status(201).json({
      message: 'Missing person report created successfully',
      incidentId,
      reportId,
      zone: bestZone?.name || 'Unknown',
      assignment: assignment || { message: 'No volunteers available. Report is queued.' }
    });
  } catch (err) {
    console.error('Create missing person report error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/missing-persons/:incidentId — Get report details
router.get('/:incidentId', authenticate, (req, res) => {
  try {
    const db = getDb();
    const incidentId = req.params.incidentId;

    const report = db.prepare(`
      SELECT mpr.*, i.status as incident_status, i.zone_id, z.name as zone_name
      FROM Missing_Person_Reports mpr
      JOIN Incidents i ON mpr.incident_id = i.id
      LEFT JOIN Zones z ON i.zone_id = z.id
      WHERE mpr.incident_id = ?
    `).get(incidentId);

    if (!report) return res.status(404).json({ error: 'Missing person report not found' });

    // Basic access control:
    // - Pilgrim reporter can view
    // - Any volunteer can view if assigned to the incident
    if (req.user.role === 'PILGRIM' && report.reporter_user_id !== req.user.userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (req.user.role === 'VOLUNTEER') {
      const volunteer = db.prepare('SELECT id FROM Volunteers WHERE user_id = ?').get(req.user.userId);
      if (!volunteer) return res.status(403).json({ error: 'Forbidden' });

      const hasTask = db.prepare(`
        SELECT 1 FROM Volunteer_Tasks
        WHERE incident_id = ? AND volunteer_id = ? AND status NOT IN ('REJECTED', 'REASSIGNED')
        LIMIT 1
      `).get(incidentId, volunteer.id);

      if (!hasTask) return res.status(403).json({ error: 'Forbidden' });
    }

    res.json({ report });
  } catch (err) {
    console.error('Get missing person report error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/missing-persons/:incidentId/found — Mark as found (Pilgrim reporter OR assigned volunteer)
router.patch('/:incidentId/found', authenticate, (req, res) => {
  try {
    const db = getDb();
    const incidentId = req.params.incidentId;
    const { found_lat, found_lng } = req.body;

    const report = db.prepare('SELECT * FROM Missing_Person_Reports WHERE incident_id = ?').get(incidentId);
    if (!report) return res.status(404).json({ error: 'Missing person report not found' });

    // Access control:
    // - Pilgrim reporter can mark found
    // - Assigned volunteer can mark found
    if (req.user.role === 'PILGRIM') {
      if (report.reporter_user_id !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
    } else if (req.user.role === 'VOLUNTEER') {
      const volunteer = db.prepare('SELECT id FROM Volunteers WHERE user_id = ?').get(req.user.userId);
      if (!volunteer) return res.status(403).json({ error: 'Forbidden' });

      const hasTask = db.prepare(`
        SELECT 1 FROM Volunteer_Tasks
        WHERE incident_id = ? AND volunteer_id = ? AND status NOT IN ('REJECTED', 'REASSIGNED')
        LIMIT 1
      `).get(incidentId, volunteer.id);

      if (!hasTask) return res.status(403).json({ error: 'Forbidden' });
    } else {
      return res.status(403).json({ error: 'Forbidden' });
    }

    db.prepare(`
      UPDATE Missing_Person_Reports
      SET found_at = datetime('now'), found_lat = ?, found_lng = ?, updated_at = datetime('now')
      WHERE incident_id = ?
    `).run(found_lat ?? null, found_lng ?? null, incidentId);

    db.prepare(`
      UPDATE Incidents
      SET status = 'RESOLVED', resolved_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(incidentId);

    // Close any active volunteer tasks for this incident
    db.prepare(`
      UPDATE Volunteer_Tasks
      SET status = 'COMPLETED'
      WHERE incident_id = ? AND status NOT IN ('REJECTED', 'REASSIGNED', 'COMPLETED')
    `).run(incidentId);

    logEvent(db, {
      userId: req.user.userId,
      action: 'MISSING_PERSON_MARKED_FOUND',
      entityType: 'Incident',
      entityId: incidentId,
      details: { actor_role: req.user.role, found_lat: found_lat ?? null, found_lng: found_lng ?? null }
    });

    // Notify assigned volunteer(s) via socket status update (reuse incident:status)
    if (io) {
      const assigned = db.prepare(`
        SELECT v.user_id
        FROM Volunteer_Tasks vt
        JOIN Volunteers v ON vt.volunteer_id = v.id
        WHERE vt.incident_id = ? AND vt.status NOT IN ('REJECTED', 'REASSIGNED')
      `).all(incidentId);

      for (const row of assigned) {
        io.to(`user:${row.user_id}`).emit('incident:status', { incidentId, status: 'RESOLVED' });
      }
    }

    res.json({ message: 'Marked as found', incidentId, status: 'RESOLVED' });
  } catch (err) {
    console.error('Mark missing person found error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
