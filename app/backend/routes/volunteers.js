const express = require('express');
const { getDb } = require('../db/database');
const { authenticate, requireRole } = require('../middleware/auth');
const { logEvent } = require('../utils/helpers');

const router = express.Router();

// GET /api/volunteers/me — Get current volunteer's profile & stats
router.get('/me', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const volunteer = db.prepare(`
      SELECT v.*, u.full_name, u.email, u.phone, u.city
      FROM Volunteers v
      JOIN Users u ON v.user_id = u.id
      WHERE v.user_id = ?
    `).get(req.user.userId);

        if (!volunteer) return res.status(404).json({ error: 'Volunteer profile not found' });

        // Get task stats
        const stats = db.prepare(`
      SELECT 
        COUNT(*) as total_tasks,
        SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_tasks,
        SUM(CASE WHEN status IN ('PENDING', 'ACCEPTED', 'EN_ROUTE', 'ASSISTING') THEN 1 ELSE 0 END) as active_tasks
      FROM Volunteer_Tasks WHERE volunteer_id = ?
    `).get(volunteer.id);

        res.json({ volunteer, stats });
    } catch (err) {
        console.error('Get volunteer error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH /api/volunteers/status — Update volunteer duty status
router.patch('/status', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const { status } = req.body;

        if (!['ON_DUTY', 'OFF_DUTY', 'BUSY'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status. Must be ON_DUTY, OFF_DUTY, or BUSY' });
        }

        db.prepare('UPDATE Volunteers SET status = ? WHERE user_id = ?').run(status, req.user.userId);

        // If volunteer goes ON_DUTY/BUSY without GPS yet, set a safe default center (prototype only)
        if (status !== 'OFF_DUTY') {
            const v = db.prepare('SELECT current_lat, current_lng FROM Volunteers WHERE user_id = ?').get(req.user.userId);
            if (v && (v.current_lat == null || v.current_lng == null)) {
                db.prepare('UPDATE Volunteers SET current_lat = ?, current_lng = ? WHERE user_id = ?').run(21.4225, 39.8262, req.user.userId);
            }
        }

        logEvent(db, { userId: req.user.userId, action: 'VOLUNTEER_STATUS_UPDATE', entityType: 'Volunteer', entityId: req.user.userId, details: { status } });

        res.json({ message: 'Status updated', status });
    } catch (err) {
        console.error('Update volunteer status error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH /api/volunteers/location — Update volunteer GPS location
router.patch('/location', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const { latitude, longitude } = req.body;

        if (latitude == null || longitude == null) {
            return res.status(400).json({ error: 'Latitude and longitude are required' });
        }

        db.prepare('UPDATE Volunteers SET current_lat = ?, current_lng = ? WHERE user_id = ?')
            .run(latitude, longitude, req.user.userId);

        res.json({ message: 'Location updated', latitude, longitude });
    } catch (err) {
        console.error('Update volunteer location error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/volunteers/available — List available volunteers (admin/debug)
router.get('/available', authenticate, (req, res) => {
    try {
        const db = getDb();
        const volunteers = db.prepare(`
      SELECT v.id, u.full_name, v.volunteer_type, v.status, v.current_lat, v.current_lng, v.active_task_count, v.rating,
             z.name as zone_name
      FROM Volunteers v
      JOIN Users u ON v.user_id = u.id
      LEFT JOIN Zones z ON v.zone_id = z.id
      WHERE v.status = 'ON_DUTY'
      ORDER BY v.rating DESC
    `).all();

        res.json({ volunteers });
    } catch (err) {
        console.error('Get available volunteers error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
