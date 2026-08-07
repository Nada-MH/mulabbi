const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');

// Send a notification and push via WebSocket
function sendNotification(io, { userId, title, body, type = 'INFO', data = {} }) {
    const db = getDb();

    const notifId = uuidv4();
    db.prepare(`
    INSERT INTO Notifications (id, user_id, title, body, type, data, created_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(notifId, userId, title, body, type, JSON.stringify(data));

    // Push via WebSocket
    if (io) {
        io.to(`user:${userId}`).emit('notification:push', {
            id: notifId,
            title,
            body,
            type,
            data,
            created_at: new Date().toISOString()
        });
    }

    return notifId;
}

// Get unread notifications for a user
function getUnreadNotifications(userId) {
    const db = getDb();
    return db.prepare(`
    SELECT * FROM Notifications 
    WHERE user_id = ? AND is_read = 0 
    ORDER BY created_at DESC 
    LIMIT 50
  `).all(userId);
}

// Mark notification as read
function markAsRead(notificationId, userId) {
    const db = getDb();
    db.prepare(`
    UPDATE Notifications SET is_read = 1 WHERE id = ? AND user_id = ?
  `).run(notificationId, userId);
}

module.exports = { sendNotification, getUnreadNotifications, markAsRead };
