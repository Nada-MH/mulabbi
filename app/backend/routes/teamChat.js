const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

const DEFAULT_CHANNEL_ID = 'volunteer-operations';
const TEAM_ROOM_PREFIX = 'team:';
const MAX_MESSAGE_LENGTH = 1000;
const MAX_HISTORY = 150;

function normalizeMessage(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function getOnlineCount(io, channelId) {
    if (!io?.sockets?.adapter?.rooms) {
        return 0;
    }
    return io.sockets.adapter.rooms.get(`${TEAM_ROOM_PREFIX}${channelId}`)?.size || 0;
}

function loadMessages(db, channelId) {
    return db.prepare(`
      SELECT tm.*, u.full_name AS sender_name
      FROM Volunteer_Team_Messages tm
      JOIN Users u ON u.id = tm.sender_id
      WHERE tm.channel_id = ?
      ORDER BY datetime(tm.created_at) ASC, tm.id ASC
      LIMIT ?
    `).all(channelId, MAX_HISTORY);
}

router.get('/', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const channelId = String(req.query.channelId || DEFAULT_CHANNEL_ID).trim() || DEFAULT_CHANNEL_ID;
        const db = getDb();
        const messages = loadMessages(db, channelId);

        res.json({
            channel: {
                id: channelId,
                title: 'Volunteer Operations',
            },
            onlineCount: getOnlineCount(req.io, channelId),
            messages,
        });
    } catch (err) {
        console.error('Load team chat error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const channelId = String(req.body.channelId || DEFAULT_CHANNEL_ID).trim() || DEFAULT_CHANNEL_ID;
        const message = normalizeMessage(req.body.message);

        if (!message) {
            return res.status(400).json({ error: 'Message cannot be empty.' });
        }

        if (message.length > MAX_MESSAGE_LENGTH) {
            return res.status(400).json({ error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.` });
        }

        const db = getDb();
        const sender = db.prepare('SELECT id, full_name FROM Users WHERE id = ?').get(req.user.userId);
        if (!sender) {
            return res.status(404).json({ error: 'Sender account was not found.' });
        }

        const messageId = uuidv4();
        db.prepare(`
          INSERT INTO Volunteer_Team_Messages (id, channel_id, sender_id, message, created_at)
          VALUES (?, ?, ?, ?, datetime('now'))
        `).run(messageId, channelId, sender.id, message);

        const created = db.prepare(`
          SELECT tm.*, u.full_name AS sender_name
          FROM Volunteer_Team_Messages tm
          JOIN Users u ON u.id = tm.sender_id
          WHERE tm.id = ?
        `).get(messageId);

        if (req.io) {
            req.io.to(`${TEAM_ROOM_PREFIX}${channelId}`).emit('team-chat:message', created);
        }

        res.status(201).json({ message: created });
    } catch (err) {
        console.error('Send team chat message error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = {
    router,
    DEFAULT_CHANNEL_ID,
    TEAM_ROOM_PREFIX,
};
