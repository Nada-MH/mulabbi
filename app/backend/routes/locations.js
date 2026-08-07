const express = require('express');
const { getDb } = require('../db/database');
const { authenticate } = require('../middleware/auth');
const { updateLocation, getLatestLocation, getLocationHistory } = require('../services/locationService');

const router = express.Router();

let io = null;
router.setIo = (socketIo) => { io = socketIo; };

// POST /api/locations — Update current location
router.post('/', authenticate, (req, res) => {
    try {
        const { latitude, longitude, accuracy, heading, speed } = req.body;

        if (latitude == null || longitude == null) {
            return res.status(400).json({ error: 'Latitude and longitude are required' });
        }

        const result = updateLocation(req.user.userId, latitude, longitude, accuracy, heading, speed);

        // Broadcast to relevant parties via WebSocket
        if (io) {
            io.to(`user:${req.user.userId}`).emit('location:updated', {
                userId: req.user.userId,
                ...result
            });

            // If this user has active incidents, broadcast to the other party
            const db = getDb();
            if (req.user.role === 'VOLUNTEER') {
                const volunteer = db.prepare('SELECT id FROM Volunteers WHERE user_id = ?').get(req.user.userId);
                if (volunteer) {
                    const activeTasks = db.prepare(`
            SELECT vt.incident_id, i.pilgrim_id
            FROM Volunteer_Tasks vt
            JOIN Incidents i ON vt.incident_id = i.id
            WHERE vt.volunteer_id = ? AND vt.status IN ('ACCEPTED', 'EN_ROUTE', 'ASSISTING')
          `).all(volunteer.id);

                    for (const task of activeTasks) {
                        const pilgrimUser = db.prepare('SELECT user_id FROM Pilgrims WHERE id = ?').get(task.pilgrim_id);
                        if (pilgrimUser) {
                            io.to(`user:${pilgrimUser.user_id}`).emit('volunteer:location', {
                                incidentId: task.incident_id,
                                latitude,
                                longitude,
                                timestamp: result.timestamp
                            });
                        }
                    }
                }
            }
        }

        res.json({ message: 'Location updated', ...result });
    } catch (err) {
        console.error('Update location error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/locations/latest — Get latest location for current user
router.get('/latest', authenticate, (req, res) => {
    try {
        const location = getLatestLocation(req.user.userId);
        res.json({ location: location || null });
    } catch (err) {
        console.error('Get location error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/locations/history — Get location history
router.get('/history', authenticate, (req, res) => {
    try {
        const since = req.query.since || new Date(Date.now() - 3600000).toISOString(); // Default: last hour
        const history = getLocationHistory(req.user.userId, since);
        res.json({ locations: history });
    } catch (err) {
        console.error('Get location history error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
