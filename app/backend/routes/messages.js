const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const VALID_MESSAGE_TYPES = new Set(['TEXT', 'LOCATION', 'IMAGE', 'SYSTEM']);
const MAX_MESSAGE_LENGTH = 1000;

function normalizeMessage(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function getIncidentContext(db, incidentId) {
    const incident = db.prepare(`
      SELECT i.id, i.pilgrim_id
      FROM Incidents i
      WHERE i.id = ?
    `).get(incidentId);

    if (!incident) {
        return null;
    }

    const pilgrim = db.prepare(`
      SELECT p.user_id, u.full_name
      FROM Pilgrims p
      JOIN Users u ON p.user_id = u.id
      WHERE p.id = ?
    `).get(incident.pilgrim_id);

    const volunteer = db.prepare(`
      SELECT v.user_id, u.full_name
      FROM Volunteer_Tasks vt
      JOIN Volunteers v ON vt.volunteer_id = v.id
      JOIN Users u ON v.user_id = u.id
      WHERE vt.incident_id = ? AND vt.status NOT IN ('REJECTED', 'REASSIGNED')
      ORDER BY vt.assigned_at DESC
      LIMIT 1
    `).get(incidentId);

    return {
        incident,
        pilgrim,
        volunteer,
        participants: [pilgrim?.user_id, volunteer?.user_id].filter(Boolean),
    };
}

// POST /api/messages — Send a message in an incident thread
router.post('/', authenticate, (req, res) => {
    try {
        const db = getDb();
        const { incident_id, receiver_id, message, message_type } = req.body;
        const trimmedMessage = normalizeMessage(message);

        if (!incident_id || !receiver_id) {
            return res.status(400).json({ error: 'incident_id and receiver_id are required' });
        }

        if (!trimmedMessage) {
            return res.status(400).json({ error: 'Message cannot be empty' });
        }

        if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
            return res.status(400).json({ error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer` });
        }

        const messageType = message_type || 'TEXT';
        if (!VALID_MESSAGE_TYPES.has(messageType)) {
            return res.status(400).json({ error: 'Invalid message_type' });
        }

        const sender = db.prepare('SELECT full_name FROM Users WHERE id = ?').get(req.user.userId);
        const context = getIncidentContext(db, incident_id);
        if (!context) {
            return res.status(404).json({ error: 'Incident not found' });
        }

        if (!context.participants.includes(req.user.userId)) {
            return res.status(403).json({ error: 'You are not part of this incident conversation' });
        }

        if (!context.participants.includes(receiver_id)) {
            return res.status(400).json({ error: 'Receiver is not linked to this incident conversation' });
        }

        if (receiver_id === req.user.userId) {
            return res.status(400).json({ error: 'You cannot message yourself in this thread' });
        }

        const msgId = uuidv4();
        db.prepare(`
      INSERT INTO Support_Messages (id, incident_id, sender_id, receiver_id, message, message_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(msgId, incident_id, req.user.userId, receiver_id, trimmedMessage, messageType);

        const newMessage = {
            id: msgId,
            incident_id,
            sender_id: req.user.userId,
            sender_name: sender?.full_name || req.user.full_name || 'Support',
            receiver_id,
            message: trimmedMessage,
            message_type: messageType,
            created_at: new Date().toISOString()
        };

        if (req.io) {
            req.io.to(`user:${receiver_id}`).emit('message:new', newMessage);
        }

        res.status(201).json({ message: newMessage });
    } catch (err) {
        console.error('Send message error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/messages/:incidentId — Get messages for an incident
router.get('/:incidentId', authenticate, (req, res) => {
    try {
        const db = getDb();
        const context = getIncidentContext(db, req.params.incidentId);

        if (!context) {
            return res.status(404).json({ error: 'Incident not found' });
        }

        if (!context.participants.includes(req.user.userId)) {
            return res.status(403).json({ error: 'You are not part of this incident conversation' });
        }

        const messages = db.prepare(`
      SELECT m.*, u.full_name as sender_name
      FROM Support_Messages m
      JOIN Users u ON m.sender_id = u.id
      WHERE m.incident_id = ?
      ORDER BY m.created_at ASC
    `).all(req.params.incidentId);

        db.prepare(`
      UPDATE Support_Messages SET is_read = 1 
      WHERE incident_id = ? AND receiver_id = ? AND is_read = 0
    `).run(req.params.incidentId, req.user.userId);

        res.json({ messages });
    } catch (err) {
        console.error('Get messages error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
